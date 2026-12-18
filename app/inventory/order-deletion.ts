import { parseOrderDetail, type OrderDetail } from './order-detail'

export interface OrderDeletionState {
  id: number | null
  title: string
  status:
    | 'idle'
    | 'loading'
    | 'ready'
    | 'submitting'
    | 'error'
    | 'uncertain'
    | 'checking'
  order: OrderDetail | null
  errorCode: string | null
}
export const createOrderDeletionState = (): OrderDeletionState => ({
  id: null,
  title: '',
  status: 'idle',
  order: null,
  errorCode: null,
})
export function createOrderDeletionController(options: {
  authenticated: () => boolean
  context: () => number
  replace: (state: OrderDeletionState) => void
  unauthenticated: () => void
  removed: (id: number, outcome: 'deleted' | 'missing') => void
  reconcile: () => Promise<boolean>
  send: (
    id: number,
    method: 'GET' | 'DELETE',
    signal: AbortSignal,
  ) => Promise<{ status: number; body: unknown }>
}) {
  let state = createOrderDeletionState()
  let revision = 0
  let context = options.context()
  let active: AbortController | undefined
  let disposed = false
  const publish = (next: OrderDeletionState) => {
    state = next
    options.replace(next)
  }
  function cancel() {
    revision++
    active?.abort()
    active = undefined
  }
  function clear() {
    cancel()
    publish(createOrderDeletionState())
  }
  function valid(version: number, session: number) {
    if (disposed || version !== revision) return false
    if (!options.authenticated() || session !== options.context()) {
      clear()
      return false
    }
    return true
  }
  function finish(outcome: 'deleted' | 'missing') {
    const id = state.id!
    clear()
    options.removed(id, outcome)
  }
  async function load(id: number, title: string, checking = false) {
    if (disposed || state.status === 'submitting') return
    cancel()
    if (!options.authenticated()) {
      clear()
      return
    }
    const version = revision
    const session = options.context()
    const request = new AbortController()
    active = request
    publish({
      id,
      title,
      status: checking ? 'checking' : 'loading',
      order: null,
      errorCode: checking ? 'DELETE_UNCERTAIN' : null,
    })
    try {
      const response = await options.send(id, 'GET', request.signal)
      if (!valid(version, session)) return
      if (response.status === 401) {
        clear()
        options.unauthenticated()
        return
      }
      if (response.status === 404) {
        finish('missing')
        return
      }
      if (response.status !== 200) throw new Error('Detail unavailable')
      const order = parseOrderDetail(response.body, id)
      if (checking) {
        const refreshed = await options.reconcile()
        if (!valid(version, session)) return
        if (!refreshed) throw new Error('Reconciliation unavailable')
      }
      context = session
      publish({
        id,
        title: order.title,
        status: 'ready',
        order,
        errorCode: null,
      })
    } catch {
      if (!valid(version, session)) return
      publish({
        id,
        title,
        status: checking ? 'uncertain' : 'error',
        order: null,
        errorCode: checking ? 'DELETE_UNCERTAIN' : 'ORDER_DETAILS_UNAVAILABLE',
      })
    } finally {
      if (active === request) active = undefined
    }
  }
  return {
    clear,
    open: (id: number, title: string) => load(id, title),
    retry() {
      if (state.id === null) return Promise.resolve()
      return load(state.id, state.title, state.status === 'uncertain')
    },
    pause() {
      if (
        state.id === null ||
        ['submitting', 'uncertain', 'checking'].includes(state.status)
      )
        return
      cancel()
      publish({ ...state, status: 'loading', order: null, errorCode: null })
    },
    unavailable() {
      if (
        state.id === null ||
        ['submitting', 'uncertain', 'checking'].includes(state.status)
      )
        return
      cancel()
      publish({
        ...state,
        status: 'error',
        order: null,
        errorCode: 'ORDER_DETAILS_UNAVAILABLE',
      })
    },
    revalidate(present: boolean) {
      if (state.id === null || state.status === 'submitting') return
      if (!present) {
        finish('missing')
        return
      }
      if (state.status === 'uncertain' || state.status === 'checking') return
      void load(state.id, state.title)
    },
    async submit() {
      if (
        disposed ||
        state.status !== 'ready' ||
        state.id === null ||
        !state.order
      )
        return
      if (context !== options.context()) {
        await load(state.id, state.title)
        return
      }
      if (!options.authenticated()) {
        clear()
        return
      }
      cancel()
      const version = revision
      const session = context
      const request = new AbortController()
      active = request
      const id = state.id
      publish({ ...state, status: 'submitting', errorCode: null })
      try {
        const response = await options.send(id, 'DELETE', request.signal)
        if (!valid(version, session)) return
        if (response.status === 401) {
          clear()
          options.unauthenticated()
          return
        }
        if (response.status === 404) {
          finish('missing')
          return
        }
        if (response.status === 200) {
          if ((response.body as { deleted?: unknown } | null)?.deleted !== true)
            throw new Error('Uncertain outcome')
          finish('deleted')
        } else
          publish({
            ...state,
            status: 'error',
            order: null,
            errorCode:
              response.status === 403 ? 'ORIGIN_FORBIDDEN' : 'DELETE_FAILED',
          })
      } catch {
        if (!valid(version, session)) return
        publish({
          ...state,
          status: 'uncertain',
          order: null,
          errorCode: 'DELETE_UNCERTAIN',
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
