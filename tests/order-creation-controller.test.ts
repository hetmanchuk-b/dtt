import { describe, expect, it, vi } from 'vitest'
import {
  createOrderCreationController,
  createOrderCreationState,
  localCalendarDay,
  validCreationDay,
} from '../app/inventory/order-creation'
const input = { title: '  Новый приход  ', description: '', date: '2024-02-29' }
const order = {
  id: 42,
  title: input.title.trim(),
  date: '2024-02-29T00:00:00.000Z',
  productCount: 0,
  totals: { USD: '0.00', UAH: '0.00' },
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
function setup() {
  let state = createOrderCreationState()
  let context = 1
  let authenticated = true
  const send = vi.fn(async () => ({ status: 201, body: { order } }))
  const created = vi.fn()
  const refresh = vi.fn(async () => true)
  const unauthenticated = vi.fn()
  const controller = createOrderCreationController({
    authenticated: () => authenticated,
    context: () => context,
    replace: (value) => {
      state = value
    },
    send,
    created,
    refresh,
    unauthenticated,
  })
  controller.open()
  return {
    controller,
    send,
    created,
    refresh,
    unauthenticated,
    state: () => state,
    changeSession: () => {
      context++
    },
    signOut: () => {
      authenticated = false
    },
  }
}
describe('order creation lifecycle', () => {
  it('uses the local current day and validates calendar dates without year 0..99 remapping', () => {
    const now = new Date(2026, 0, 2, 23, 59)
    expect(localCalendarDay(now)).toBe('2026-01-02')
    for (const value of [
      '0001-01-01',
      '0099-12-31',
      '2000-02-29',
      '9999-12-31',
    ])
      expect(validCreationDay(value)).toBe(true)
    for (const value of [
      '0000-01-01',
      '1900-02-29',
      '2025-02-29',
      '2024-04-31',
      '2024-1-01',
      '10000-01-01',
    ])
      expect(validCreationDay(value)).toBe(false)
  })
  it('trims input and publishes only an acknowledged empty order', async () => {
    const h = setup()
    await h.controller.submit(input)
    expect(h.send).toHaveBeenCalledWith(
      { ...input, title: order.title },
      expect.any(AbortSignal),
    )
    expect(h.created).toHaveBeenCalledExactlyOnceWith(order)
    expect(h.state().open).toBe(false)
  })
  it('rejects blank/oversized title, description and invalid day without POST', async () => {
    const h = setup()
    for (const invalid of [
      { ...input, title: ' ' },
      { ...input, title: 'x'.repeat(256) },
      { ...input, description: 'x'.repeat(2001) },
      { ...input, date: '2025-02-29' },
    ]) {
      await h.controller.submit(invalid)
      expect(h.state().errorCode).toBe('INVALID_ORDER_INPUT')
    }
    expect(h.send).not.toHaveBeenCalled()
  })
  it('blocks double submit and aborts stale response on clear/navigation', async () => {
    const h = setup()
    const held = deferred<{ status: number; body: { order: typeof order } }>()
    h.send.mockReturnValueOnce(held.promise)
    const pending = h.controller.submit(input)
    await h.controller.submit(input)
    expect(h.send).toHaveBeenCalledOnce()
    h.controller.clear()
    const signal = (
      h.send.mock.calls[0] as unknown as [unknown, AbortSignal]
    )[1]
    expect(signal.aborted).toBe(true)
    held.resolve({ status: 201, body: { order } })
    await pending
    expect(h.created).not.toHaveBeenCalled()
    expect(h.state().open).toBe(false)
  })
  it.each(['context', 'logout', 'dispose'])(
    'rejects delayed completion after %s',
    async (mode) => {
      const h = setup()
      const held = deferred<{ status: number; body: { order: typeof order } }>()
      h.send.mockReturnValueOnce(held.promise)
      const pending = h.controller.submit(input)
      if (mode === 'context') h.changeSession()
      else if (mode === 'logout') h.signOut()
      else h.controller.dispose()
      held.resolve({ status: 201, body: { order } })
      await pending
      expect(h.created).not.toHaveBeenCalled()
    },
  )
  it.each([500, 503, 200, 201])(
    'keeps status %i / malformed success uncertain; Check reads only and never unlocks POST',
    async (status) => {
      const h = setup()
      h.send.mockResolvedValueOnce({ status, body: {} } as never)
      await h.controller.submit(input)
      expect(h.state().status).toBe('uncertain')
      await h.controller.submit(input)
      await h.controller.check()
      expect(h.refresh).toHaveBeenCalledOnce()
      expect(h.state().errorCode).toBe('ORDER_CREATE_CHECKED_UNKNOWN')
      await h.controller.submit(input)
      expect(h.send).toHaveBeenCalledOnce()
      h.refresh.mockResolvedValueOnce(false)
      await h.controller.check()
      expect(h.state().errorCode).toBe('ORDER_CREATE_CHECK_FAILED')
      h.controller.clear()
      h.controller.open()
      await h.controller.submit(input)
      expect(h.created).toHaveBeenCalledOnce()
    },
  )
  it('treats lost responses as uncertain and ignores a stale read check after reopening', async () => {
    const h = setup()
    h.send.mockRejectedValueOnce(new Error('private transport diagnostics'))
    await h.controller.submit(input)
    expect(h.state().errorCode).toBe('ORDER_CREATE_UNCERTAIN')
    const held = deferred<boolean>()
    h.refresh.mockReturnValueOnce(held.promise)
    const checking = h.controller.check()
    h.controller.clear()
    h.controller.open()
    held.resolve(true)
    await checking
    expect(h.state().status).toBe('ready')
    expect(h.state().errorCode).toBeNull()
  })
  it('handles ordinary rejection safely and 401 through session invalidation', async () => {
    const h = setup()
    h.send.mockResolvedValueOnce({ status: 403, body: {} } as never)
    await h.controller.submit(input)
    expect(h.state().errorCode).toBe('ORIGIN_FORBIDDEN')
    h.send.mockResolvedValueOnce({ status: 401, body: {} } as never)
    await h.controller.submit(input)
    expect(h.unauthenticated).toHaveBeenCalledOnce()
    expect(h.state().open).toBe(false)
    expect(h.created).not.toHaveBeenCalled()
  })
})
