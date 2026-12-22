import { describe, expect, it, vi } from 'vitest'
import {
  createProductDeletionController,
  createProductDeletionState,
} from '../app/inventory/product-deletion'
import { parseInventory } from '../app/inventory/state'

const product = parseInventory('products', {
  products: [
    {
      id: 7,
      title: 'Target',
      type: 'Monitors',
      order: 1,
      orderTitle: 'Order',
      isNew: 1,
      guarantee: { start: '2024-01-01', end: '2030-01-01' },
      price: [
        { value: '0.10', symbol: 'USD' },
        { value: '2600.05', symbol: 'UAH' },
      ],
    },
  ],
}).products[0]!
const order = {
  id: 1,
  title: 'Order',
  date: '2024-01-01T00:00:00.000Z',
  productCount: 0,
  totals: { USD: '0.00', UAH: '0.00' },
}
function setup() {
  let state = createProductDeletionState()
  let context = 1
  let authenticated = true
  const removed = vi.fn()
  const unauthenticated = vi.fn()
  const send = vi.fn(
    async (
      _id: number,
      method: 'GET' | 'DELETE',
      _signal: AbortSignal,
    ): Promise<{ status: number; body: unknown }> =>
      method === 'GET'
        ? { status: 200, body: { product } }
        : { status: 200, body: { deleted: true, order } },
  )
  const controller = createProductDeletionController({
    authenticated: () => authenticated,
    context: () => context,
    replace: (value) => {
      state = value
    },
    removed,
    unauthenticated,
    send,
  })
  return {
    controller,
    state: () => state,
    send,
    removed,
    unauthenticated,
    changeSession: () => {
      context++
    },
    logout: () => {
      authenticated = false
    },
  }
}
function deferred() {
  let resolve!: (response: { status: number; body: unknown }) => void
  const promise = new Promise<{ status: number; body: unknown }>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
describe('individual product deletion controller', () => {
  it('reads current product before enabling deletion, deletes only on confirmation and returns exact parent summary', async () => {
    const h = setup()
    await h.controller.open(product)
    expect(h.state().status).toBe('ready')
    expect(h.send.mock.calls.map((call) => call[1])).toEqual(['GET'])
    await h.controller.submit()
    expect(h.send.mock.calls.map((call) => call[1])).toEqual(['GET', 'DELETE'])
    expect(h.removed).toHaveBeenCalledWith(product, 'deleted', order)
    expect(h.state().target).toBeNull()
  })
  it('cancel does not delete and late reads cannot reopen a closed confirmation', async () => {
    const h = setup()
    const held = deferred()
    h.send.mockReturnValueOnce(held.promise)
    const reading = h.controller.open(product)
    const signal = h.send.mock.calls[0]![2]
    h.controller.clear()
    expect(signal.aborted).toBe(true)
    held.resolve({ status: 200, body: { product } })
    await reading
    await h.controller.submit()
    expect(h.state().target).toBeNull()
    expect(h.send.mock.calls.map((call) => call[1])).toEqual(['GET'])
  })
  it('deduplicates confirmation and rejects dismissal/revalidation while submitting', async () => {
    const h = setup()
    const held = deferred()
    await h.controller.open(product)
    h.send.mockReturnValueOnce(held.promise)
    const deleting = h.controller.submit()
    await h.controller.submit()
    h.controller.pause()
    h.controller.revalidate()
    await h.controller.open(product)
    expect(h.state().status).toBe('submitting')
    expect(h.send).toHaveBeenCalledTimes(2)
    held.resolve({ status: 200, body: { deleted: true, order } })
    await deleting
    expect(h.removed).toHaveBeenCalledTimes(1)
  })
  it.each([404, 401])(
    'handles GET %s as missing/invalidation, never as a writable snapshot',
    async (code) => {
      const h = setup()
      h.send.mockResolvedValueOnce({ status: code, body: {} })
      await h.controller.open(product)
      expect(h.state().target).toBeNull()
      expect(h.removed).toHaveBeenCalledTimes(code === 404 ? 1 : 0)
      expect(h.unauthenticated).toHaveBeenCalledTimes(code === 401 ? 1 : 0)
    },
  )
  it('rejects wrong product ownership/identity and malformed reads', async () => {
    for (const raw of [
      { ...product, id: 8 },
      { ...product, order: 2 },
      { ...product, isNew: '1' },
    ]) {
      const h = setup()
      h.send.mockResolvedValueOnce({ status: 200, body: { product: raw } })
      await h.controller.open(product)
      expect(h.state().status).toBe('error')
      await h.controller.submit()
      expect(h.send).toHaveBeenCalledTimes(1)
    }
  })
  it.each([503, 500, 'lost', 'malformed', 'wrong-parent'] as const)(
    'keeps %s outcomes uncertain and allows only a GET check, not a DELETE retry',
    async (outcome) => {
      const h = setup()
      await h.controller.open(product)
      if (outcome === 'lost') h.send.mockRejectedValueOnce(new Error('offline'))
      else
        h.send.mockResolvedValueOnce({
          status: typeof outcome === 'number' ? outcome : 200,
          body:
            outcome === 'wrong-parent'
              ? { deleted: true, order: { ...order, id: 2 } }
              : {},
        })
      await h.controller.submit()
      expect(h.state().status).toBe('uncertain')
      await h.controller.submit()
      await h.controller.retry()
      expect(h.state().errorCode).toBe('PRODUCT_DELETE_STILL_UNKNOWN')
      expect(h.state().status).toBe('uncertain')
      expect(h.state().product).toBeNull()
      expect(h.send.mock.calls.map((call) => call[1])).toEqual([
        'GET',
        'DELETE',
        'GET',
      ])
      expect(h.removed).not.toHaveBeenCalled()
      h.send.mockResolvedValueOnce({ status: 404, body: {} })
      await h.controller.retry()
      expect(h.removed).toHaveBeenCalledWith(product, 'missing', undefined)
    },
  )
  it('requires fresh verification after a normal rejection or background failure', async () => {
    const h = setup()
    await h.controller.open(product)
    h.controller.pause(true)
    expect(h.state().status).toBe('error')
    await h.controller.submit()
    await h.controller.retry()
    h.send.mockResolvedValueOnce({ status: 403, body: {} })
    await h.controller.submit()
    expect(h.state().errorCode).toBe('ORIGIN_FORBIDDEN')
    expect(h.state().product).toBeNull()
    await h.controller.submit()
    expect(h.send.mock.calls.map((call) => call[1])).toEqual([
      'GET',
      'GET',
      'DELETE',
    ])
  })
  it.each(['clear', 'session', 'logout', 'dispose'] as const)(
    'discards delayed deletion after %s, including stale 401',
    async (mode) => {
      const h = setup()
      const held = deferred()
      await h.controller.open(product)
      h.send.mockReturnValueOnce(held.promise)
      const deleting = h.controller.submit()
      if (mode === 'clear') h.controller.clear()
      if (mode === 'session') h.changeSession()
      if (mode === 'logout') h.logout()
      if (mode === 'dispose') h.controller.dispose()
      held.resolve({ status: 401, body: {} })
      await deleting
      expect(h.removed).not.toHaveBeenCalled()
      expect(h.unauthenticated).not.toHaveBeenCalled()
      expect(h.state().target).toBeNull()
    },
  )
})
