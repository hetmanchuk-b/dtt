import { describe, expect, it } from 'vitest'
import { createInventoryState } from '../app/inventory/state'
import {
  loginForOrders,
  ordersAfterLogin,
  selectedOrderId,
  reuseOrdersList,
  withoutOrder,
} from '../app/inventory/order-selection'

describe('shared order selection URL contract', () => {
  it('reuses only ready Orders lists and never bypasses pending cross-page ownership', () => {
    const ready = {
      ...createInventoryState(),
      resource: 'orders' as const,
      status: 'ready' as const,
    }
    expect(reuseOrdersList('/orders', '/orders', ready)).toBe(true)
    expect(reuseOrdersList('/orders', '/products', ready)).toBe(false)
    expect(reuseOrdersList('/products', '/products', ready)).toBe(false)
    expect(
      reuseOrdersList('/orders', '/orders', { ...ready, status: 'error' }),
    ).toBe(false)
    expect(
      reuseOrdersList('/orders', '/orders', {
        ...ready,
        activity: { resource: 'products', status: 'pending', navigation: true },
      }),
    ).toBe(false)
    expect(
      reuseOrdersList('/orders', '/orders', {
        ...ready,
        activity: { resource: 'orders', status: 'error', navigation: false },
      }),
    ).toBe(true)
  })
  it('accepts only scalar canonical positive PostgreSQL integer IDs', () => {
    expect(selectedOrderId('1')).toBe(1)
    expect(selectedOrderId('2147483647')).toBe(2147483647)
    for (const invalid of [
      undefined,
      null,
      [],
      ['1'],
      ['1', '2'],
      1,
      '',
      '0',
      '-1',
      '01',
      '1.0',
      '1e2',
      ' 1',
      '1 ',
      '2147483648',
      '99999999999',
      'https://evil.example',
      '//evil.example',
      '/orders?order=1',
    ])
      expect(selectedOrderId(invalid)).toBeNull()
  })
  it('removes only selection, preserving unrelated queries and fragment', () => {
    const route = {
      path: '/orders',
      query: { order: '3', keep: ['a', 'b'], empty: null },
      hash: '#details',
    }
    expect(withoutOrder(route)).toEqual({
      path: '/orders',
      query: { keep: ['a', 'b'], empty: null },
      hash: '#details',
    })
    expect(route.query.order).toBe('3')
  })
  it('carries only validated Orders intent through login, never arbitrary URLs', () => {
    expect(
      loginForOrders({
        path: '/orders',
        query: { order: '2', redirect: 'https://evil.example' },
      }),
    ).toEqual({ path: '/login', query: { order: '2' } })
    expect(loginForOrders({ path: '/products', query: { order: '2' } })).toBe(
      '/login',
    )
    expect(
      loginForOrders({ path: '/orders', query: { order: ['1', '2'] } }),
    ).toBe('/login')
    expect(ordersAfterLogin({ order: '2', returnTo: '//evil.example' })).toBe(
      '/orders?order=2',
    )
    for (const query of [
      {},
      { redirect: 'https://evil.example' },
      { order: '//evil.example' },
      { order: ['1', '2'] },
    ])
      expect(ordersAfterLogin(query)).toBe('/orders')
  })
})
