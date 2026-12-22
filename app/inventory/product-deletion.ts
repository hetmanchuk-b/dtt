import {
  parseInventory,
  type InventoryProduct,
  type OrderSummary,
} from './state'

export interface ProductDeletionState {
  target: InventoryProduct | null
  product: InventoryProduct | null
  status:
    | 'idle'
    | 'loading'
    | 'ready'
    | 'submitting'
    | 'error'
    | 'uncertain'
    | 'checking'
  errorCode: string | null
}
export const createProductDeletionState = (): ProductDeletionState => ({
  target: null,
  product: null,
  status: 'idle',
  errorCode: null,
})
export function createProductDeletionController(options: {
  authenticated: () => boolean
  context: () => number
  replace: (state: ProductDeletionState) => void
  unauthenticated: () => void
  removed: (
    product: InventoryProduct,
    outcome: 'deleted' | 'missing',
    order?: OrderSummary,
  ) => void
  send: (
    id: number,
    method: 'GET' | 'DELETE',
    signal: AbortSignal,
  ) => Promise<{ status: number; body: unknown }>
}) {
  let state = createProductDeletionState()
  let revision = 0
  let context = options.context()
  let active: AbortController | undefined
  let disposed = false
  const publish = (next: ProductDeletionState) => {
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
    publish(createProductDeletionState())
  }
  function valid(version: number, session: number) {
    if (disposed || revision !== version) return false
    if (!options.authenticated() || session !== options.context()) {
      clear()
      return false
    }
    return true
  }
  function finish(outcome: 'deleted' | 'missing', order?: OrderSummary) {
    const product = state.product ?? state.target!
    clear()
    options.removed(product, outcome, order)
  }
  async function load(target: InventoryProduct, checking = false) {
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
      target,
      product: null,
      status: checking ? 'checking' : 'loading',
      errorCode: checking ? 'PRODUCT_DELETE_UNCERTAIN' : null,
    })
    try {
      const response = await options.send(target.id, 'GET', request.signal)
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
      if (response.status !== 200) throw new Error('Product unavailable')
      const product = parseInventory('products', {
        products: [(response.body as { product?: unknown } | null)?.product],
      }).products[0]!
      if (product.id !== target.id || product.order !== target.order)
        throw new Error('Invalid product identity')
      context = session
      // A read cannot prove a timed-out DELETE has finished. Never turn a check
      // into an automatic retry or silently enable the destructive action again.
      publish({
        target: product,
        product: checking ? null : product,
        status: checking ? 'uncertain' : 'ready',
        errorCode: checking ? 'PRODUCT_DELETE_STILL_UNKNOWN' : null,
      })
    } catch {
      if (!valid(version, session)) return
      publish({
        target,
        product: null,
        status: checking ? 'uncertain' : 'error',
        errorCode: checking
          ? 'PRODUCT_DELETE_UNCERTAIN'
          : 'PRODUCT_UNAVAILABLE',
      })
    } finally {
      if (active === request) active = undefined
    }
  }
  return {
    clear,
    open: (target: InventoryProduct) => load(target),
    retry: () =>
      state.target
        ? load(state.target, state.status === 'uncertain')
        : Promise.resolve(),
    pause(unavailable = false) {
      if (
        !state.target ||
        ['submitting', 'uncertain', 'checking'].includes(state.status)
      )
        return
      cancel()
      publish({
        ...state,
        product: null,
        status: unavailable ? 'error' : 'loading',
        errorCode: unavailable ? 'PRODUCT_UNAVAILABLE' : null,
      })
    },
    revalidate() {
      if (
        state.target &&
        !['submitting', 'uncertain', 'checking'].includes(state.status)
      )
        void load(state.target)
    },
    async submit() {
      if (disposed || state.status !== 'ready' || !state.product) return
      if (context !== options.context()) {
        await load(state.product)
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
      const product = state.product
      publish({ ...state, status: 'submitting', errorCode: null })
      try {
        const response = await options.send(
          product.id,
          'DELETE',
          request.signal,
        )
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
          const body = response.body as {
            deleted?: unknown
            order?: unknown
          } | null
          if (body?.deleted !== true) throw new Error('Uncertain deletion')
          const order = parseInventory('orders', { orders: [body.order] })
            .orders[0]!
          if (order.id !== product.order)
            throw new Error('Invalid parent order')
          finish('deleted', order)
        } else if (response.status >= 500) throw new Error('Uncertain deletion')
        else
          publish({
            ...state,
            product: null,
            status: 'error',
            errorCode:
              response.status === 403
                ? 'ORIGIN_FORBIDDEN'
                : 'PRODUCT_DELETE_FAILED',
          })
      } catch {
        if (!valid(version, session)) return
        publish({
          ...state,
          product: null,
          status: 'uncertain',
          errorCode: 'PRODUCT_DELETE_UNCERTAIN',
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
