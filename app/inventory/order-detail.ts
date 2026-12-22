import { productSerial } from '../../shared/product-creation.mjs'
import {
  parseInventory,
  type OrderSummary,
  type InventoryProduct,
} from './state'

export interface OrderDetail extends OrderSummary {
  products: (InventoryProduct & { serialNumber: string })[]
}
export interface OrderDetailState {
  id: number | null
  status: 'idle' | 'pending' | 'ready' | 'error'
  order: OrderDetail | null
  refreshFailed?: boolean
}
export const createOrderDetailState = (): OrderDetailState => ({
  id: null,
  status: 'idle',
  order: null,
})

export function parseOrderDetail(
  body: unknown,
  expectedId: number,
): OrderDetail {
  const raw = (body as { order?: Record<string, unknown> } | null)?.order
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.products))
    throw new Error('Invalid order detail')
  const rawProducts = raw.products
  const order = parseInventory('orders', { orders: [raw] }).orders[0]!
  const products = parseInventory('products', {
    products: raw.products,
  }).products
  if (
    order.id !== expectedId ||
    order.productCount !== products.length ||
    products.some((product) => product.order !== expectedId) ||
    new Set(products.map((product) => product.id)).size !== products.length
  )
    throw new Error('Invalid order membership')
  return {
    ...order,
    products: products.map((product, index) => {
      const serialNumber = rawProducts[index].serialNumber
      if (
        typeof serialNumber !== 'string' ||
        productSerial(serialNumber) !== serialNumber
      )
        throw new Error('Invalid serial number')
      return { ...product, serialNumber }
    }),
  }
}

export interface InitialOrderSelection {
  state: OrderDetailState
  missing: boolean
}

export function createOrderDetailController(options: {
  initial?: OrderDetailState
  authenticated: () => boolean
  replace: (state: OrderDetailState) => void
  unauthenticated: () => void
  missing: (id: number) => void
  send: (
    id: number,
    signal: AbortSignal,
  ) => Promise<{ status: number; body: unknown }>
}) {
  let revision = 0
  let active: AbortController | undefined
  let selected: number | null = options.initial?.id ?? null
  let lastReady: OrderDetail | null = options.initial?.order ?? null
  let disposed = false
  let acknowledged = false
  function cancel() {
    revision++
    active?.abort()
    active = undefined
  }
  function clear() {
    cancel()
    selected = null
    lastReady = null
    acknowledged = false
    options.replace(createOrderDetailState())
  }
  return {
    clear,
    invalidate: cancel,
    accept(order: OrderDetail) {
      if (disposed || !options.authenticated()) return
      cancel()
      selected = order.id
      lastReady = parseOrderDetail({ order }, order.id)
      acknowledged = true
      options.replace({ id: selected, status: 'ready', order: lastReady })
    },
    // Blocking reads/reset discard details but retain selection intent.
    pause(unavailable = false) {
      cancel()
      if (unavailable && acknowledged && lastReady) {
        options.replace({
          id: selected,
          status: 'ready',
          order: lastReady,
          refreshFailed: true,
        })
        return
      }
      lastReady = null
      acknowledged = false
      options.replace({
        id: selected,
        status: unavailable && selected !== null ? 'error' : 'idle',
        order: null,
      })
    },
    async load(id: number, settings: { preserve?: boolean } = {}) {
      if (disposed) return
      const retained = settings.preserve && selected === id ? lastReady : null
      cancel()
      if (selected !== id) {
        lastReady = null
        acknowledged = false
      }
      if (!options.authenticated()) {
        clear()
        return
      }
      selected = id
      const version = revision
      const request = new AbortController()
      active = request
      options.replace({
        id,
        status: retained ? 'ready' : 'pending',
        order: retained,
      })
      try {
        const response = await options.send(id, request.signal)
        if (disposed || version !== revision || !options.authenticated()) return
        if (response.status === 401) {
          clear()
          options.unauthenticated()
        } else if (response.status === 404) {
          clear()
          options.missing(id)
        } else {
          if (response.status !== 200) throw new Error('Detail unavailable')
          const order = parseOrderDetail(response.body, id)
          lastReady = order
          acknowledged = false
          options.replace({ id, status: 'ready', order })
        }
      } catch {
        if (disposed || version !== revision || !options.authenticated()) return
        if (retained && acknowledged)
          options.replace({
            id,
            status: 'ready',
            order: retained,
            refreshFailed: true,
          })
        else options.replace({ id, status: 'error', order: null })
      } finally {
        if (active === request) active = undefined
      }
    },
    removeProduct(id: number) {
      if (disposed || !options.authenticated()) return
      cancel()
      if (!lastReady) return
      const products = lastReady.products.filter((product) => product.id !== id)
      const total = (symbol: 'USD' | 'UAH') => {
        const minor = products.reduce(
          (sum, product) =>
            sum +
            BigInt(
              product.price
                .find((price) => price.symbol === symbol)!
                .value.replace('.', ''),
            ),
          0n,
        )
        return `${minor / 100n}.${String(minor % 100n).padStart(2, '0')}`
      }
      lastReady = {
        ...lastReady,
        products,
        productCount: products.length,
        totals: { USD: total('USD'), UAH: total('UAH') },
      }
      options.replace({ id: selected, status: 'ready', order: lastReady })
    },
    dispose() {
      disposed = true
      clear()
    },
  }
}
