import { describe, expect, it } from 'vitest'
import { createAppStore } from '../app/store'
import { createInventoryController } from '../app/inventory/controller'
import {
  inventoryResource,
  inventorySnapshot,
  parseInventory,
} from '../app/inventory/state'

const order = {
  id: 1,
  title: 'Only first request',
  date: '2026-01-01T00:00:00.000Z',
  productCount: 0,
  totals: { USD: '0.00', UAH: '99999999999999.99' },
}
const product = {
  id: 7,
  title: 'Product',
  type: 'Monitors',
  order: 1,
  orderTitle: order.title,
  guarantee: { start: '2024-02-29', end: '2030-01-01' },
  price: [
    { symbol: 'USD', value: '0.10' },
    { symbol: 'UAH', value: '2600.05' },
  ],
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
function setup(send: Parameters<typeof createInventoryController>[0]['send']) {
  const store = createAppStore()
  store.commit('patchSession', { status: 'authenticated' })
  const controller = createInventoryController({
    state: () => store.state.inventory,
    authenticated: () => store.state.session.status === 'authenticated',
    replace: (state) => store.commit('replaceInventory', state),
    unauthenticated: () => store.commit('clearProtectedState', null),
    send,
  })
  return { store, controller }
}

describe('inventory state and lifecycle', () => {
  it('resolves canonical, trailing-slash and case-insensitive router paths', () => {
    for (const path of ['/orders', '/orders/', '/Orders', '/ORDERS/'])
      expect(inventoryResource(path)).toBe('orders')
    for (const path of [
      '/products',
      '/products/',
      '/overview',
      '/overview/',
      '/Products',
      '/OVERVIEW/',
    ])
      expect(inventoryResource(path)).toBe('products')
    expect(inventoryResource('/login')).toBeNull()
  })
  it('isolates requests, allowlists fields, and snapshots exact money/calendar dates', () => {
    const first = createAppStore()
    const second = createAppStore()
    first.commit(
      'replaceInventory',
      parseInventory('orders', {
        orders: [{ ...order, token: 'never serialize' }],
      }),
    )
    const snapshot = inventorySnapshot(first.state.inventory)
    expect(second.state.inventory.orders).toEqual([])
    expect(snapshot.orders[0]?.totals.UAH).toBe('99999999999999.99')
    expect(JSON.stringify(snapshot)).not.toContain('never serialize')
    first.commit(
      'replaceInventory',
      parseInventory('products', { products: [product] }),
    )
    const products = inventorySnapshot(first.state.inventory)
    expect(products.products[0]?.guarantee.start).toBe('2024-02-29')
    expect(products.products[0]?.price[0]?.value).toBe('0.10')
    first.commit('clearProtectedState', 'SIGNED_OUT')
    expect(first.state.inventory.products).toEqual([])
    expect(products.products).toHaveLength(1)
    expect(snapshot.orders).toHaveLength(1)
  })

  it('discards responses after invalidation, even if transport ignores abort', async () => {
    const pending = deferred<{ status: number; body: unknown }>()
    let signal: AbortSignal | undefined
    const { store, controller } = setup((_resource, value) => {
      signal = value
      return pending.promise
    })
    const loading = controller.load('orders')
    store.commit('clearProtectedState', 'SIGNED_OUT')
    controller.clear()
    expect(signal?.aborted).toBe(true)
    pending.resolve({ status: 200, body: { orders: [order] } })
    await loading
    expect(store.state.inventory.orders).toEqual([])
    expect(store.state.inventory.status).toBe('idle')
  })

  it('allows only the latest navigation to replace state', async () => {
    const pending = deferred<{ status: number; body: unknown }>()
    const { store, controller } = setup((resource) =>
      resource === 'orders'
        ? pending.promise
        : Promise.resolve({ status: 200, body: { products: [product] } }),
    )
    const old = controller.load('orders')
    await controller.load('products')
    pending.resolve({ status: 200, body: { orders: [order] } })
    await old
    expect(store.state.inventory.resource).toBe('products')
    expect(store.state.inventory.orders).toEqual([])
    expect(store.state.inventory.products).toHaveLength(1)
  })

  it('clears stale data on empty, malformed, failed and rejected requests', async () => {
    let response: { status: number; body: unknown } = {
      status: 200,
      body: { orders: [order] },
    }
    let reject = false
    const { store, controller } = setup(async () => {
      if (reject) throw new Error('private detail')
      return response
    })
    await controller.load('orders')
    expect(store.state.inventory.orders).toHaveLength(1)
    response = { status: 200, body: { orders: [] } }
    await controller.load('orders')
    expect(store.state.inventory).toMatchObject({ status: 'ready', orders: [] })
    for (const invalid of [
      { status: 503, body: { detail: 'private' } },
      {
        status: 200,
        body: { orders: [{ ...order, totals: { USD: 0.1, UAH: '0.00' } }] },
      },
    ]) {
      response = invalid
      await controller.load('orders')
      expect(store.state.inventory).toMatchObject({
        status: 'error',
        orders: [],
        products: [],
      })
      expect(store.state.session.status).toBe('authenticated')
      expect(JSON.stringify(store.state)).not.toContain('private')
    }
    reject = true
    await controller.load('orders')
    expect(store.state.inventory.status).toBe('error')
    controller.dispose()
    expect(store.state.inventory.status).toBe('idle')
  })

  it('coalesces overlapping reads and rejects a pre-deletion GET, even after a cleared wake', async () => {
    const held = deferred<{ status: number; body: unknown }>()
    let reads = 0
    const { controller, store } = setup(async () => {
      reads++
      return reads === 1
        ? { status: 200, body: { orders: [order] } }
        : held.promise
    })
    await controller.load('orders')
    const waking = controller.load('orders')
    expect(controller.load('orders')).toBe(waking)
    expect(reads).toBe(2)
    controller.removeOrder(1)
    expect(store.state.inventory).toMatchObject({ status: 'ready', orders: [] })
    held.resolve({ status: 200, body: { orders: [order] } })
    expect(await waking).toBe(false)
    expect(store.state.inventory.orders).toEqual([])
  })

  it('retains a confirmed local deletion on reconciliation failure and accepts a later fresh reset', async () => {
    let fail = false
    const { controller, store } = setup(async () =>
      fail
        ? { status: 503, body: {} }
        : { status: 200, body: { orders: [order] } },
    )
    await controller.load('orders')
    controller.removeOrder(1)
    fail = true
    expect(await controller.load('orders', { preserve: true })).toBe(false)
    expect(store.state.inventory).toMatchObject({ status: 'ready', orders: [] })
    fail = false
    expect(await controller.load('orders', { preserve: true })).toBe(true)
    expect(store.state.inventory.orders).toHaveLength(1)
  })

  it('removes products owned by the deleted order and forgets cached data on auth clear', async () => {
    const { controller, store } = setup(async () => ({
      status: 200,
      body: { products: [product, { ...product, id: 8, order: 2 }] },
    }))
    await controller.load('products')
    controller.removeOrder(1)
    expect(
      store.state.inventory.products.map((product) => product.order),
    ).toEqual([2])
    expect(store.state.inventory.products[0]?.price[0]?.value).toBe('0.10')
    controller.clear()
    controller.removeOrder(1)
    expect(store.state.inventory).toMatchObject({
      status: 'idle',
      orders: [],
      products: [],
    })
  })

  it('treats protected API 401 as session invalidation and never loads anonymously', async () => {
    let calls = 0
    const { store, controller } = setup(async () => {
      calls++
      return { status: 401, body: {} }
    })
    await controller.load('orders')
    expect(store.state.session.status).toBe('anonymous')
    expect(store.state.inventory.orders).toEqual([])
    await controller.load('products')
    expect(calls).toBe(1)
  })
})
