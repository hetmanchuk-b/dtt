export type InventoryResource = 'orders' | 'products'
export interface OrderSummary {
  id: number
  title: string
  date: string
  productCount: number
  totals: { USD: string; UAH: string }
}
export interface InventoryProduct {
  id: number
  title: string
  isNew: 0 | 1
  type: string
  order: number
  orderTitle: string
  guarantee: { start: string; end: string }
  price: { value: string; symbol: 'USD' | 'UAH' }[]
}
export interface InventoryState {
  resource: InventoryResource | null
  status: 'idle' | 'pending' | 'ready' | 'error'
  orders: OrderSummary[]
  products: InventoryProduct[]
  // Read activity is separate from the last successfully displayed resource.
  activity?: {
    resource: InventoryResource
    status: 'pending' | 'error'
    navigation: boolean
  }
}
export function createInventoryState(): InventoryState {
  return { resource: null, status: 'idle', orders: [], products: [] }
}

const record = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Invalid inventory')
  return value as Record<string, unknown>
}
const text = (value: unknown): string => {
  if (typeof value !== 'string') throw new Error('Invalid inventory text')
  return value
}
const integer = (value: unknown, minimum = 1): number => {
  if (!Number.isSafeInteger(value) || (value as number) < minimum)
    throw new Error('Invalid inventory integer')
  return value as number
}
const money = (value: unknown): string => {
  const result = text(value)
  if (!/^\d+\.\d{2}$/.test(result)) throw new Error('Invalid inventory money')
  return result
}
const calendarDate = (value: unknown): string => {
  const result = text(value)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(result))
    throw new Error('Invalid calendar date')
  return result
}

// Pick only public render fields. Never serialize raw transport/error envelopes.
export function parseInventory(
  resource: InventoryResource,
  body: unknown,
): InventoryState {
  const rows = record(body)[resource]
  if (!Array.isArray(rows)) throw new Error('Invalid inventory list')
  const state = createInventoryState()
  state.resource = resource
  state.status = 'ready'
  if (resource === 'orders') {
    state.orders = rows.map((value) => {
      const row = record(value)
      const totals = record(row.totals)
      const date = text(row.date)
      if (
        !/^\d{4}-\d{2}-\d{2}T.*Z$/.test(date) ||
        !Number.isFinite(Date.parse(date))
      )
        throw new Error('Invalid order instant')
      return {
        id: integer(row.id),
        title: text(row.title),
        date,
        productCount: integer(row.productCount, 0),
        totals: { USD: money(totals.USD), UAH: money(totals.UAH) },
      }
    })
  } else {
    state.products = rows.map((value) => {
      const row = record(value)
      const guarantee = record(row.guarantee)
      if (row.isNew !== 0 && row.isNew !== 1)
        throw new Error('Invalid product condition')
      if (!Array.isArray(row.price) || row.price.length !== 2)
        throw new Error('Invalid product prices')
      const price: InventoryProduct['price'] = row.price.map((value) => {
        const item = record(value)
        if (item.symbol !== 'USD' && item.symbol !== 'UAH')
          throw new Error('Invalid currency')
        return { value: money(item.value), symbol: item.symbol }
      })
      if (new Set(price.map((item) => item.symbol)).size !== 2)
        throw new Error('Duplicate currency')
      return {
        id: integer(row.id),
        title: text(row.title),
        isNew: row.isNew,
        type: text(row.type),
        order: integer(row.order),
        orderTitle: text(row.orderTitle),
        guarantee: {
          start: calendarDate(guarantee.start),
          end: calendarDate(guarantee.end),
        },
        price,
      }
    })
  }
  return state
}

export function inventoryResource(path: string): InventoryResource | null {
  const canonicalPath = path.replace(/\/+$/, '').toLowerCase()
  if (canonicalPath === '/orders') return 'orders'
  if (canonicalPath === '/products' || canonicalPath === '/overview')
    return 'products'
  return null
}

export function inventorySnapshot(state: InventoryState): InventoryState {
  return {
    resource: state.resource,
    status: state.status,
    ...(state.activity ? { activity: { ...state.activity } } : {}),
    orders: state.orders.map((order) => ({
      ...order,
      totals: { ...order.totals },
    })),
    products: state.products.map((product) => ({
      ...product,
      guarantee: { ...product.guarantee },
      price: product.price.map((price) => ({ ...price })),
    })),
  }
}
