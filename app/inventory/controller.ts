import {
  createInventoryState,
  parseInventory,
  type InventoryResource,
  type InventoryState,
} from './state'

export function createInventoryController(options: {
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
  let disposed = false
  function clear() {
    revision++
    active?.abort()
    active = undefined
    options.replace(createInventoryState())
  }
  return {
    clear,
    async load(resource: InventoryResource) {
      if (disposed) return
      clear()
      if (!options.authenticated()) return
      const version = revision
      const request = new AbortController()
      active = request
      options.replace({
        ...createInventoryState(),
        resource,
        status: 'pending',
      })
      try {
        const response = await options.send(resource, request.signal)
        if (disposed || version !== revision || !options.authenticated()) return
        if (response.status === 401) {
          clear()
          options.unauthenticated()
          return
        }
        if (response.status !== 200) throw new Error('Inventory unavailable')
        options.replace(parseInventory(resource, response.body))
      } catch {
        if (disposed || version !== revision || !options.authenticated()) return
        options.replace({
          ...createInventoryState(),
          resource,
          status: 'error',
        })
      } finally {
        if (active === request) active = undefined
      }
    },
    dispose() {
      disposed = true
      clear()
    },
  }
}
