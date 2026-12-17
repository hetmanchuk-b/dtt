import { randomUUID } from 'node:crypto'
import { transaction } from '../database/client.mjs'
import {
  signSessionToken,
  verifySessionToken,
  sessionSeconds,
  sessionRevokedEvent,
} from './tokens.mjs'

/** Validate both JWT and persistent revocation state. DB errors are not auth failures.
 * @param {import('pg').Pool} database
 * @param {string} secret
 * @param {string | undefined} token
 */
export async function authenticateSession(database, secret, token) {
  const session = await verifySessionToken(secret, token)
  if (!session) return null
  const { rowCount } = await database.query(
    'SELECT 1 FROM auth_sessions WHERE id = $1 AND NOT revoked AND expires_at = $2::timestamptz AND expires_at > now()',
    [session.id, session.expiresAt],
  )
  return rowCount ? session : null
}

export class SessionChangedError extends Error {
  constructor() {
    super('LOGIN_SESSION_CHANGED')
  }
}

/** Serialize rotation and logout of the same browser family. Hash collisions only
 * serialize unrelated families; they do not grant access or change the row keys.
 * @param {import('pg').PoolClient} client
 * @param {string} familyId
 */
async function lockFamily(client, familyId) {
  await client.query(
    'SELECT pg_advisory_xact_lock(hashtextextended($1::text, 342901))',
    [familyId],
  )
}

/** Explicit successful login starts a fresh 8-hour session, never auto-renews.
 * @param {import('pg').Pool} database
 * @param {string} secret
 * @param {string | undefined} previousToken
 */
export async function createSession(database, secret, previousToken) {
  const previous = await verifySessionToken(secret, previousToken)
  const id = randomUUID()
  const issuedAt = Math.floor(Date.now() / 1000)
  const expiresAt = new Date((issuedAt + sessionSeconds) * 1000).toISOString()
  const token = await signSessionToken(secret, id, issuedAt)
  // Cleanup commits before family locks: avoid row-lock/family-lock inversion.
  await database.query('DELETE FROM auth_sessions WHERE expires_at <= now()')
  await transaction(database, async (client) => {
    let familyId = id
    if (previous) {
      const { rows } = await client.query(
        'SELECT family_id FROM auth_sessions WHERE id = $1',
        [previous.id],
      )
      if (!rows.length) throw new SessionChangedError()
      familyId = rows[0].family_id
      await lockFamily(client, familyId)
      // Retain the retired identifier for stale-cookie logout, but consume it
      // only once. A parallel login loses with 409, without issuing a new cookie.
      const consumed = await client.query(
        'UPDATE auth_sessions SET revoked = true WHERE id = $1 AND NOT revoked AND expires_at = $2::timestamptz AND expires_at > now() RETURNING id',
        [previous.id, previous.expiresAt],
      )
      if (!consumed.rowCount) throw new SessionChangedError()
    }
    await client.query(
      'INSERT INTO auth_sessions(id, family_id, expires_at) VALUES ($1, $2, $3)',
      [id, familyId, expiresAt],
    )
  })
  if (previous) process.emit(sessionRevokedEvent, previous.id)
  return { token, session: { id, expiresAt } }
}

/** An old, rotated cookie must revoke its replacement too: a logout request can
 * already be in flight when the browser receives a new cookie from login.
 * @param {import('pg').Pool} database
 * @param {string} secret
 * @param {string | undefined} token
 */
export async function revokeSession(database, secret, token) {
  const session = await verifySessionToken(secret, token)
  if (!session) return
  const revoked = await transaction(database, async (client) => {
    const { rows } = await client.query(
      'SELECT family_id FROM auth_sessions WHERE id = $1',
      [session.id],
    )
    if (!rows.length) return [session.id]
    await lockFamily(client, rows[0].family_id)
    const deleted = await client.query(
      'DELETE FROM auth_sessions WHERE family_id = $1 RETURNING id',
      [rows[0].family_id],
    )
    return deleted.rows.map((row) => row.id)
  })
  for (const id of revoked) process.emit(sessionRevokedEvent, id)
}
