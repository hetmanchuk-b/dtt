export interface SessionInfo {
  user: { id: string; username: string }
  expiresAt: string
}

export interface SessionState {
  status: 'unknown' | 'anonymous' | 'authenticated'
  user: SessionInfo['user'] | null
  expiresAt: string | null
  pending: 'login' | 'logout' | null
  errorCode: string | null
  notice: 'SESSION_EXPIRED' | 'SIGNED_OUT' | null
}

export function createSessionState(): SessionState {
  return {
    status: 'unknown',
    user: null,
    expiresAt: null,
    pending: null,
    errorCode: null,
    notice: null,
  }
}

/** Pick only public session metadata, never spread an API payload into Vuex. */
export function parseSessionInfo(body: unknown): SessionInfo | null {
  if (!body || typeof body !== 'object') return null
  const value = body as Partial<SessionInfo>
  if (
    value.user?.id !== 'demo' ||
    value.user?.username !== 'demo' ||
    typeof value.expiresAt !== 'string' ||
    !Number.isFinite(Date.parse(value.expiresAt))
  )
    return null
  return {
    user: { id: value.user.id, username: value.user.username },
    expiresAt: value.expiresAt,
  }
}
