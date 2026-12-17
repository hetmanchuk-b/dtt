import { randomUUID } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { SignJWT } from 'jose'
import { verifyDemoCredentials } from '../server/auth/demo-account.mjs'
import { acquireLoginSlot } from '../server/auth/login-limit.mjs'
import {
  sessionSeconds,
  sessionIssuer,
  sessionAudience,
  signSessionToken,
  verifySessionToken,
} from '../server/auth/tokens.mjs'

const secret = 'unit-test-only-signing-key-not-for-runtime'
const now = new Date('2026-12-17T10:00:00Z')
const issuedAt = Math.floor(now.getTime() / 1000)
const id = randomUUID()

describe('session JWT contract', () => {
  it('issues exactly eight hours and expires without renewal', async () => {
    const token = await signSessionToken(secret, id, issuedAt)
    expect(await verifySessionToken(secret, token, now)).toEqual({
      id,
      expiresAt: '2026-12-17T18:00:00.000Z',
    })
    expect(
      await verifySessionToken(secret, token, new Date('2026-12-17T17:59:59Z')),
    ).not.toBeNull()
    expect(
      await verifySessionToken(secret, token, new Date('2026-12-17T18:00:00Z')),
    ).toBeNull()
    expect(await verifySessionToken(`${secret}wrong`, token, now)).toBeNull()
    expect(await verifySessionToken(secret, undefined, now)).toBeNull()
    expect(await verifySessionToken(secret, 'not.a.jwt', now)).toBeNull()
  })

  it('rejects unexpected claims and headers, not only bad signatures', async () => {
    const claims = {
      iss: sessionIssuer,
      aud: sessionAudience,
      sub: 'demo',
      sid: id,
      iat: issuedAt,
      exp: issuedAt + sessionSeconds,
    }
    for (const patch of [
      { iss: 'another-issuer' },
      { aud: 'another-app' },
      { sub: 'admin' },
      { sid: 'not-a-uuid' },
      { sid: undefined },
      { exp: undefined },
      { exp: issuedAt + sessionSeconds + 1 },
      { iat: issuedAt + 1, exp: issuedAt + sessionSeconds + 1 },
    ]) {
      const token = await new SignJWT({ ...claims, ...patch })
        .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
        .sign(new TextEncoder().encode(secret))
      expect(await verifySessionToken(secret, token, now)).toBeNull()
    }
    const wrongAlgorithm = await new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS384', typ: 'JWT' })
      .sign(new TextEncoder().encode(secret.repeat(2)))
    expect(
      await verifySessionToken(secret.repeat(2), wrongAlgorithm, now),
    ).toBeNull()
    const wrongType = await new SignJWT(claims)
      .setProtectedHeader({ alg: 'HS256', typ: 'other' })
      .sign(new TextEncoder().encode(secret))
    expect(await verifySessionToken(secret, wrongType, now)).toBeNull()
  })
})

describe('demonstration account', () => {
  it('verifies the public password and rejects incorrect account/password', async () => {
    expect(await verifyDemoCredentials('demo', 'demo-inventory-2026')).toBe(
      true,
    )
    expect(await verifyDemoCredentials('demo', 'wrong')).toBe(false)
    expect(await verifyDemoCredentials('admin', 'demo-inventory-2026')).toBe(
      false,
    )
  })

  it('bounds concurrent hashes and total attempts per minute', () => {
    const start = Date.now() + 120000
    const first = acquireLoginSlot(start)!
    const second = acquireLoginSlot(start)!
    expect(acquireLoginSlot(start)).toBeNull()
    first()
    first()
    second()
    for (let i = 0; i < 18; i++) {
      const release = acquireLoginSlot(start)
      expect(release).not.toBeNull()
      release!()
    }
    expect(acquireLoginSlot(start)).toBeNull()
    const reset = acquireLoginSlot(start + 60000)
    expect(reset).not.toBeNull()
    reset!()
  })
})
