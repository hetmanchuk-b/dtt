import { describe, expect, it, vi } from 'vitest'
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
  isNew: 1,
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
  it('retains the acknowledged new order and cancels pre-creation GETs even if reconciliation fails', async () => {
    const held = deferred<{ status: number; body: unknown }>()
    const send = vi
      .fn()
      .mockReturnValueOnce(held.promise)
      .mockResolvedValue({ status: 503, body: {} })
    const h = setup(send)
    h.store.commit(
      'replaceInventory',
      parseInventory('orders', { orders: [order] }),
    )
    const oldRead = h.controller.load('orders', { preserve: true })
    const created = {
      ...order,
      id: 99,
      title: 'Created',
      totals: { USD: '0.00', UAH: '0.00' },
    }
    h.controller.addOrder(created)
    held.resolve({ status: 200, body: { orders: [order] } })
    await oldRead
    expect(h.store.state.inventory.orders.map((item) => item.id)).toEqual([
      1, 99,
    ])
    expect(await h.controller.load('orders', { preserve: true })).toBe(false)
    expect(h.store.state.inventory.orders[1]).toEqual(created)
    expect(h.store.state.inventory.activity?.status).toBe('error')
    created.totals.USD = '100.00'
    expect(h.store.state.inventory.orders[1]!.totals.USD).toBe('0.00')
    h.controller.clear()
    expect(h.store.state.inventory.orders).toEqual([])
  })
  it('keeps the parent and unrelated data, applies authoritative totals, and rejects stale pre-product-deletion reads', async () => {
    const held = deferred<{ status: number; body: unknown }>()
    const h = setup(() => held.promise)
    h.store.commit('replaceInventory', {
      ...parseInventory('products', {
        products: [product, { ...product, id: 8 }],
      }),
      orders: [
        { ...order, productCount: 1 },
        { ...order, id: 2 },
      ],
    })
    const reading = h.controller.load('products', { preserve: true })
    const empty = {
      ...order,
      productCount: 0,
      totals: { USD: '0.00', UAH: '0.00' },
    }
    h.controller.removeProduct(product.id, empty)
    expect(h.store.state.inventory.products.map((item) => item.id)).toEqual([8])
    expect(h.store.state.inventory.orders).toHaveLength(2)
    expect(h.store.state.inventory.orders[0]).toEqual(empty)
    held.resolve({ status: 200, body: { products: [product] } })
    await reading
    expect(h.store.state.inventory.products.map((item) => item.id)).toEqual([8])
    expect(h.store.state.inventory.activity).toBeUndefined()
  })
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
    expect(products.products[0]?.isNew).toBe(1)
    expect(products.products[0]?.guarantee.start).toBe('2024-02-29')
    expect(products.products[0]?.price[0]?.value).toBe('0.10')
    first.commit('clearProtectedState', 'SIGNED_OUT')
    expect(first.state.inventory.products).toEqual([])
    expect(products.products).toHaveLength(1)
    expect(snapshot.orders).toHaveLength(1)
  })

  it('preserves numeric new/used flags and rejects missing or malformed conditions', () => {
    for (const isNew of [0, 1]) {
      expect(
        parseInventory('products', { products: [{ ...product, isNew }] })
          .products[0]?.isNew,
      ).toBe(isNew)
    }
    for (const isNew of [undefined, null, true, false, '0', '1', -1, 2]) {
      expect(() =>
        parseInventory('products', { products: [{ ...product, isNew }] }),
      ).toThrow('Invalid product condition')
    }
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

  it('retains the exact ready data through background refresh, reports failure, and recovers', async () => {
    const held = deferred<{ status: number; body: unknown }>()
    let next = Promise.resolve({
      status: 200,
      body: { orders: [order] },
    }) as Promise<{ status: number; body: unknown }>
    const { controller, store } = setup(() => next)
    await controller.load('orders')
    const rows = store.state.inventory.orders
    next = held.promise
    const updating = controller.load('orders', { preserve: true })
    expect(store.state.inventory.orders).toBe(rows)
    expect(store.state.inventory).toMatchObject({
      status: 'ready',
      activity: { status: 'pending', navigation: false },
    })
    held.resolve({ status: 503, body: {} })
    expect(await updating).toBe(false)
    expect(store.state.inventory.orders).toBe(rows)
    expect(store.state.inventory.activity?.status).toBe('error')
    next = Promise.resolve({ status: 200, body: { orders: [] } })
    expect(await controller.load('orders', { preserve: true })).toBe(true)
    expect(store.state.inventory).toMatchObject({ status: 'ready', orders: [] })
    expect(store.state.inventory.activity).toBeUndefined()
  })

  it('stages a navigation without replacing the displayed resource until that exact route commits', async () => {
    const { controller, store } = setup(async (resource) => ({
      status: 200,
      body:
        resource === 'orders' ? { orders: [order] } : { products: [product] },
    }))
    await controller.load('orders')
    const to = {}
    controller.beginNavigation(to, 'products')
    await controller.load('products', { navigation: to, preserve: true })
    expect(store.state.inventory.resource).toBe('orders')
    expect(store.state.inventory.orders).toHaveLength(1)
    expect(controller.requestedResource()).toBe('products')
    expect(controller.finishNavigation({}, true)).toBeNull()
    expect(store.state.inventory.resource).toBe('orders')
    expect(controller.finishNavigation(to, true)).toBeNull()
    expect(store.state.inventory.resource).toBe('products')
    expect(store.state.inventory.products).toHaveLength(1)
    expect(store.state.inventory.activity).toBeUndefined()
  })

  it('discards cancelled and older same-resource navigation results without unlocking newer intent', async () => {
    const held = deferred<{ status: number; body: unknown }>()
    let calls = 0
    const { controller, store } = setup(async () =>
      ++calls === 1
        ? { status: 200, body: { products: [product] } }
        : held.promise,
    )
    await controller.load('products')
    const first = {},
      latest = {}
    controller.beginNavigation(first, 'products')
    const old = controller.load('products', {
      navigation: first,
      preserve: true,
    })
    controller.beginNavigation(latest, 'products')
    expect(controller.finishNavigation(first, false)).toBeNull()
    expect(store.state.inventory.activity?.navigation).toBe(true)
    controller.finishNavigation(latest, false)
    expect(store.state.inventory.activity).toBeUndefined()
    held.resolve({ status: 200, body: { products: [] } })
    expect(await old).toBe(false)
    expect(store.state.inventory.products).toHaveLength(1)
  })

  it('does not commit a staged pre-hide response and publishes only the fresh destination read', async () => {
    const held = deferred<{ status: number; body: unknown }>()
    let calls = 0
    const { controller, store } = setup(async (resource) =>
      resource === 'orders'
        ? { status: 200, body: { orders: [order] } }
        : ++calls === 1
          ? { status: 200, body: { products: [product] } }
          : held.promise,
    )
    await controller.load('orders')
    const to = {}
    controller.beginNavigation(to, 'products')
    await controller.load('products', { navigation: to, preserve: true })
    controller.invalidate()
    expect(controller.finishNavigation(to, true)).toBe('products')
    const fresh = controller.load('products', { preserve: true })
    expect(store.state.inventory.products).toEqual([])
    held.resolve({ status: 200, body: { products: [] } })
    expect(await fresh).toBe(true)
    expect(store.state.inventory).toMatchObject({
      resource: 'products',
      status: 'ready',
      products: [],
    })
  })

  it('publishes a destination read failure as an initial error, never an unrelated retained list', async () => {
    const { controller, store } = setup(async (resource) =>
      resource === 'orders'
        ? { status: 200, body: { orders: [order] } }
        : { status: 503, body: {} },
    )
    await controller.load('orders')
    const to = {}
    controller.beginNavigation(to, 'products')
    expect(
      await controller.load('products', { navigation: to, preserve: true }),
    ).toBe(false)
    expect(store.state.inventory.resource).toBe('orders')
    controller.finishNavigation(to, true)
    expect(store.state.inventory).toMatchObject({
      resource: 'products',
      status: 'error',
      orders: [],
      products: [],
    })
  })

  it('clear/reset discards retained snapshots and staged navigation even if old transport finishes', async () => {
    const held = deferred<{ status: number; body: unknown }>()
    let calls = 0
    const { controller, store } = setup(async () =>
      ++calls === 1
        ? { status: 200, body: { products: [product] } }
        : held.promise,
    )
    await controller.load('products')
    const to = {}
    controller.beginNavigation(to, 'products')
    const old = controller.load('products', { navigation: to, preserve: true })
    controller.clear()
    held.resolve({ status: 200, body: { products: [product] } })
    expect(await old).toBe(false)
    controller.finishNavigation(to, true)
    expect(store.state.inventory).toMatchObject({
      status: 'idle',
      products: [],
      orders: [],
    })
    expect(controller.requestedResource()).toBeNull()
  })

  it('a late middleware cannot retake ownership from a newer navigation or after it committed', async () => {
    const send = vi.fn(async (resource: 'orders' | 'products') => ({
      status: 200,
      body:
        resource === 'orders' ? { orders: [order] } : { products: [product] },
    }))
    const { controller, store } = setup(send)
    const old = {},
      latest = {}
    controller.beginNavigation(old, 'orders')
    controller.beginNavigation(latest, 'products')
    expect(await controller.load('orders', { navigation: old })).toBe(false)
    expect(send).not.toHaveBeenCalled()
    await controller.load('products', { navigation: latest })
    controller.finishNavigation(latest, true)
    expect(await controller.load('orders', { navigation: old })).toBe(false)
    expect(store.state.inventory.resource).toBe('products')
    expect(send).toHaveBeenCalledOnce()
  })

  it('a fresh same-resource request failing after navigation confirmation becomes an initial error', async () => {
    const stale = deferred<{ status: number; body: unknown }>()
    const fresh = deferred<{ status: number; body: unknown }>()
    let calls = 0
    const { controller, store } = setup(async () =>
      ++calls === 1
        ? { status: 200, body: { products: [product] } }
        : calls === 2
          ? stale.promise
          : fresh.promise,
    )
    await controller.load('products')
    const to = {}
    controller.beginNavigation(to, 'products')
    const old = controller.load('products', { navigation: to, preserve: true })
    controller.invalidate()
    const loading = controller.load('products', { preserve: true })
    expect(controller.finishNavigation(to, true)).toBe('products')
    fresh.resolve({ status: 503, body: {} })
    await loading
    expect(store.state.inventory).toMatchObject({
      status: 'error',
      products: [],
    })
    stale.resolve({ status: 200, body: { products: [product] } })
    expect(await old).toBe(false)
    expect(store.state.inventory.products).toEqual([])
  })

  it('resumes an interrupted background read after a cancelled departure without a stuck pending flag', async () => {
    const held = deferred<{ status: number; body: unknown }>()
    let calls = 0
    const { controller, store } = setup(async () =>
      ++calls === 1 ? { status: 200, body: { orders: [order] } } : held.promise,
    )
    await controller.load('orders')
    const background = controller.load('orders', { preserve: true })
    const to = {}
    controller.beginNavigation(to, 'products')
    expect(controller.finishNavigation(to, false)).toBe('orders')
    expect(store.state.inventory.activity).toBeUndefined()
    expect(store.state.inventory.orders).toHaveLength(1)
    held.resolve({ status: 200, body: { orders: [] } })
    expect(await background).toBe(false)
    await controller.load('orders', { preserve: true })
    expect(store.state.inventory.orders).toEqual([])
    expect(store.state.inventory.activity).toBeUndefined()
  })

  it('coalesces wakes with a prepared navigation until a fresh visibility generation invalidates it', async () => {
    const send = vi.fn(async () => ({
      status: 200,
      body: { products: [product] },
    }))
    const { controller } = setup(send)
    const to = {}
    controller.beginNavigation(to, 'products')
    await controller.load('products', { navigation: to })
    await controller.load('products', { preserve: true })
    expect(send).toHaveBeenCalledOnce()
    controller.invalidate()
    await controller.load('products', { preserve: true })
    expect(send).toHaveBeenCalledTimes(2)
    controller.finishNavigation(to, true)
  })

  it('cannot commit or reuse prepared protected data after authentication was lost', async () => {
    const { controller, store } = setup(async () => ({
      status: 200,
      body: { products: [product] },
    }))
    const to = {}
    controller.beginNavigation(to, 'products')
    await controller.load('products', { navigation: to })
    store.commit('patchSession', { status: 'anonymous' })
    controller.finishNavigation(to, true)
    expect(store.state.inventory).toMatchObject({
      status: 'idle',
      products: [],
      orders: [],
    })
    expect(await controller.load('products', { preserve: true })).toBe(false)
  })

  it('records a non-fetching destination while session is unknown and loads it after successful validation', async () => {
    const send = vi.fn(async () => ({ status: 200, body: { orders: [order] } }))
    const { controller, store } = setup(send)
    store.commit('patchSession', { status: 'unknown' })
    const to = {}
    controller.beginNavigation(to, 'orders')
    expect(send).not.toHaveBeenCalled()
    expect(controller.requestedResource()).toBe('orders')
    expect(store.state.inventory.orders).toEqual([])
    store.commit('patchSession', { status: 'authenticated' })
    expect(await controller.load('orders', { navigation: to })).toBe(true)
    controller.finishNavigation(to, true)
    expect(store.state.inventory).toMatchObject({
      status: 'ready',
      resource: 'orders',
      orders: [order],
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
