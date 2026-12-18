import {
  createInventoryState,
  inventorySnapshot,
  parseInventory,
  type InventoryResource,
  type InventoryState,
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
  let disposed = false
  function cancel() {
    revision++
    active?.abort()
    active = undefined
    task = undefined
  }
  function clear() {
    cancel()
    lastReady = undefined
    options.replace(createInventoryState())
  }
  function load(
    resource: InventoryResource,
    settings: { preserve?: boolean } = {},
  ): Promise<boolean> {
    if (disposed) return Promise.resolve(false)
    if (task?.resource === resource) return task.promise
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
    if (fallback) {
      if (current.status !== 'ready')
        options.replace(inventorySnapshot(fallback))
    } else {
      options.replace(createInventoryState())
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
        lastReady = inventorySnapshot(state)
        options.replace(state)
        return true
      } catch {
        if (disposed || version !== revision || !options.authenticated())
          return false
        if (!fallback)
          options.replace({
            ...createInventoryState(),
            resource,
            status: 'error',
          })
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
    // Invalidate pre-mutation GETs before publishing the known server outcome.
    // A wake may have temporarily cleared the list; use its last public snapshot.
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
      next.orders = next.orders.filter((order) => order.id !== id)
      next.products = next.products.filter((product) => product.order !== id)
      if (next.resource) next.status = 'ready'
      lastReady = next.resource ? inventorySnapshot(next) : undefined
      if (
        current === base &&
        current.status === 'ready' &&
        next.orders.length === current.orders.length &&
        next.products.length === current.products.length
      )
        return
      options.replace(next)
    },
    dispose() {
      disposed = true
      clear()
    },
  }
}
