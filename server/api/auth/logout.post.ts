import { getCookie } from 'h3'
import { readConfig } from '../../../runtime/config.mjs'
import { revokeSession } from '../../auth/sessions.mjs'
import { sessionCookie } from '../../auth/tokens.mjs'
import { getDatabase } from '../../database/client.mjs'
import {
  apiHandler,
  clearSessionCookie,
  requireSameOrigin,
} from '../../utils/api'

export default apiHandler(async (event) => {
  requireSameOrigin(event)
  // Idempotent even for missing/expired cookies. Valid sessions must be revoked
  // before reporting success; DB failure must not leave live sockets hidden.
  await revokeSession(
    getDatabase(),
    readConfig(process.env).jwtSecret,
    getCookie(event, sessionCookie),
  )
  clearSessionCookie(event)
  return { loggedOut: true }
})
