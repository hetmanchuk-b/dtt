import { parseSessionInfo, type SessionInfo, type SessionState } from './state'

export type SessionSignal = 'changed' | 'logout' | 'expired'
export interface SessionDriver {
  lock<T>(operation: () => Promise<T>, required: boolean): Promise<T>
  publish(kind: SessionSignal): void
  listen(receive: (kind: SessionSignal) => void, wake: () => void): () => void
}
export interface SessionTransport {
  (
    path: string,
    options: { method: 'GET' | 'POST'; body?: unknown; signal: AbortSignal },
  ): Promise<{ status: number; body: unknown }>
}
export class SessionClientError extends Error {
  constructor(public code: string) {
    super(code)
  }
}

const knownErrors = new Set([
  'INVALID_CREDENTIALS',
  'LOGIN_RATE_LIMITED',
  'LOGIN_SESSION_CHANGED',
  'ORIGIN_FORBIDDEN',
  'INVALID_BODY',
  'COORDINATION_UNAVAILABLE',
])

export function createSessionController(options: {
  state: () => SessionState
  patch: (patch: Partial<SessionState>) => void
  clearProtected: (notice: SessionState['notice']) => void
  send: SessionTransport
  now?: () => number
}) {
  const now = options.now ?? Date.now
  const lifetime = new AbortController()
  const invalidated = new Set<() => void>()
  let revision = 0
  let driver: SessionDriver | undefined
  let stopListening: (() => void) | undefined
  let expiry: ReturnType<typeof setTimeout> | undefined
  let refreshTask: { revision: number; promise: Promise<void> } | undefined
  let mutation:
    { kind: 'login' | 'logout'; promise: Promise<boolean> } | undefined
  let disposed = false

  function forget(notice: SessionState['notice'] = null) {
    revision++
    clearTimeout(expiry)
    options.clearProtected(notice ?? options.state().notice)
    for (const listener of invalidated) listener()
  }
  function armExpiry() {
    clearTimeout(expiry)
    if (!driver || options.state().status !== 'authenticated') return
    const expected = options.state().expiresAt!
    const remaining = Date.parse(expected) - now()
    expiry = setTimeout(
      () => {
        if (options.state().expiresAt !== expected || disposed) return
        forget('SESSION_EXPIRED')
        driver?.publish('expired')
        // The shared cookie may already belong to a newer session from another tab.
        // Revalidate; never revoke a potentially newer cookie because of an old timer.
        void refresh()
      },
      Math.max(0, remaining),
    )
  }
  function accept(info: SessionInfo) {
    if (Date.parse(info.expiresAt) <= now()) {
      forget('SESSION_EXPIRED')
      return
    }
    options.patch({
      status: 'authenticated',
      user: info.user,
      expiresAt: info.expiresAt,
      errorCode: null,
      notice: null,
    })
    armExpiry()
  }
  function report(error: unknown) {
    if (disposed) return
    const code =
      error instanceof SessionClientError && knownErrors.has(error.code)
        ? error.code
        : 'SERVICE_UNAVAILABLE'
    // A transient outage is not logout. Retain previously validated public state.
    options.patch({ errorCode: code })
  }
  async function request(path: string, method: 'GET' | 'POST', body?: unknown) {
    const response = await options.send(path, {
      method,
      body,
      signal: lifetime.signal,
    })
    if (response.status === 200) return response.body
    const envelope = response.body as { data?: { code?: unknown } } | null
    const code =
      typeof envelope?.data?.code === 'string'
        ? envelope.data.code
        : 'SERVICE_UNAVAILABLE'
    if (response.status === 401 && code === 'UNAUTHENTICATED') return null
    throw new SessionClientError(
      knownErrors.has(code) ? code : 'SERVICE_UNAVAILABLE',
    )
  }
  async function currentSession() {
    const body = await request('/api/auth/session', 'GET')
    if (body === null) return null
    const info = parseSessionInfo(body)
    if (!info) throw new SessionClientError('SERVICE_UNAVAILABLE')
    return info
  }
  function refresh(): Promise<void> {
    if (disposed) return Promise.resolve()
    if (refreshTask?.revision === revision) return refreshTask.promise
    const version = revision
    const promise = (async () => {
      try {
        const info = await currentSession()
        if (disposed || version !== revision) return
        if (info) accept(info)
        else forget()
      } catch (error) {
        if (version === revision) report(error)
      }
    })()
    refreshTask = { revision: version, promise }
    void promise.finally(() => {
      if (refreshTask?.promise === promise) refreshTask = undefined
    })
    return promise
  }
  function runMutation(
    kind: 'login' | 'logout',
    operation: () => Promise<boolean>,
  ): Promise<boolean> {
    if (disposed) return Promise.resolve(false)
    if (mutation) {
      if (mutation.kind === kind) return mutation.promise
      return mutation.promise.then(() => runMutation(kind, operation))
    }
    options.patch({ pending: kind, errorCode: null })
    const promise = (async () => {
      try {
        return await operation()
      } catch (error) {
        report(error)
        return false
      } finally {
        if (!disposed) options.patch({ pending: null })
        mutation = undefined
      }
    })()
    mutation = { kind, promise }
    return promise
  }
  function login(credentials: { username: string; password: string }) {
    return runMutation('login', async () => {
      if (!driver) throw new SessionClientError('COORDINATION_UNAVAILABLE')
      return driver.lock(async () => {
        const version = ++revision
        // This check happens AFTER acquiring the cross-tab lock. A preceding tab
        // may have established the shared cookie while this login was queued.
        let info = await currentSession()
        if (!info) {
          try {
            info = parseSessionInfo(
              await request('/api/auth/login', 'POST', credentials),
            )
            if (!info) throw new SessionClientError('SERVICE_UNAVAILABLE')
          } catch (error) {
            if (
              !(error instanceof SessionClientError) ||
              error.code !== 'LOGIN_SESSION_CHANGED'
            )
              throw error
            info = await currentSession()
            if (!info) {
              await request('/api/auth/logout', 'POST')
              if (version === revision) forget()
              driver?.publish('logout')
              // One explicit retry by the user, not a blind parallel-login loop.
              throw error
            }
          }
        }
        if (!disposed && version === revision) accept(info)
        driver?.publish('changed')
        if (!disposed && version !== revision) await refresh()
        return options.state().status === 'authenticated'
      }, true)
    })
  }
  function logout() {
    return runMutation('logout', async () => {
      const operation = async () => {
        const version = ++revision
        await request('/api/auth/logout', 'POST')
        if (!disposed && version === revision) forget('SIGNED_OUT')
        driver?.publish('logout')
        if (!disposed && revision !== version + 1) await refresh()
        return true
      }
      // Logout remains available if Web Locks are unavailable; new login fails closed.
      return driver ? driver.lock(operation, false) : operation()
    })
  }
  return {
    refresh,
    // Public local epoch only, never a credential. Mutations can reject a result
    // captured before login/logout or a cross-tab session-change notification.
    contextVersion: () => revision,
    // A protected API's 401 is authoritative too; do not retain inventory.
    unauthenticated() {
      if (!disposed) forget()
    },
    login,
    logout,
    clearError() {
      options.patch({ errorCode: null })
    },
    onInvalidated(listener: () => void) {
      invalidated.add(listener)
      return () => {
        invalidated.delete(listener)
      }
    },
    start(browser: SessionDriver) {
      if (driver || disposed) return
      driver = browser
      stopListening = browser.listen(
        (kind) => {
          if (disposed) return
          if (kind === 'logout') forget('SIGNED_OUT')
          else revision++
          void refresh()
        },
        () => {
          void refresh()
        },
      )
      armExpiry()
      void refresh()
    },
    dispose() {
      if (disposed) return
      disposed = true
      revision++
      lifetime.abort()
      stopListening?.()
      clearTimeout(expiry)
      invalidated.clear()
    },
  }
}

export type SessionController = ReturnType<typeof createSessionController>
