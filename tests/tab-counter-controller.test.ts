import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createTabCounterController,
  type CounterSocket,
} from '../app/tab-counter/controller'
import {
  createTabCounterState,
  parseTabCount,
  type TabCounterState,
} from '../app/tab-counter/state'

type Listener = (...args: unknown[]) => void
class FakeSocket {
  connected = false
  active = true
  listeners = new Map<string, Set<Listener>>()
  on = vi.fn((event: string, listener: Listener) => {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set())
    this.listeners.get(event)!.add(listener)
    return this
  })
  off = vi.fn((event: string, listener: Listener) => {
    this.listeners.get(event)?.delete(listener)
    return this
  })
  connect = vi.fn(() => this)
  disconnect = vi.fn(() => {
    this.connected = false
    this.active = false
    this.fire('disconnect', 'io client disconnect')
    return this
  })
  fire(event: string, ...args: unknown[]) {
    for (const listener of this.listeners.get(event) ?? []) listener(...args)
  }
  join() {
    this.connected = true
    this.active = true
    this.fire('connect')
  }
  lose(automatic: boolean, event = 'disconnect') {
    this.connected = false
    this.active = automatic
    this.fire(event, new Error('UNAUTHENTICATED'))
  }
}

function harness() {
  let state = createTabCounterState()
  const sockets: FakeSocket[] = []
  const revalidate = vi.fn(async () => true)
  const replace = vi.fn((value: TabCounterState) => (state = value))
  const createSocket = vi.fn(() => {
    const socket = new FakeSocket()
    sockets.push(socket)
    return socket as unknown as CounterSocket
  })
  const controller = createTabCounterController({
    replace,
    createSocket,
    revalidate,
  })
  return {
    controller,
    sockets,
    revalidate,
    replace,
    createSocket,
    state: () => state,
  }
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('tab-count public event parser', () => {
  it('accepts exact non-negative safe integers, including an authoritative zero', () => {
    for (const count of [0, 1, 300, Number.MAX_SAFE_INTEGER])
      expect(parseTabCount({ count })).toBe(count)
    for (const invalid of [
      null,
      undefined,
      0,
      [],
      {},
      { count: '3' },
      { count: -1 },
      { count: 1.5 },
      { count: NaN },
      { count: Infinity },
      { count: Number.MAX_SAFE_INTEGER + 1 },
      { count: 2, private: 'ignored' },
    ])
      expect(parseTabCount(invalid)).toBeNull()
  })
})

describe('authenticated tab counter lifecycle', () => {
  it('does not create a connection before eligibility and reuses one across repeated updates', () => {
    const h = harness()
    h.controller.sync(null)
    expect(h.createSocket).not.toHaveBeenCalled()
    expect(h.state()).toEqual({ status: 'idle', count: null })
    h.controller.sync('session-A')
    h.controller.sync('session-A')
    expect(h.createSocket).toHaveBeenCalledTimes(1)
    expect(h.sockets[0]!.connect).toHaveBeenCalledTimes(1)
    expect(h.state()).toEqual({ status: 'connecting', count: null })
    h.controller.dispose()
  })

  it('waits for a validated authoritative count, preserves zero and drops malformed payloads', () => {
    const h = harness()
    h.controller.sync('A')
    const socket = h.sockets[0]!
    socket.fire('tabs:count', { count: 5 }) // no connected namespace yet
    expect(h.state().count).toBeNull()
    socket.join()
    socket.fire('tabs:count', { count: 3 })
    expect(h.state()).toEqual({ status: 'live', count: 3 })
    socket.fire('tabs:count', { count: 0 })
    expect(h.state()).toEqual({ status: 'live', count: 0 })
    socket.fire('tabs:count', { count: '4' })
    expect(h.state()).toEqual({ status: 'unavailable', count: null })
    socket.fire('tabs:count', { count: 4 })
    expect(h.state()).toEqual({ status: 'live', count: 4 })
    h.controller.dispose()
  })

  it('clears stale totals on transport loss and lets Socket.IO reconnect without extra handlers', async () => {
    const h = harness()
    h.controller.sync('A')
    const socket = h.sockets[0]!
    socket.join()
    socket.fire('tabs:count', { count: 3 })
    socket.lose(true)
    expect(h.state()).toEqual({ status: 'unavailable', count: null })
    socket.fire('tabs:count', { count: 99 })
    expect(h.state().count).toBeNull()
    await vi.advanceTimersByTimeAsync(60000)
    expect(h.revalidate).not.toHaveBeenCalled()
    expect(h.createSocket).toHaveBeenCalledTimes(1)
    for (let i = 0; i < 3; i++) {
      socket.join()
      expect(h.state()).toEqual({ status: 'connecting', count: null })
      socket.fire('tabs:count', { count: 2 })
      socket.lose(true)
    }
    for (const listeners of socket.listeners.values())
      expect(listeners.size).toBe(1)
    h.controller.dispose()
  })

  it.each(['connect_error', 'disconnect'])(
    'revalidates before reconnecting a terminal %s',
    async (event) => {
      const h = harness()
      h.controller.sync('A')
      const socket = h.sockets[0]!
      socket.lose(false, event)
      expect(h.state()).toEqual({ status: 'unavailable', count: null })
      await vi.advanceTimersByTimeAsync(999)
      expect(h.revalidate).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(h.revalidate).toHaveBeenCalledTimes(1)
      expect(socket.connect).toHaveBeenCalledTimes(2)
      expect(h.createSocket).toHaveBeenCalledTimes(1)
      h.controller.dispose()
      expect(vi.getTimerCount()).toBe(0)
    },
  )

  it('bounds terminal retries, coalesces failures and does not connect on failed validation', async () => {
    const h = harness()
    h.revalidate.mockResolvedValue(false)
    h.controller.sync('A')
    const socket = h.sockets[0]!
    socket.lose(false, 'connect_error')
    socket.lose(false, 'connect_error')
    expect(vi.getTimerCount()).toBe(1)
    for (const delay of [1000, 2000, 4000, 8000, 16000, 30000, 30000]) {
      const calls = h.revalidate.mock.calls.length
      await vi.advanceTimersByTimeAsync(delay - 1)
      expect(h.revalidate).toHaveBeenCalledTimes(calls)
      await vi.advanceTimersByTimeAsync(1)
      expect(h.revalidate).toHaveBeenCalledTimes(calls + 1)
    }
    expect(socket.connect).toHaveBeenCalledTimes(1)
    expect(h.state()).toEqual({ status: 'unavailable', count: null })
    h.controller.dispose()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('recovers after a rejected session check without converting a service failure to logout', async () => {
    const h = harness()
    h.revalidate.mockRejectedValueOnce(new Error('unavailable'))
    h.controller.sync('A')
    const socket = h.sockets[0]!
    socket.lose(false, 'connect_error')
    await vi.advanceTimersByTimeAsync(1000)
    expect(socket.connect).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(2000)
    expect(socket.connect).toHaveBeenCalledTimes(2)
    socket.join()
    socket.fire('tabs:count', { count: 1 })
    expect(h.state()).toEqual({ status: 'live', count: 1 })
    h.controller.dispose()
  })

  it('invalidates previous-session events and pending reconnect work on logout or session replacement', async () => {
    const h = harness()
    let resolve!: (valid: boolean) => void
    h.revalidate.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done
        }),
    )
    h.controller.sync('A')
    const old = h.sockets[0]!
    const lateCount = [...old.listeners.get('tabs:count')!][0]!
    const lateConnect = [...old.listeners.get('connect')!][0]!
    old.lose(false)
    await vi.advanceTimersByTimeAsync(1000)
    h.controller.clear()
    expect(h.state()).toEqual({ status: 'idle', count: null })
    h.controller.sync('B')
    const current = h.sockets[1]!
    current.join()
    current.fire('tabs:count', { count: 2 })
    resolve(true)
    await Promise.resolve()
    await Promise.resolve()
    lateConnect()
    lateCount({ count: 99 })
    expect(h.state()).toEqual({ status: 'live', count: 2 })
    expect(old.connect).toHaveBeenCalledTimes(1)
    expect(old.disconnect).toHaveBeenCalledTimes(1)
    for (const listeners of old.listeners.values())
      expect(listeners.size).toBe(0)
    h.controller.dispose()
  })

  it('cleans timers/listeners and cannot reconnect or publish after disposal', async () => {
    const h = harness()
    h.controller.sync('A')
    const socket = h.sockets[0]!
    socket.lose(false)
    h.controller.dispose()
    h.controller.dispose()
    h.controller.sync('B')
    await vi.advanceTimersByTimeAsync(60000)
    expect(h.state()).toEqual({ status: 'idle', count: null })
    expect(h.createSocket).toHaveBeenCalledTimes(1)
    expect(socket.disconnect).toHaveBeenCalledTimes(1)
    expect(h.revalidate).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
    for (const listeners of socket.listeners.values())
      expect(listeners.size).toBe(0)
  })
})
