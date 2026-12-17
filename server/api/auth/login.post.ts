import { getCookie, setHeader } from 'h3'
import { readConfig } from '../../../runtime/config.mjs'
import { verifyDemoCredentials } from '../../auth/demo-account.mjs'
import { acquireLoginSlot } from '../../auth/login-limit.mjs'
import { createSession, SessionChangedError } from '../../auth/sessions.mjs'
import { demoUser, sessionCookie } from '../../auth/tokens.mjs'
import { getDatabase } from '../../database/client.mjs'
import {
  apiHandler,
  fail,
  readJsonObject,
  requireSameOrigin,
  writeSessionCookie,
} from '../../utils/api'

export default apiHandler(async (event) => {
  requireSameOrigin(event)
  const body = await readJsonObject(event)
  if (
    Object.keys(body).some((key) => !['username', 'password'].includes(key)) ||
    typeof body.username !== 'string' ||
    body.username.length < 1 ||
    body.username.length > 128 ||
    typeof body.password !== 'string' ||
    body.password.length < 1 ||
    body.password.length > 128
  )
    fail(400, 'INVALID_BODY')
  const release = acquireLoginSlot()
  if (!release) {
    setHeader(event, 'Retry-After', 60)
    fail(429, 'LOGIN_RATE_LIMITED')
  }
  try {
    if (!(await verifyDemoCredentials(body.username, body.password)))
      fail(401, 'INVALID_CREDENTIALS')
    const { token, session } = await createSession(
      getDatabase(),
      readConfig(process.env).jwtSecret,
      getCookie(event, sessionCookie),
    )
    writeSessionCookie(event, token, session.expiresAt)
    return { user: demoUser, expiresAt: session.expiresAt }
  } catch (error) {
    // Do not clear/overwrite the winning login's shared browser cookie.
    if (error instanceof SessionChangedError) fail(409, 'LOGIN_SESSION_CHANGED')
    throw error
  } finally {
    release()
  }
})
