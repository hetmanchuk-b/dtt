import { SignJWT, jwtVerify } from 'jose'

export const sessionCookie = 'inventory_session'
export const sessionSeconds = 8 * 60 * 60
export const sessionIssuer = 'inventory-demo'
export const sessionAudience = 'inventory-app'
export const demoUser = Object.freeze({ id: 'demo', username: 'demo' })
export const sessionRevokedEvent = 'inventory:session-revoked'

/** @param {string} secret */
function signingKey(secret) {
  if (!secret || secret.trim().length < 32)
    throw new Error('JWT_SECRET is invalid')
  return new TextEncoder().encode(secret)
}

/** @param {string} secret
 * @param {string} id
 * @param {number} issuedAt
 */
export async function signSessionToken(secret, id, issuedAt) {
  return new SignJWT({ sid: id })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setIssuer(sessionIssuer)
    .setAudience(sessionAudience)
    .setSubject(demoUser.id)
    .setIssuedAt(issuedAt)
    .setExpirationTime(issuedAt + sessionSeconds)
    .sign(signingKey(secret))
}

/** Return null for invalid credentials, never raw JOSE diagnostics.
 * @param {string} secret
 * @param {string | undefined} token
 * @param {Date} [now]
 */
export async function verifySessionToken(secret, token, now = new Date()) {
  if (!token || token.length > 4096) return null
  try {
    const { payload, protectedHeader } = await jwtVerify(
      token,
      signingKey(secret),
      {
        algorithms: ['HS256'],
        issuer: sessionIssuer,
        audience: sessionAudience,
        requiredClaims: ['sub', 'iat', 'exp', 'sid'],
        maxTokenAge: sessionSeconds,
        currentDate: now,
        clockTolerance: 0,
      },
    )
    if (
      protectedHeader.typ !== 'JWT' ||
      payload.sub !== demoUser.id ||
      typeof payload.sid !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        payload.sid,
      ) ||
      !Number.isSafeInteger(payload.iat) ||
      !Number.isSafeInteger(payload.exp) ||
      payload.iat > Math.floor(now.getTime() / 1000) ||
      payload.exp - payload.iat !== sessionSeconds
    )
      return null
    return {
      id: payload.sid,
      expiresAt: new Date(payload.exp * 1000).toISOString(),
    }
  } catch {
    return null
  }
}
