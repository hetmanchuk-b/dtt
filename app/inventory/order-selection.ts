import type { LocationQuery, RouteLocationRaw } from 'vue-router'
import type { InventoryState } from './state'

// Shared by global navigation ownership and named loading middleware.
// Do not bypass an already-pending cross-page navigation.
export function reuseOrdersList(
  to: string,
  from: string,
  state: InventoryState,
): boolean {
  return (
    to === '/orders' &&
    from === to &&
    state.resource === 'orders' &&
    state.status === 'ready' &&
    !state.activity?.navigation
  )
}

// Match the protected API's canonical positive PostgreSQL integer ID contract.
export function selectedOrderId(value: unknown): number | null {
  return typeof value === 'string' &&
    /^[1-9]\d{0,9}$/.test(value) &&
    Number(value) <= 2147483647
    ? Number(value)
    : null
}

export function orderLocation(id: number): string {
  return `/orders?order=${id}`
}

export function withoutOrder(route: {
  path: string
  query: LocationQuery
  hash: string
}): RouteLocationRaw {
  const { order: _order, ...query } = route.query
  return { path: route.path, query, hash: route.hash }
}

// Login carries only an ID, never a caller-supplied URL or arbitrary return path.
export function ordersAfterLogin(query: LocationQuery): string {
  const id = selectedOrderId(query.order)
  return id === null ? '/orders' : orderLocation(id)
}

export function loginForOrders(route: {
  path: string
  query: LocationQuery
}): RouteLocationRaw {
  const id =
    route.path === '/orders' ? selectedOrderId(route.query.order) : null
  return id === null
    ? '/login'
    : { path: '/login', query: { order: String(id) } }
}
