import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { withSessionDeadline } from '../app/session/deadline'

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('session transport deadline', () => {
  it('bounds a stalled transport even if it ignores the abort signal', async () => {
    const lifetime = new AbortController()
    let signal: AbortSignal | undefined
    const promise = withSessionDeadline(
      lifetime.signal,
      async (requestSignal) => {
        signal = requestSignal
        return new Promise<never>(() => {})
      },
    )
    const rejected = expect(promise).rejects.toThrow(
      'Session request cancelled',
    )
    await vi.advanceTimersByTimeAsync(8000)
    await rejected
    expect(signal?.aborted).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('propagates lifetime cancellation and removes its listener', async () => {
    const lifetime = new AbortController()
    const remove = vi.spyOn(lifetime.signal, 'removeEventListener')
    const promise = withSessionDeadline(
      lifetime.signal,
      async () => new Promise<never>(() => {}),
    )
    const rejected = expect(promise).rejects.toThrow()
    lifetime.abort()
    await rejected
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function))
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cleans up the timer and listener after success', async () => {
    const lifetime = new AbortController()
    const remove = vi.spyOn(lifetime.signal, 'removeEventListener')
    expect(await withSessionDeadline(lifetime.signal, async () => 'done')).toBe(
      'done',
    )
    expect(remove).toHaveBeenCalledWith('abort', expect.any(Function))
    expect(vi.getTimerCount()).toBe(0)
  })
})
