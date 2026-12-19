import { describe, expect, it, vi } from 'vitest'
import {
  createDemoResetController,
  createDemoResetState,
} from '../app/inventory/demo-reset'
import { createInventoryController } from '../app/inventory/controller'
import { createInventoryState } from '../app/inventory/state'
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { resolve, promise }
}
function setup() {
  let state = createDemoResetState()
  let epoch = 0
  let auth = true
  let available = true
  const send = vi
    .fn<Parameters<typeof createDemoResetController>[0]['send']>()
    .mockResolvedValue({ status: 200, body: { restored: true } })
  const read = vi.fn().mockResolvedValue(true)
  const invalidate = vi.fn()
  const unauthenticated = vi.fn(() => {
    auth = false
  })
  const controller = createDemoResetController({
    authenticated: () => auth,
    available: () => available,
    context: () => epoch,
    replace: (value) => {
      state = value
    },
    send,
    read,
    invalidate,
    unauthenticated,
  })
  return {
    controller,
    state: () => state,
    send,
    read,
    invalidate,
    unauthenticated,
    changeSession: () => epoch++,
    setAvailable: (value: boolean) => {
      available = value
    },
  }
}
describe('confirmed shared demo reset', () => {
  it('requires an explicit open confirmation and cancellation makes no POST', async () => {
    const { controller, state, send } = setup()
    await controller.submit()
    controller.open()
    expect(state()).toMatchObject({ open: true, status: 'ready' })
    controller.cancel()
    await controller.submit()
    expect(send).not.toHaveBeenCalled()
  })
  it('submits once, blocks pending dismissal/reopen and refreshes only after confirmed success', async () => {
    const { controller, state, send, read, invalidate } = setup()
    const held = deferred<{ status: number; body: unknown }>()
    send.mockReturnValueOnce(held.promise)
    controller.open()
    const operation = controller.submit()
    controller.cancel()
    controller.open()
    await controller.submit()
    await controller.refresh()
    expect(state()).toMatchObject({ open: true, status: 'submitting' })
    expect(send).toHaveBeenCalledTimes(1)
    expect(read).not.toHaveBeenCalled()
    held.resolve({ status: 200, body: { restored: true } })
    await operation
    expect(state()).toMatchObject({
      open: false,
      outcome: 'restored',
      refresh: 'ready',
    })
    expect(invalidate).toHaveBeenCalledOnce()
    expect(read).toHaveBeenCalledOnce()
  })
  it.each([400, 403, 413, 415, 429])(
    'handles HTTP %s rejection without optimistic data or automatic retry',
    async (status) => {
      const { controller, state, send, read, invalidate } = setup()
      send.mockResolvedValueOnce({
        status,
        body: { secret: 'private server details' },
      })
      controller.open()
      await controller.submit()
      expect(state()).toMatchObject({ status: 'rejected', outcome: null })
      await controller.submit()
      expect(send).toHaveBeenCalledOnce()
      expect(read).not.toHaveBeenCalled()
      expect(invalidate).not.toHaveBeenCalled()
      expect(JSON.stringify(state())).not.toContain('private server details')
      controller.cancel()
      controller.open()
      await controller.submit()
      expect(send).toHaveBeenCalledTimes(2)
    },
  )
  it('invalidates on 401 and never reports restoration', async () => {
    const { controller, state, send, unauthenticated, read } = setup()
    send.mockResolvedValueOnce({ status: 401, body: {} })
    controller.open()
    await controller.submit()
    expect(unauthenticated).toHaveBeenCalledOnce()
    expect(state()).toEqual(createDemoResetState())
    expect(read).not.toHaveBeenCalled()
  })
  it.each(['transport', 'malformed', 'gateway', 'service'] as const)(
    'keeps %s outcomes uncertain even when a later GET matches the baseline',
    async (kind) => {
      const { controller, state, send, read, invalidate } = setup()
      if (kind === 'transport') send.mockRejectedValueOnce(new Error('timeout'))
      else
        send.mockResolvedValueOnce({
          status: kind === 'gateway' ? 504 : kind === 'service' ? 503 : 200,
          body: {},
        })
      controller.open()
      await controller.submit()
      expect(state()).toMatchObject({ status: 'uncertain', outcome: 'unknown' })
      expect(invalidate).not.toHaveBeenCalled()
      controller.cancel()
      controller.open()
      await controller.submit()
      expect(send).toHaveBeenCalledOnce()
      read.mockResolvedValueOnce(false)
      await controller.refresh()
      expect(state()).toMatchObject({
        status: 'uncertain',
        outcome: 'unknown',
        refresh: 'error',
      })
      await controller.refresh()
      expect(state()).toMatchObject({
        status: 'checked',
        outcome: 'unknown',
        refresh: 'ready',
      })
      await controller.submit() // A read cannot silently arm a new POST.
      expect(send).toHaveBeenCalledOnce()
      controller.cancel()
      controller.open() // A new explicit confirmation is now allowed, with uncertainty warning retained.
      expect(state()).toMatchObject({ status: 'ready', outcome: 'unknown' })
      await controller.submit()
      expect(send).toHaveBeenCalledTimes(2)
    },
  )
  it('distinguishes confirmed reset from failed follow-up reads and retries only GET', async () => {
    const { controller, state, send, read, invalidate } = setup()
    read.mockResolvedValueOnce(false)
    controller.open()
    await controller.submit()
    expect(state()).toMatchObject({ outcome: 'restored', refresh: 'error' })
    await controller.refresh()
    expect(state()).toMatchObject({ outcome: 'restored', refresh: 'ready' })
    expect(send).toHaveBeenCalledOnce()
    expect(invalidate).toHaveBeenCalledTimes(2)
  })
  it.each(['clear', 'dispose', 'session'] as const)(
    'ignores POST completion after %s even if transport ignores abort',
    async (operation) => {
      const { controller, state, send, read, changeSession } = setup()
      const held = deferred<{ status: number; body: unknown }>()
      send.mockReturnValueOnce(held.promise)
      controller.open()
      const posting = controller.submit()
      if (operation === 'session') changeSession()
      else controller[operation]()
      held.resolve({ status: 200, body: { restored: true } })
      await posting
      expect(state()).toEqual(createDemoResetState())
      expect(read).not.toHaveBeenCalled()
      expect(send.mock.calls[0]![0].aborted).toBe(true)
    },
  )
  it('blocks fresh open, submit and read work throughout route departure, then supports cancelled navigation', async () => {
    const { controller, state, send, read, setAvailable } = setup()
    controller.open()
    setAvailable(false)
    await controller.submit()
    expect(send).not.toHaveBeenCalled()
    controller.clear()
    controller.open()
    expect(state().open).toBe(false)
    setAvailable(true)
    controller.open()
    send.mockRejectedValueOnce(new Error('lost response'))
    await controller.submit()
    setAvailable(false)
    await controller.refresh()
    expect(read).not.toHaveBeenCalled()
    setAvailable(true)
    await controller.refresh()
    expect(read).toHaveBeenCalledOnce()
  })
  it('rejects old-session confirmation and ignores late read results', async () => {
    const { controller, state, send, read, changeSession } = setup()
    controller.open()
    changeSession()
    await controller.submit()
    expect(send).not.toHaveBeenCalled()
    controller.open()
    const held = deferred<boolean>()
    read.mockReturnValueOnce(held.promise)
    const operation = controller.submit()
    await Promise.resolve()
    expect(state().refresh).toBe('pending')
    changeSession()
    held.resolve(true)
    await operation
    expect(state()).toEqual(createDemoResetState())
  })
  it('drops pre-reset GET and lastReady and never resurrects old data on read failure', async () => {
    let inventory = createInventoryState()
    const held = deferred<{ status: number; body: unknown }>()
    const get = vi
      .fn()
      .mockResolvedValue({ status: 200, body: { products: [] } })
    const lists = createInventoryController({
      state: () => inventory,
      authenticated: () => true,
      replace: (value) => {
        inventory = value
      },
      unauthenticated: vi.fn(),
      send: get,
    })
    await lists.load('products')
    get.mockReturnValueOnce(held.promise)
    const stale = lists.load('products', { preserve: true })
    let reset = createDemoResetState()
    const controller = createDemoResetController({
      authenticated: () => true,
      context: () => 0,
      replace: (value) => {
        reset = value
      },
      unauthenticated: vi.fn(),
      invalidate: lists.clear,
      read: () => lists.load('products'),
      send: async () => ({ status: 200, body: { restored: true } }),
    })
    get.mockResolvedValueOnce({ status: 503, body: {} })
    controller.open()
    await controller.submit()
    held.resolve({ status: 200, body: { products: [] } })
    await stale
    expect(reset).toMatchObject({ outcome: 'restored', refresh: 'error' })
    expect(inventory.status).toBe('error')
    get.mockRejectedValueOnce(new Error('read unavailable'))
    await lists.load('products', { preserve: true })
    expect(inventory.status).toBe('error') // lastReady really was discarded.
    await controller.refresh()
    expect(inventory.status).toBe('ready')
    controller.dispose()
    lists.dispose()
  })
})
