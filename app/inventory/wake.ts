import type { InventoryResource } from './state'

// Coalesce an overlapping wake burst, but never merge a new hidden→visible cycle
// into a pre-hide request: that response may predate another tab's mutation.
export function createInventoryWake(options: {
  visible: () => boolean
  refreshSession: () => Promise<void>
  resource: () => InventoryResource | null
  invalidate: () => void
  load: (resource: InventoryResource) => Promise<unknown>
}) {
  let active: { version: number; promise: Promise<void> } | undefined
  let version = 0
  let hidden = false
  let disposed = false
  function finish(current: number) {
    if (active?.version === current) active = undefined
  }
  return {
    run(): Promise<void> {
      if (disposed) return Promise.resolve()
      if (!options.visible()) {
        hidden = true
        return Promise.resolve()
      }
      if (hidden) {
        hidden = false
        version++
        options.invalidate()
        active = undefined
      }
      if (active) return active.promise
      const current = version
      const promise = (async () => {
        try {
          await options.refreshSession()
          if (disposed || current !== version || !options.visible()) return
          const resource = options.resource()
          if (resource) await options.load(resource)
        } finally {
          finish(current)
        }
      })()
      active = { version: current, promise }
      return promise
    },
    dispose() {
      disposed = true
      version++
    },
  }
}
