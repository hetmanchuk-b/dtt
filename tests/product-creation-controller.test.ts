import { describe, expect, it, vi } from 'vitest'
import {
  createProductCreationController,
  createProductCreationState,
  type ProductCreationInput,
} from '../app/inventory/product-creation'

const input: ProductCreationInput = {
  title: 'New',
  type: 'Monitors',
  serialNumber: '000-AB-900719925474099312345',
  isNew: 1,
  guarantee: { start: '2024-01-01', end: '2024-01-01' },
  price: { USD: '90071992547409.93', UAH: '0.1' },
}
const product = {
  id: 9,
  title: 'New',
  type: 'Monitors',
  order: 4,
  orderTitle: 'Order',
  serialNumber: '000-AB-900719925474099312345',
  isNew: 1,
  guarantee: input.guarantee,
  price: [
    { symbol: 'USD', value: '90071992547409.93' },
    { symbol: 'UAH', value: '0.10' },
  ],
}
const order = {
  id: 4,
  title: 'Order',
  date: '2024-01-01T00:00:00.000Z',
  productCount: 1,
  totals: { USD: '90071992547409.93', UAH: '0.10' },
  products: [product],
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
function setup() {
  let state = createProductCreationState()
  let context = 0
  const send = vi.fn(async () => ({ status: 201, body: { product, order } }))
  const created = vi.fn()
  const missing = vi.fn()
  const refresh = vi.fn(async () => true)
  const unauthenticated = vi.fn()
  const controller = createProductCreationController({
    authenticated: () => true,
    context: () => context,
    replace: (value) => {
      state = value
    },
    send,
    created,
    missing,
    refresh,
    unauthenticated,
  })
  controller.open(4, 'Order')
  return {
    controller,
    send,
    created,
    missing,
    refresh,
    unauthenticated,
    state: () => state,
    context: () => {
      context++
    },
  }
}
describe('product creation controller', () => {
  it.each(['clear', 'dispose'])(
    'blocks double submission and aborts stale POST after %s',
    async (mode) => {
      const h = setup()
      const held = deferred<{ status: number; body: unknown }>()
      h.send.mockReturnValueOnce(held.promise)
      const pending = h.controller.submit(input)
      await h.controller.submit(input)
      expect(h.send).toHaveBeenCalledOnce()
      h.controller[mode as 'clear' | 'dispose']()
      expect(
        (h.send.mock.calls[0] as unknown as [number, unknown, AbortSignal])[2]
          .aborted,
      ).toBe(true)
      held.resolve({ status: 201, body: { product, order } })
      await pending
      expect(h.created).not.toHaveBeenCalled()
      expect(h.state().id).toBeNull()
    },
  )
  it('rejects a bare product ID even when its accompanying order is valid', async () => {
    const h = setup()
    h.send.mockResolvedValueOnce({
      status: 201,
      body: { product: { id: product.id }, order },
    } as never)
    await h.controller.submit(input)
    expect(h.state().status).toBe('uncertain')
    expect(h.created).not.toHaveBeenCalled()
  })
  it('validates before POST and sends trimmed title with exact decimal strings', async () => {
    const h = setup()
    await h.controller.submit({
      ...input,
      title: '  New  ',
      serialNumber: `  ${input.serialNumber}  `,
    })
    expect(h.send).toHaveBeenCalledWith(4, input, expect.any(AbortSignal))
    expect(h.created).toHaveBeenCalledExactlyOnceWith(order)
    const invalid = setup()
    await invalid.controller.submit({
      ...input,
      price: { USD: '1.234', UAH: '0' },
    })
    expect(invalid.send).not.toHaveBeenCalled()
    expect(invalid.state().errorCode).toBe('INVALID_PRODUCT_INPUT')
  })
  it.each([400, 403, 413, 415, 401, 404])(
    'handles safe status %i without accepting creation',
    async (status) => {
      const h = setup()
      h.send.mockResolvedValueOnce({ status, body: {} } as never)
      await h.controller.submit(input)
      if (status === 401) expect(h.unauthenticated).toHaveBeenCalledOnce()
      else if (status === 404) expect(h.missing).toHaveBeenCalledWith(4)
      else expect(h.state().status).toBe('rejected')
      expect(h.created).not.toHaveBeenCalled()
    },
  )
  it.each(['wrong product', 'wrong totals', 'missing product'])(
    'treats %s response as uncertain and check is GET-only/locked',
    async (mode) => {
      const h = setup()
      const body =
        mode === 'missing product'
          ? { order }
          : {
              product,
              order:
                mode === 'wrong product'
                  ? { ...order, products: [{ ...product, title: 'Other' }] }
                  : { ...order, totals: { USD: '0.00', UAH: '0.10' } },
            }
      h.send.mockResolvedValueOnce({ status: 201, body } as never)
      await h.controller.submit(input)
      expect(h.state().status).toBe('uncertain')
      await h.controller.submit(input)
      await h.controller.check()
      expect(h.refresh).toHaveBeenCalledOnce()
      expect(h.send).toHaveBeenCalledOnce()
      expect(h.state().status).toBe('uncertain')
    },
  )
  it('keeps lost/5xx results uncertain until close and reopen; ignores late context completion', async () => {
    const h = setup()
    h.send.mockRejectedValueOnce(new Error('lost'))
    await h.controller.submit(input)
    expect(h.state().status).toBe('uncertain')
    h.controller.clear()
    h.controller.open(4, 'Order')
    const held = deferred<{ status: number; body: unknown }>()
    h.send.mockReturnValueOnce(held.promise)
    const pending = h.controller.submit(input)
    h.context()
    held.resolve({ status: 201, body: { product, order } })
    await pending
    expect(h.created).not.toHaveBeenCalled()
  })
})
