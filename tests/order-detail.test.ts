import { describe, expect, it, vi } from 'vitest'
import {
  createOrderDetailController,
  createOrderDetailState,
  parseOrderDetail,
} from '../app/inventory/order-detail'

const summary = {
  id: 1,
  title: 'Order',
  date: '2024-02-29T00:00:00.000Z',
  productCount: 1,
  totals: { USD: '0.10', UAH: '99999999999999.99' },
}
const product = {
  id: 7,
  title: 'Product',
  isNew: 0,
  type: 'Monitors',
  order: 1,
  orderTitle: 'Order',
  serialNumber: '0001234-AZ',
  guarantee: { start: '2024-02-29', end: '2030-01-01' },
  price: [
    { value: '0.10', symbol: 'USD' },
    { value: '99999999999999.99', symbol: 'UAH' },
  ],
}
const body = { order: { ...summary, products: [product], secret: 'private' } }
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
function setup(
  send: Parameters<typeof createOrderDetailController>[0]['send'],
) {
  let state = createOrderDetailState()
  let authenticated = true
  const missing = vi.fn()
  const unauthenticated = vi.fn(() => {
    authenticated = false
  })
  const controller = createOrderDetailController({
    authenticated: () => authenticated,
    replace: (value) => {
      state = value
    },
    missing,
    unauthenticated,
    send,
  })
  return { controller, state: () => state, missing, unauthenticated }
}
describe('order detail snapshot', () => {
  it('removes a single product without closing its order and recalculates independent prices exactly', async () => {
    const other = {
      ...product,
      id: 8,
      price: [
        { value: '0.02', symbol: 'USD' },
        { value: '10000000000000.03', symbol: 'UAH' },
      ],
    }
    const send = vi.fn(async () => ({
      status: 200,
      body: {
        order: { ...summary, productCount: 2, products: [product, other] },
      },
    }))
    const h = setup(send)
    await h.controller.load(1)
    h.controller.removeProduct(product.id)
    expect(h.state().id).toBe(1)
    expect(h.state().order?.products.map((item) => item.id)).toEqual([8])
    expect(h.state().order?.productCount).toBe(1)
    expect(h.state().order?.totals).toEqual({
      USD: '0.02',
      UAH: '10000000000000.03',
    })
    h.controller.removeProduct(8)
    expect(h.state().order?.productCount).toBe(0)
    expect(h.state().order?.totals).toEqual({ USD: '0.00', UAH: '0.00' })
    expect(h.state().id).toBe(1)
  })
  it('allowlists exact public data and supports empty orders', () => {
    const parsed = parseOrderDetail(body, 1)
    expect(parsed.products[0]?.serialNumber).toBe('0001234-AZ')
    expect(parsed.products[0]?.isNew).toBe(0)
    expect(parsed.totals.UAH).toBe('99999999999999.99')
    expect(parsed.products[0]?.guarantee.start).toBe('2024-02-29')
    expect(JSON.stringify(parsed)).not.toContain('private')
    expect(
      parseOrderDetail(
        { order: { ...summary, productCount: 0, products: [] } },
        1,
      ).products,
    ).toEqual([])
  })
  it('rejects mismatched ownership, ID, counts, duplicates and malformed fields', () => {
    for (const order of [
      { ...summary, id: 2, products: [product] },
      { ...summary, products: [{ ...product, order: 2 }] },
      { ...summary, productCount: 0, products: [product] },
      { ...summary, productCount: 2, products: [product, product] },
      ...[
        1234,
        undefined,
        null,
        '',
        '  ',
        'x'.repeat(256),
        '\u0000',
        '\ud800',
      ].map((serialNumber) => ({
        ...summary,
        products: [{ ...product, serialNumber }],
      })),
      ...[undefined, null, true, false, '1', 2, -1].map((isNew) => ({
        ...summary,
        products: [{ ...product, isNew }],
      })),
      {
        ...summary,
        products: [{ ...product, price: [{ value: 0.1, symbol: 'USD' }] }],
      },
    ])
      expect(() => parseOrderDetail({ order }, 1)).toThrow()
    for (const invalid of [
      null,
      {},
      { order: [] },
      { order: { ...summary, products: null } },
    ])
      expect(() => parseOrderDetail(invalid, 1)).toThrow()
  })
})
describe('order detail request lifecycle', () => {
  it('accepts an authoritative creation snapshot, rejects stale reads and retains it until a successful new read', async () => {
    const held = deferred<{ status: number; body: unknown }>()
    const send = vi
      .fn()
      .mockReturnValueOnce(held.promise)
      .mockResolvedValueOnce({ status: 503, body: {} })
      .mockResolvedValue({ status: 200, body })
    const h = setup(send)
    const oldRead = h.controller.load(1)
    const order = parseOrderDetail(body, 1)
    h.controller.accept(order)
    order.products[0]!.title = 'Mutated outside'
    held.resolve({
      status: 200,
      body: { order: { ...summary, productCount: 0, products: [] } },
    })
    await oldRead
    expect(h.state().order?.products[0]!.title).toBe('Product')
    h.controller.pause(true)
    expect(h.state().status).toBe('ready')
    expect(h.state().refreshFailed).toBe(true)
    await h.controller.load(1, { preserve: true })
    expect(h.state().order?.products).toHaveLength(1)
    expect(h.state().refreshFailed).toBe(true)
    await h.controller.load(1, { preserve: true })
    expect(h.state().refreshFailed).toBeUndefined()
    h.controller.pause(true)
    expect(h.state().status).toBe('error')
    expect(h.state().order).toBeNull()
  })
  it('keeps a ready selected detail during background revalidation but never after clear/reset', async () => {
    const held = deferred<{ status: number; body: unknown }>()
    let calls = 0
    const { controller, state } = setup(async () =>
      ++calls === 1 ? { status: 200, body } : held.promise,
    )
    await controller.load(1)
    const before = state().order
    const refreshing = controller.load(1, { preserve: true })
    expect(state()).toMatchObject({ status: 'ready', id: 1 })
    expect(state().order).toBe(before)
    controller.invalidate()
    expect(state().order).toBe(before)
    controller.clear()
    held.resolve({ status: 200, body })
    await refreshing
    expect(state()).toEqual(createOrderDetailState())
  })
  it('keeps only the latest selection even if abort is ignored', async () => {
    const old = deferred<{ status: number; body: unknown }>()
    const signals: AbortSignal[] = []
    const { controller, state } = setup((id, signal) => {
      signals.push(signal)
      return id === 1
        ? old.promise
        : Promise.resolve({
            status: 200,
            body: {
              order: {
                ...summary,
                id: 2,
                products: [{ ...product, order: 2 }],
              },
            },
          })
    })
    const loading = controller.load(1)
    await controller.load(2)
    expect(signals[0]?.aborted).toBe(true)
    old.resolve({ status: 200, body })
    await loading
    expect(state()).toMatchObject({ id: 2, status: 'ready', order: { id: 2 } })
  })
  it.each(['clear', 'pause', 'dispose'] as const)(
    'invalidates in-flight work on %s',
    async (operation) => {
      const pending = deferred<{ status: number; body: unknown }>()
      let signal: AbortSignal | undefined
      const { controller, state, missing } = setup((_id, value) => {
        signal = value
        return pending.promise
      })
      const loading = controller.load(1)
      controller[operation]()
      expect(signal?.aborted).toBe(true)
      pending.resolve({ status: 404, body: {} })
      await loading
      expect(missing).not.toHaveBeenCalled()
      expect(state()).toEqual({
        id: operation === 'pause' ? 1 : null,
        status: 'idle',
        order: null,
      })
      if (operation === 'dispose') {
        await controller.load(2)
        expect(state().id).toBeNull()
      }
    },
  )
  it('handles 404 separately from 401 and suppresses anonymous requests', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ status: 404, body: {} })
      .mockResolvedValue({ status: 401, body: {} })
    const { controller, missing, unauthenticated, state } = setup(send)
    await controller.load(1)
    expect(missing).toHaveBeenCalledOnce()
    expect(unauthenticated).not.toHaveBeenCalled()
    await controller.load(1)
    expect(unauthenticated).toHaveBeenCalledOnce()
    await controller.load(1)
    expect(send).toHaveBeenCalledTimes(2)
    expect(state()).toEqual(createOrderDetailState())
  })
  it('offers retry on transport/service/malformed data without retaining old products', async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ status: 200, body })
      .mockResolvedValueOnce({ status: 503, body: { secret: 'private' } })
      .mockRejectedValueOnce(new Error('private'))
      .mockResolvedValueOnce({ status: 200, body: {} })
      .mockResolvedValue({ status: 200, body })
    const { controller, state } = setup(send)
    await controller.load(1)
    expect(state().order?.products).toHaveLength(1)
    for (let i = 0; i < 3; i++) {
      await controller.load(1)
      expect(state()).toEqual({ id: 1, status: 'error', order: null })
    }
    await controller.load(1)
    expect(state().status).toBe('ready')
  })
})
