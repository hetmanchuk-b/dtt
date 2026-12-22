import {
  createInventoryState,
  inventorySnapshot,
  parseInventory,
  type InventoryResource,
  type InventoryState,
  type OrderSummary,
} from './state'

export function createInventoryController(options: {
  state: () => InventoryState
  authenticated: () => boolean
  replace: (state: InventoryState) => void
  unauthenticated: () => void
  send: (
    resource: InventoryResource,
    signal: AbortSignal,
  ) => Promise<{ status: number; body: unknown }>
}) {
  let revision = 0
  let active: AbortController | undefined
  let task:
    { resource: InventoryResource; promise: Promise<boolean> } | undefined
  let lastReady: InventoryState | undefined
  let navigation:
    | {
        key: object
        resource: InventoryResource
        result?: InventoryState
        committed: boolean
        previousActivity?: InventoryState['activity']
      }
    | undefined
  let disposed = false
  function cancel() {
    revision++
    active?.abort()
    active = undefined
    task = undefined
    if (navigation) navigation.result = undefined
  }
  function clear() {
    cancel()
    navigation = undefined
    lastReady = undefined
    options.replace(createInventoryState())
  }
  function publish(state: InventoryState) {
    if (state.status === 'ready') lastReady = inventorySnapshot(state)
    options.replace(state)
  }
  function beginNavigation(key: object, resource: InventoryResource) {
    if (disposed) return
    // Intent contains no protected data and may precede session validation.
    // Only load/commit require authentication; unknown → authenticated must
    // retain this exact destination identity across the session middleware await.
    if (navigation?.key === key) return
    const previousActivity = navigation
      ? navigation.previousActivity
      : options.state().activity
    cancel()
    navigation = { key, resource, committed: false, previousActivity }
    if (options.authenticated() && options.state().status === 'ready')
      options.replace({
        ...options.state(),
        activity: { resource, status: 'pending', navigation: true },
      })
  }
  function load(
    resource: InventoryResource,
    settings: { preserve?: boolean; navigation?: object } = {},
  ): Promise<boolean> {
    if (disposed) return Promise.resolve(false)
    if (!options.authenticated()) {
      clear()
      return Promise.resolve(false)
    }
    // A resumed middleware from an older navigation cannot regain ownership.
    // The global navigation middleware establishes identity before auth awaits.
    if (settings.navigation && navigation?.key !== settings.navigation)
      return Promise.resolve(false)
    // The destination owns the shared reader until navigation is resolved.
    if (navigation && navigation.resource !== resource)
      return Promise.resolve(false)
    // A prepared response still belongs to the pending navigation operation.
    // Reuse it for overlapping wakes; a new hidden→visible cycle invalidates it.
    if (navigation?.result)
      return Promise.resolve(navigation.result.status === 'ready')
    if (task?.resource === resource) return task.promise
    const destination = navigation
    const current = options.state()
    if (current.status === 'ready') lastReady = inventorySnapshot(current)
    if (lastReady?.resource !== resource) lastReady = undefined
    const fallback = settings.preserve ? lastReady : undefined
    cancel()
    if (!options.authenticated()) {
      clear()
      return Promise.resolve(false)
    }
    const version = revision
    const request = new AbortController()
    active = request
    if (destination || fallback) {
      const view = current.status === 'ready' ? current : fallback
      if (view)
        options.replace({
          ...view,
          activity: {
            resource,
            status: 'pending',
            navigation: Boolean(destination),
          },
        })
    } else {
      options.replace({
        ...createInventoryState(),
        resource,
        status: 'pending',
      })
    }
    const promise = (async () => {
      try {
        const response = await options.send(resource, request.signal)
        if (disposed || version !== revision || !options.authenticated())
          return false
        if (response.status === 401) {
          clear()
          options.unauthenticated()
          return false
        }
        if (response.status !== 200) throw new Error('Inventory unavailable')
        const state = parseInventory(resource, response.body)
        if (destination && !destination.committed) destination.result = state
        else publish(state)
        return true
      } catch {
        if (disposed || version !== revision || !options.authenticated())
          return false
        const error: InventoryState = {
          ...createInventoryState(),
          resource,
          status: 'error',
        }
        if (destination && !destination.committed) destination.result = error
        else if (fallback && !destination)
          options.replace({
            ...options.state(),
            activity: { resource, status: 'error', navigation: false },
          })
        else publish(error)
        return false
      } finally {
        if (active === request) {
          active = undefined
          task = undefined
        }
      }
    })()
    task = { resource, promise }
    return promise
  }
  return {
    clear,
    invalidate: cancel,
    load,
    beginNavigation,
    requestedResource: () => navigation?.resource ?? task?.resource ?? null,
    // Called only for the exact navigation identity, never just its path/resource.
    // If a wake invalidated a prepared result, fetch again rather than commit it.
    finishNavigation(key: object, accepted: boolean): InventoryResource | null {
      const destination = navigation
      if (!destination || destination.key !== key) return null
      if (!options.authenticated()) {
        clear()
        return null
      }
      if (!accepted) {
        cancel()
        navigation = undefined
        const current = options.state()
        const resume =
          destination.previousActivity?.status === 'pending' ||
          current.status === 'pending'
        options.replace({
          ...current,
          activity:
            destination.previousActivity?.status === 'error'
              ? destination.previousActivity
              : undefined,
        })
        return resume ? current.resource : null
      }
      destination.committed = true
      navigation = undefined
      if (destination.result) {
        publish(destination.result)
        return null
      }
      options.replace({
        ...createInventoryState(),
        resource: destination.resource,
        status: 'pending',
      })
      return destination.resource
    },
    // Invalidate pre-mutation GETs before publishing the known server outcome.
    removeOrder(id: number) {
      if (disposed || !options.authenticated()) return
      const current = options.state()
      const base =
        current.status === 'ready'
          ? current
          : lastReady?.resource === current.resource
            ? lastReady
            : current
      cancel()
      const next = inventorySnapshot(base)
      delete next.activity
      next.orders = next.orders.filter((order) => order.id !== id)
      next.products = next.products.filter((product) => product.order !== id)
      if (next.resource) next.status = 'ready'
      lastReady = next.resource ? inventorySnapshot(next) : undefined
      if (
        current === base &&
        current.status === 'ready' &&
        !current.activity &&
        next.orders.length === current.orders.length &&
        next.products.length === current.products.length
      )
        return
      options.replace(next)
    },
    addOrder(order: OrderSummary) {
      if (disposed || !options.authenticated()) return
      const current = options.state()
      const base =
        current.status === 'ready'
          ? current
          : lastReady?.resource === current.resource
            ? lastReady
            : current
      cancel()
      const next = inventorySnapshot(base)
      delete next.activity
      next.orders = [
        ...next.orders.filter((item) => item.id !== order.id),
        {
          id: order.id,
          title: order.title,
          date: order.date,
          productCount: order.productCount,
          totals: { ...order.totals },
        },
      ].sort((a, b) => a.id - b.id)
      next.resource = 'orders'
      next.status = 'ready'
      lastReady = inventorySnapshot(next)
      options.replace(next)
    },
    removeProduct(id: number, order?: OrderSummary) {
      if (disposed || !options.authenticated()) return
      const current = options.state()
      const base =
        current.status === 'ready'
          ? current
          : lastReady?.resource === current.resource
            ? lastReady
            : current
      cancel()
      const next = inventorySnapshot(base)
      delete next.activity
      next.products = next.products.filter((product) => product.id !== id)
      if (order)
        next.orders = next.orders.map((item) =>
          item.id === order.id
            ? { ...order, totals: { ...order.totals } }
            : item,
        )
      if (next.resource) next.status = 'ready'
      lastReady = next.resource ? inventorySnapshot(next) : undefined
      options.replace(next)
    },
    dispose() {
      disposed = true
      clear()
    },
  }
}
