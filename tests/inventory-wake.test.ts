import { describe, expect, it, vi } from 'vitest'
import { createInventoryWake } from '../app/inventory/wake'
function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { resolve, promise }
}
describe('coalesced inventory wake lifecycle', () => {
  it('coalesces focus/pageshow/visibility throughout session and inventory requests', async () => {
    const session = deferred()
    const inventory = deferred()
    const refreshSession = vi.fn(() => session.promise)
    const load = vi.fn(() => inventory.promise)
    const wake = createInventoryWake({
      visible: () => true,
      refreshSession,
      load,
      invalidate: vi.fn(),
      resource: () => 'orders',
    })
    const first = wake.run()
    expect(wake.run()).toBe(first)
    session.resolve()
    await Promise.resolve()
    expect(wake.run()).toBe(first)
    expect(refreshSession).toHaveBeenCalledOnce()
    expect(load).toHaveBeenCalledExactlyOnceWith('orders')
    inventory.resolve()
    await first
    await wake.run()
    expect(load).toHaveBeenCalledTimes(2)
  })
  it('resolves the destination after session validation and does not load for hidden/login pages', async () => {
    const session = deferred()
    let resource: 'orders' | 'products' | null = 'orders'
    let visible = false
    const load = vi.fn(async () => {})
    const wake = createInventoryWake({
      visible: () => visible,
      refreshSession: () => session.promise,
      load,
      invalidate: vi.fn(),
      resource: () => resource,
    })
    await wake.run()
    expect(load).not.toHaveBeenCalled()
    visible = true
    const waking = wake.run()
    resource = 'products'
    session.resolve()
    await waking
    expect(load).toHaveBeenCalledExactlyOnceWith('products')
    resource = null
    await wake.run()
    expect(load).toHaveBeenCalledOnce()
  })
  it('invalidates an older wake when a new hidden-visible cycle occurs and allows a fresh read', async () => {
    const held = deferred()
    let visible = true
    const invalidate = vi.fn()
    const load = vi
      .fn()
      .mockReturnValueOnce(held.promise)
      .mockResolvedValue(undefined)
    const wake = createInventoryWake({
      visible: () => visible,
      refreshSession: async () => {},
      load,
      invalidate,
      resource: () => 'orders',
    })
    const old = wake.run()
    await Promise.resolve()
    visible = false
    await wake.run()
    visible = true
    const fresh = wake.run()
    expect(fresh).not.toBe(old)
    await fresh
    expect(invalidate).toHaveBeenCalledOnce()
    expect(load).toHaveBeenCalledTimes(2)
    held.resolve()
    await old
  })
  it('prevents late work after disposal and after hiding during session validation', async () => {
    for (const dispose of [true, false]) {
      const session = deferred()
      let visible = true
      const load = vi.fn(async () => {})
      const wake = createInventoryWake({
        visible: () => visible,
        refreshSession: () => session.promise,
        load,
        invalidate: vi.fn(),
        resource: () => 'orders',
      })
      const running = wake.run()
      if (dispose) wake.dispose()
      else visible = false
      session.resolve()
      await running
      expect(load).not.toHaveBeenCalled()
    }
  })
})
