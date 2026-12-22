import { parseProductCreation } from '../../shared/product-creation.mjs'
import { parseOrderDetail, type OrderDetail } from './order-detail'
import { parseInventory } from './state'

export interface ProductCreationInput {
  title: string
  type: string
  serialNumber: string
  isNew: 0 | 1
  guarantee: { start: string; end: string }
  price: { USD: string; UAH: string }
}
export interface ProductCreationState {
  id: number | null
  title: string
  status: 'ready' | 'submitting' | 'rejected' | 'uncertain' | 'checking'
  errorCode: string | null
}
export const createProductCreationState = (): ProductCreationState => ({
  id: null,
  title: '',
  status: 'ready',
  errorCode: null,
})
function parseCreated(
  body: unknown,
  id: number,
  input: ProductCreationInput,
): OrderDetail {
  const raw = (body as { product?: Record<string, unknown> } | null)?.product
  if (!raw || !Number.isSafeInteger(raw.id))
    throw new Error('Invalid created product')
  const order = parseOrderDetail(body, id)
  const rawProduct = parseInventory('products', { products: [raw] })
    .products[0]!
  const product = order.products.find((item) => item.id === raw.id)
  if (
    product &&
    (raw.serialNumber !== product.serialNumber ||
      JSON.stringify(rawProduct) !==
        JSON.stringify(
          parseInventory('products', { products: [product] }).products[0],
        ))
  )
    throw new Error('Inconsistent created product')
  const decimal = (value: string) => {
    const [whole, fraction = ''] = value.split('.')
    return `${BigInt(whole!)}.${fraction.padEnd(2, '0')}`
  }
  if (
    !product ||
    product.title !== input.title ||
    product.type !== input.type ||
    product.serialNumber !== input.serialNumber ||
    product.isNew !== input.isNew ||
    product.guarantee.start !== input.guarantee.start ||
    product.guarantee.end !== input.guarantee.end ||
    product.price.some(
      (price) => price.value !== decimal(input.price[price.symbol]),
    )
  )
    throw new Error('Uncertain creation result')
  // The detail must agree with its independent exact totals; never trust a raw DTO.
  for (const symbol of ['USD', 'UAH'] as const) {
    const minor = order.products.reduce(
      (sum, item) =>
        sum +
        BigInt(
          item.price
            .find((price) => price.symbol === symbol)!
            .value.replace('.', ''),
        ),
      0n,
    )
    if (
      order.totals[symbol] !==
      `${minor / 100n}.${String(minor % 100n).padStart(2, '0')}`
    )
      throw new Error('Invalid created totals')
  }
  return order
}
export function createProductCreationController(options: {
  authenticated: () => boolean
  context: () => number
  replace: (state: ProductCreationState) => void
  unauthenticated: () => void
  created: (order: OrderDetail) => void
  missing: (id: number) => void
  refresh: () => Promise<boolean>
  send: (
    id: number,
    input: ProductCreationInput,
    signal: AbortSignal,
  ) => Promise<{ status: number; body: unknown }>
}) {
  let state = createProductCreationState()
  let revision = 0
  let active: AbortController | undefined
  let disposed = false
  function publish(next: ProductCreationState) {
    state = next
    options.replace(next)
  }
  function clear() {
    revision++
    active?.abort()
    active = undefined
    publish(createProductCreationState())
  }
  function valid(version: number, context: number) {
    return (
      !disposed &&
      revision === version &&
      options.authenticated() &&
      context === options.context()
    )
  }
  return {
    clear,
    open(id: number, title: string) {
      if (disposed || state.id !== null || !options.authenticated()) return
      clear()
      publish({ ...state, id, title })
    },
    async submit(input: ProductCreationInput) {
      if (
        disposed ||
        state.id === null ||
        !['ready', 'rejected'].includes(state.status) ||
        !options.authenticated()
      )
        return
      const body = {
        ...input,
        title: input.title.trim(),
        serialNumber:
          typeof input.serialNumber === 'string'
            ? input.serialNumber.trim()
            : input.serialNumber,
        guarantee: { ...input.guarantee },
        price: { ...input.price },
      }
      if (!parseProductCreation(body)) {
        publish({
          ...state,
          status: 'rejected',
          errorCode: 'INVALID_PRODUCT_INPUT',
        })
        return
      }
      const id = state.id
      const version = ++revision
      const context = options.context()
      const request = new AbortController()
      active = request
      publish({ ...state, status: 'submitting', errorCode: null })
      try {
        const response = await options.send(id, body, request.signal)
        if (!valid(version, context)) return
        if (response.status === 401) {
          clear()
          options.unauthenticated()
          return
        }
        if (response.status === 404) {
          clear()
          options.missing(id)
          return
        }
        if ([400, 403, 413, 415].includes(response.status)) {
          publish({
            ...state,
            status: 'rejected',
            errorCode:
              response.status === 403
                ? 'ORIGIN_FORBIDDEN'
                : 'INVALID_PRODUCT_INPUT',
          })
          return
        }
        if (response.status !== 201) throw new Error('Unknown creation result')
        const order = parseCreated(response.body, id, body)
        clear()
        options.created(order)
      } catch {
        if (valid(version, context))
          publish({
            ...state,
            status: 'uncertain',
            errorCode: 'PRODUCT_CREATE_UNCERTAIN',
          })
      } finally {
        if (active === request) active = undefined
      }
    },
    async check() {
      if (
        disposed ||
        state.id === null ||
        state.status !== 'uncertain' ||
        !options.authenticated()
      )
        return
      const version = ++revision
      const context = options.context()
      publish({
        ...state,
        status: 'checking',
        errorCode: 'PRODUCT_CREATE_CHECKING',
      })
      let success = false
      try {
        success = await options.refresh()
      } catch {
        /* Read failure leaves mutation unknown. */
      }
      if (valid(version, context))
        publish({
          ...state,
          status: 'uncertain',
          errorCode: success
            ? 'PRODUCT_CREATE_CHECKED_UNKNOWN'
            : 'PRODUCT_CREATE_CHECK_FAILED',
        })
    },
    dispose() {
      disposed = true
      clear()
    },
  }
}
