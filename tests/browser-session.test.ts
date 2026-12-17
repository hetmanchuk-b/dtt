// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createBrowserSession } from '../app/session/browser'

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal(
    'BroadcastChannel',
    vi.fn(function unavailable() {
      throw new Error('unavailable')
    }),
  )
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  localStorage.clear()
})

describe('browser coordination fallbacks', () => {
  it('fails closed for login without Web Locks, but permits logout', async () => {
    const driver = createBrowserSession(window, {} as Navigator)
    const operation = vi.fn(async () => true)
    await expect(driver.lock(operation, true)).rejects.toMatchObject({
      code: 'COORDINATION_UNAVAILABLE',
    })
    expect(operation).not.toHaveBeenCalled()
    expect(await driver.lock(operation, false)).toBe(true)
    const stop = driver.listen(vi.fn(), vi.fn())
    stop()
  })

  it('allows logout but not login when the available lock API rejects with SecurityError', async () => {
    const denied = {
      locks: {
        request: vi.fn(async () => {
          throw new DOMException('denied', 'SecurityError')
        }),
      },
    } as unknown as Navigator
    const driver = createBrowserSession(window, denied)
    const operation = vi.fn(async () => true)
    await expect(driver.lock(operation, true)).rejects.toMatchObject({
      code: 'COORDINATION_UNAVAILABLE',
    })
    expect(operation).not.toHaveBeenCalled()
    expect(await driver.lock(operation, false)).toBe(true)
    expect(operation).toHaveBeenCalledTimes(1)
    driver.listen(vi.fn(), vi.fn())()
  })

  it('never bypasses an occupied lock just because waiting timed out', async () => {
    const occupied = {
      locks: {
        request: (_name: string, options: { signal: AbortSignal }) =>
          new Promise((_, reject) => {
            options.signal.addEventListener(
              'abort',
              () => reject(new DOMException('cancelled', 'AbortError')),
              { once: true },
            )
          }),
      },
    } as unknown as Navigator
    const driver = createBrowserSession(window, occupied)
    const operation = vi.fn(async () => true)
    const rejected = expect(
      driver.lock(operation, false),
    ).rejects.toMatchObject({ code: 'COORDINATION_UNAVAILABLE' })
    await vi.advanceTimersByTimeAsync(10000)
    await rejected
    expect(operation).not.toHaveBeenCalled()
    driver.listen(vi.fn(), vi.fn())()
  })

  it('uses non-sensitive storage signals, deduplicates and cleans up listeners', () => {
    const driver = createBrowserSession(window, {} as Navigator)
    const receive = vi.fn()
    const wake = vi.fn()
    const stop = driver.listen(receive, wake)
    const event = () =>
      new StorageEvent('storage', {
        key: 'inventory:session:event',
        newValue: JSON.stringify({ kind: 'logout', nonce: 'test-notice' }),
      })
    window.dispatchEvent(event())
    window.dispatchEvent(event())
    expect(receive).toHaveBeenCalledExactlyOnceWith('logout')
    driver.publish('changed')
    expect(localStorage.getItem('inventory:session:event')).toBeNull()
    window.dispatchEvent(new Event('focus'))
    expect(wake).toHaveBeenCalledTimes(1)
    stop()
    window.dispatchEvent(new Event('focus'))
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'inventory:session:event',
        newValue: JSON.stringify({ kind: 'logout', nonce: 'another-notice' }),
      }),
    )
    expect(wake).toHaveBeenCalledTimes(1)
    expect(receive).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('revalidates by polling if both notification transports are blocked', async () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked')
    })
    const driver = createBrowserSession(window, {} as Navigator)
    const wake = vi.fn()
    const stop = driver.listen(vi.fn(), wake)
    await vi.advanceTimersByTimeAsync(5000)
    expect(wake).toHaveBeenCalledTimes(1)
    stop()
    await vi.advanceTimersByTimeAsync(5000)
    expect(wake).toHaveBeenCalledTimes(1)
  })
})
