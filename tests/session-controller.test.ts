import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAppStore } from '../app/store'
import {
  createSessionController,
  type SessionDriver,
  type SessionSignal,
  type SessionTransport,
} from '../app/session/controller'
import { parseSessionInfo } from '../app/session/state'

const info = {
  user: { id: 'demo', username: 'demo' },
  expiresAt: '2030-01-01T08:00:00.000Z',
}
const ok = (body: unknown = info) => ({ status: 200, body })
const anonymous = { status: 401, body: { data: { code: 'UNAUTHENTICATED' } } }
const unavailable = {
  status: 503,
  body: { data: { code: 'SERVICE_UNAVAILABLE' } },
}

function harness(send: SessionTransport = vi.fn(async () => anonymous)) {
  send = vi.fn(send)
  const store = createAppStore()
  const controller = createSessionController({
    state: () => store.state.session,
    patch: (patch) => store.commit('patchSession', patch),
    clearProtected: (notice) => store.commit('clearProtectedState', notice),
    send,
  })
  let receive: (kind: SessionSignal) => void = () => {}
  const stop = vi.fn()
  const driver: SessionDriver = {
    lock: vi.fn(async (operation) => operation()),
    publish: vi.fn(),
    listen: vi.fn((callback) => {
      receive = callback
      return stop
    }),
  }
  return {
    store,
    controller,
    driver,
    send,
    stop,
    receive: (kind: SessionSignal) => receive(kind),
  }
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2030-01-01T00:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('session state and async boundaries', () => {
  it('isolates sessions and sanitizes public metadata instead of serializing API objects', async () => {
    const first = harness(async () =>
      ok({ ...info, token: 'never serialize', sid: 'never serialize' }),
    )
    const second = harness()
    await first.controller.refresh()
    expect(first.store.state.session.status).toBe('authenticated')
    expect(second.store.state.session.status).toBe('unknown')
    expect(JSON.stringify(first.store.state)).not.toMatch(
      /never serialize|token|sid/,
    )
    expect(parseSessionInfo({ user: {}, expiresAt: 'invalid' })).toBeNull()
  })

  it('exposes a local mutation epoch that changes on cross-tab context signals, not ordinary refresh', async () => {
    const h = harness(async () => ok())
    h.controller.start(h.driver)
    await h.controller.refresh()
    const before = h.controller.contextVersion()
    await h.controller.refresh()
    expect(h.controller.contextVersion()).toBe(before)
    h.receive('changed')
    expect(h.controller.contextVersion()).toBeGreaterThan(before)
    const changed = h.controller.contextVersion()
    h.receive('logout')
    expect(h.controller.contextVersion()).toBeGreaterThan(changed)
    h.controller.dispose()
  })

  it('preserves a validated session on service failure, but clears it on 401', async () => {
    const send = vi
      .fn<SessionTransport>()
      .mockResolvedValueOnce(unavailable)
      .mockResolvedValueOnce(ok())
      .mockResolvedValueOnce(unavailable)
      .mockResolvedValueOnce(anonymous)
    const h = harness(send)
    await h.controller.refresh()
    expect(h.store.state.session).toMatchObject({
      status: 'unknown',
      errorCode: 'SERVICE_UNAVAILABLE',
    })
    await h.controller.refresh()
    await h.controller.refresh()
    expect(h.store.state.session).toMatchObject({
      status: 'authenticated',
      user: info.user,
      errorCode: 'SERVICE_UNAVAILABLE',
    })
    await h.controller.refresh()
    expect(h.store.state.session).toMatchObject({
      status: 'anonymous',
      user: null,
      expiresAt: null,
    })
  })

  it('deduplicates refresh and never lets a late response undo logout', async () => {
    let resolve!: (value: ReturnType<typeof ok>) => void
    const pending = new Promise<ReturnType<typeof ok>>((done) => {
      resolve = done
    })
    const send = vi.fn<SessionTransport>(async (path) =>
      path.endsWith('/session') ? pending : ok({ loggedOut: true }),
    )
    const h = harness(send)
    h.controller.start(h.driver)
    const refresh = h.controller.refresh()
    expect(send).toHaveBeenCalledTimes(1)
    await h.controller.logout()
    resolve(ok())
    await refresh
    expect(h.store.state.session.status).toBe('anonymous')
    h.controller.dispose()
  })

  it('does not publish successful logout or lose valid state when logout fails', async () => {
    const send = vi
      .fn<SessionTransport>()
      .mockResolvedValueOnce(ok())
      .mockResolvedValueOnce(unavailable)
    const h = harness(send)
    await h.controller.refresh()
    expect(await h.controller.logout()).toBe(false)
    expect(h.store.state.session.status).toBe('authenticated')
    expect(h.store.state.session.errorCode).toBe('SERVICE_UNAVAILABLE')
  })
})

describe('coordinated explicit login', () => {
  it('checks for an existing shared cookie under the lock and prevents duplicate POSTs', async () => {
    const send = vi
      .fn<SessionTransport>()
      .mockResolvedValueOnce(anonymous)
      .mockResolvedValue(ok())
    const h = harness(send)
    h.controller.start(h.driver)
    await h.controller.refresh()
    const first = h.controller.login({
      username: 'demo',
      password: 'not retained',
    })
    const duplicate = h.controller.login({
      username: 'demo',
      password: 'not retained',
    })
    expect(first).toBe(duplicate)
    expect(await first).toBe(true)
    expect(
      send.mock.calls.every(([, options]) => options.method === 'GET'),
    ).toBe(true)
    expect(h.driver.lock).toHaveBeenCalledTimes(1)
    expect(h.store.state.session.pending).toBeNull()
    h.controller.dispose()
  })

  it('handles a session conflict without a blind login loop', async () => {
    const send = vi.fn<SessionTransport>(async (path) => {
      if (path.endsWith('/session')) return anonymous
      if (path.endsWith('/login'))
        return {
          status: 409,
          body: { data: { code: 'LOGIN_SESSION_CHANGED' } },
        }
      return ok({ loggedOut: true })
    })
    const h = harness(send)
    h.controller.start(h.driver)
    await h.controller.refresh()
    expect(
      await h.controller.login({ username: 'demo', password: 'not retained' }),
    ).toBe(false)
    expect(
      send.mock.calls.filter(([path]) => path.endsWith('/login')),
    ).toHaveLength(1)
    expect(
      send.mock.calls.filter(([path]) => path.endsWith('/logout')),
    ).toHaveLength(1)
    expect(h.store.state.session.errorCode).toBe('LOGIN_SESSION_CHANGED')
    expect(JSON.stringify(h.store.state)).not.toContain('not retained')
    h.controller.dispose()
  })

  it('does not attempt an uncoordinated login when no driver is available', async () => {
    const h = harness()
    expect(
      await h.controller.login({ username: 'demo', password: 'password' }),
    ).toBe(false)
    expect(h.store.state.session.errorCode).toBe('COORDINATION_UNAVAILABLE')
    expect(h.send).not.toHaveBeenCalled()
  })
})

describe('expiry, signals and cleanup', () => {
  it('expires locally, invalidates protected data, signals peers and never renews', async () => {
    vi.useFakeTimers({ now: new Date('2030-01-01T00:00:00Z') })
    const send = vi
      .fn<SessionTransport>()
      .mockResolvedValueOnce(ok({ ...info, expiresAt: '2030-01-01T00:00:01Z' }))
      .mockResolvedValue(anonymous)
    const h = harness(send)
    const cleared = vi.fn()
    h.controller.onInvalidated(cleared)
    h.controller.start(h.driver)
    await h.controller.refresh()
    await vi.advanceTimersByTimeAsync(1000)
    expect(h.store.state.session).toMatchObject({
      status: 'anonymous',
      notice: 'SESSION_EXPIRED',
    })
    expect(cleared).toHaveBeenCalled()
    expect(h.driver.publish).toHaveBeenCalledWith('expired')
    expect(
      send.mock.calls.every(([, options]) => options.method === 'GET'),
    ).toBe(true)
    h.controller.dispose()
  })

  it('revalidates delayed signals instead of revoking a newer shared cookie', async () => {
    const h = harness(async () => ok())
    h.controller.start(h.driver)
    await h.controller.refresh()
    h.receive('logout')
    expect(h.store.state.session.status).toBe('anonymous')
    await h.controller.refresh()
    expect(h.store.state.session.status).toBe('authenticated')
    expect(h.send).not.toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.anything(),
    )
    h.controller.dispose()
  })

  it('unsubscribes lifecycle hooks and removes listeners/timers on dispose', async () => {
    vi.useFakeTimers({ now: new Date('2030-01-01T00:00:00Z') })
    const h = harness(async () => ok())
    const listener = vi.fn()
    const unsubscribe = h.controller.onInvalidated(listener)
    h.controller.start(h.driver)
    await h.controller.refresh()
    unsubscribe()
    h.controller.dispose()
    h.controller.dispose()
    h.receive('logout') // Already queued callbacks must not mutate disposed state.
    expect(h.store.state.session.status).toBe('authenticated')
    await vi.advanceTimersByTimeAsync(9 * 60 * 60 * 1000)
    expect(h.stop).toHaveBeenCalledTimes(1)
    expect(listener).not.toHaveBeenCalled()
    expect(h.driver.publish).not.toHaveBeenCalled()
  })
})
