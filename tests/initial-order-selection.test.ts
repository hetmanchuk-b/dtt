import { describe, expect, it, vi } from 'vitest'
import { loadInitialOrderSelection } from '../app/inventory/initial-order-selection'

const order = {
  id: 1,
  title: 'Order',
  date: '2024-02-29T00:00:00.000Z',
  productCount: 0,
  totals: { USD: '0.00', UAH: '0.00' },
  products: [],
}
function setup(send: Parameters<typeof loadInitialOrderSelection>[0]['send']) {
  const abort = new AbortController()
  let context = 1
  const callbacks = new Set<() => void>()
  const unauthenticated = vi.fn()
  const options = {
    id: 1,
    signal: abort.signal,
    authenticated: () => true,
    context: () => context,
    onInvalidated: (callback: () => void) => {
      callbacks.add(callback)
      return () => {
        callbacks.delete(callback)
      }
    },
    send,
    unauthenticated,
  }
  return {
    options,
    abort,
    callbacks,
    unauthenticated,
    changeSession: () => {
      context++
      callbacks.forEach((callback) => callback())
    },
  }
}
function held() {
  let resolve!: (value: { status: number; body: unknown }) => void
  const promise = new Promise<{ status: number; body: unknown }>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
describe('request-local initial selected-order reader', () => {
  it('retains a public snapshot after disposal and distinguishes missing orders', async () => {
    const h = setup(async () => ({ status: 200, body: { order } }))
    const result = await loadInitialOrderSelection(h.options)
    expect(result).toEqual({
      state: { id: 1, status: 'ready', order },
      missing: false,
    })
    expect(h.callbacks.size).toBe(0)
    const missing = await loadInitialOrderSelection({
      ...h.options,
      send: async () => ({ status: 404, body: {} }),
    })
    expect(missing).toEqual({
      state: { id: null, status: 'idle', order: null },
      missing: true,
    })
  })
  it.each([200, 401])(
    'discards delayed %s from session A after session B logs in, even if transport ignores abort',
    async (status) => {
      const pending = held()
      let signal: AbortSignal | undefined
      const h = setup(async (_id, current) => {
        signal = current
        return pending.promise
      })
      const reading = loadInitialOrderSelection(h.options)
      h.changeSession()
      expect(signal?.aborted).toBe(true)
      pending.resolve({ status, body: { order } })
      expect(await reading).toEqual({
        state: { id: null, status: 'idle', order: null },
        missing: false,
      })
      expect(h.unauthenticated).not.toHaveBeenCalled()
      expect(h.callbacks.size).toBe(0)
    },
  )
  it('ignores cancelled AsyncData work and removes lifecycle listeners', async () => {
    const pending = held()
    let signal: AbortSignal | undefined
    const h = setup(async (_id, current) => {
      signal = current
      return pending.promise
    })
    const reading = loadInitialOrderSelection(h.options)
    h.abort.abort()
    expect(signal?.aborted).toBe(true)
    pending.resolve({ status: 401, body: {} })
    expect((await reading).state.id).toBeNull()
    expect(h.unauthenticated).not.toHaveBeenCalled()
    expect(h.callbacks.size).toBe(0)
  })
  it('does not fetch without a valid selection or authenticated context', async () => {
    const send = vi.fn()
    const h = setup(send)
    await loadInitialOrderSelection({ ...h.options, id: null })
    await loadInitialOrderSelection({
      ...h.options,
      authenticated: () => false,
    })
    expect(send).not.toHaveBeenCalled()
  })
})
