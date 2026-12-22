import { describe, expect, it, vi } from 'vitest'
import {
  createOrderDeletionController,
  createOrderDeletionState,
} from '../app/inventory/order-deletion'
const order = {
  id: 1,
  title: 'Order',
  date: '2026-01-01T00:00:00.000Z',
  productCount: 0,
  totals: { USD: '0.00', UAH: '0.00' },
  products: [],
}
const ok = { status: 200, body: { order } }
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { resolve, promise }
}
function setup() {
  let state = createOrderDeletionState()
  let epoch = 0
  let authenticated = true
  const send = vi
    .fn<Parameters<typeof createOrderDeletionController>[0]['send']>()
    .mockResolvedValue(ok)
  const reconcile = vi.fn().mockResolvedValue(true)
  const removed = vi.fn()
  const unauthenticated = vi.fn(() => {
    authenticated = false
  })
  const controller = createOrderDeletionController({
    authenticated: () => authenticated,
    context: () => epoch,
    replace: (value) => {
      state = value
    },
    send,
    reconcile,
    removed,
    unauthenticated,
  })
  return {
    controller,
    state: () => state,
    send,
    removed,
    reconcile,
    unauthenticated,
    changeSession: () => {
      epoch++
    },
  }
}
describe('confirmed order deletion lifecycle', () => {
  it('requires a verified target snapshot and cancellation sends no DELETE', async () => {
    const { controller, state, send, removed } = setup()
    await controller.submit()
    expect(send).not.toHaveBeenCalled()
    await controller.open(1, 'Old title')
    expect(state()).toMatchObject({
      status: 'ready',
      title: 'Order',
      order: { productCount: 0 },
    })
    controller.clear()
    expect(state()).toEqual(createOrderDeletionState())
    expect(send.mock.calls.map((call) => call[1])).toEqual(['GET'])
    expect(removed).not.toHaveBeenCalled()
  })
  it('deduplicates submit, blocks revalidation while pending and applies success once', async () => {
    const { controller, state, send, removed } = setup()
    await controller.open(1, 'Order')
    const held = deferred<{ status: number; body: unknown }>()
    send.mockReturnValueOnce(held.promise)
    const deleting = controller.submit()
    expect(state().status).toBe('submitting')
    await controller.submit()
    controller.pause()
    controller.revalidate(false)
    expect(send.mock.calls).toHaveLength(2)
    expect(send.mock.calls[1]![2].aborted).toBe(false)
    held.resolve({ status: 200, body: { deleted: true } })
    await deleting
    expect(removed).toHaveBeenCalledExactlyOnceWith(1, 'deleted')
    expect(state()).toEqual(createOrderDeletionState())
  })
  it.each([403, 503])(
    'preserves inventory on HTTP %s and requires a new GET before explicit retry',
    async (status) => {
      const { controller, state, send, removed, reconcile } = setup()
      await controller.open(1, 'Order')
      send.mockResolvedValueOnce({ status, body: { private: 'never render' } })
      await controller.submit()
      expect(state()).toMatchObject({ status: 'error', order: null })
      expect(JSON.stringify(state())).not.toContain('never render')
      await controller.submit()
      expect(send).toHaveBeenCalledTimes(2)
      expect(removed).not.toHaveBeenCalled()
      expect(reconcile).not.toHaveBeenCalled()
      await controller.retry()
      expect(state().status).toBe('ready')
      expect(send.mock.calls.map((call) => call[1])).toEqual([
        'GET',
        'DELETE',
        'GET',
      ])
    },
  )
  it('treats transport errors and malformed success as uncertain, never retries DELETE automatically', async () => {
    for (const malformed of [false, true]) {
      const { controller, state, send, removed, reconcile } = setup()
      await controller.open(1, 'Order')
      if (malformed) send.mockResolvedValueOnce({ status: 200, body: {} })
      else send.mockRejectedValueOnce(new Error('timeout'))
      await controller.submit()
      expect(state()).toMatchObject({
        status: 'uncertain',
        order: null,
        errorCode: 'DELETE_UNCERTAIN',
      })
      await controller.submit()
      controller.pause()
      controller.revalidate(true)
      expect(send).toHaveBeenCalledTimes(2)
      reconcile.mockResolvedValueOnce(false)
      await controller.retry()
      expect(state().status).toBe('uncertain')
      await controller.retry()
      expect(state().status).toBe('ready')
      expect(send.mock.calls.map((call) => call[1])).toEqual([
        'GET',
        'DELETE',
        'GET',
        'GET',
      ])
      expect(removed).not.toHaveBeenCalled()
    }
  })
  it.each(['GET', 'DELETE'] as const)(
    'handles %s 404 as a recoverable missing target',
    async (method) => {
      const { controller, state, send, removed } = setup()
      if (method === 'DELETE') await controller.open(1, 'Order')
      send.mockResolvedValueOnce({ status: 404, body: {} })
      if (method === 'GET') await controller.open(1, 'Order')
      else await controller.submit()
      expect(removed).toHaveBeenCalledExactlyOnceWith(1, 'missing')
      expect(state().id).toBeNull()
    },
  )
  it('can establish a missing target after an uncertain outcome', async () => {
    const { controller, send, removed } = setup()
    await controller.open(1, 'Order')
    send.mockRejectedValueOnce(new Error('lost response'))
    await controller.submit()
    send.mockResolvedValueOnce({ status: 404, body: {} })
    await controller.retry()
    expect(removed).toHaveBeenCalledExactlyOnceWith(1, 'missing')
  })
  it.each(['GET', 'DELETE'] as const)(
    'invalidates auth on %s 401',
    async (method) => {
      const { controller, send, unauthenticated, removed } = setup()
      if (method === 'DELETE') await controller.open(1, 'Order')
      send.mockResolvedValueOnce({ status: 401, body: {} })
      if (method === 'GET') await controller.open(1, 'Order')
      else await controller.submit()
      expect(unauthenticated).toHaveBeenCalledOnce()
      expect(removed).not.toHaveBeenCalled()
    },
  )
  it.each(['clear', 'dispose', 'session'] as const)(
    'ignores late DELETE completion after %s, even if transport ignores abort',
    async (operation) => {
      const { controller, state, send, removed, changeSession } = setup()
      await controller.open(1, 'Order')
      const held = deferred<{ status: number; body: unknown }>()
      send.mockReturnValueOnce(held.promise)
      const deleting = controller.submit()
      if (operation === 'session') changeSession()
      else controller[operation]()
      held.resolve({ status: 200, body: { deleted: true } })
      await deleting
      expect(removed).not.toHaveBeenCalled()
      expect(state().id).toBeNull()
      expect(send.mock.calls[1]![2].aborted).toBe(true)
    },
  )
  it('revalidates rather than submitting a confirmation from an older session context', async () => {
    const { controller, send, changeSession } = setup()
    await controller.open(1, 'Order')
    changeSession()
    await controller.submit()
    expect(send.mock.calls.map((call) => call[1])).toEqual(['GET', 'GET'])
  })
  it('aborts stale detail work and refreshes the warning count on revalidation', async () => {
    const { controller, state, send, removed } = setup()
    const held = deferred<{ status: number; body: unknown }>()
    send.mockReturnValueOnce(held.promise)
    const reading = controller.open(1, 'Order')
    controller.pause()
    send.mockResolvedValueOnce({
      status: 200,
      body: {
        order: {
          ...order,
          productCount: 1,
          products: [
            {
              id: 7,
              title: 'Owned product',
              isNew: 1,
              type: 'Monitors',
              order: 1,
              orderTitle: order.title,
              serialNumber: '1',
              guarantee: { start: '2026-01-01', end: '2030-01-01' },
              price: [
                { value: '0.10', symbol: 'USD' },
                { value: '1.01', symbol: 'UAH' },
              ],
            },
          ],
        },
      },
    })
    controller.revalidate(true)
    held.resolve({ status: 404, body: {} })
    await reading
    expect(removed).not.toHaveBeenCalled()
    expect(state().status).toBe('ready')
    expect(state().order?.productCount).toBe(1)
    expect(send.mock.calls[0]![2].aborted).toBe(true)
    controller.revalidate(false)
    expect(removed).toHaveBeenCalledExactlyOnceWith(1, 'missing')
  })
})
