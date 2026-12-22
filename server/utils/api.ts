import {
  defineEventHandler,
  getCookie,
  getHeader,
  getRouterParam,
  setCookie,
  setHeader,
  setResponseStatus,
  type H3Event,
} from 'h3'
import { readConfig } from '../../runtime/config.mjs'
import { getDatabase } from '../database/client.mjs'
import { authenticateSession } from '../auth/sessions.mjs'
import { sessionCookie, sessionSeconds } from '../auth/tokens.mjs'

class ApiFailure extends Error {
  constructor(
    public statusCode: number,
    public code: string,
  ) {
    super(code)
  }
}

export function fail(statusCode: number, code: string): never {
  throw new ApiFailure(statusCode, code)
}

/** Central safe error envelope: never serialize driver/token/password diagnostics. */
export function apiHandler(
  handler: (event: H3Event) => unknown | Promise<unknown>,
) {
  return defineEventHandler(async (event) => {
    setHeader(event, 'Cache-Control', 'private, no-store')
    setHeader(event, 'Vary', 'Cookie')
    setHeader(event, 'X-Content-Type-Options', 'nosniff')
    try {
      return await handler(event)
    } catch (error) {
      const failure =
        error instanceof ApiFailure
          ? error
          : new ApiFailure(503, 'SERVICE_UNAVAILABLE')
      // Return the safe envelope directly. Nuxt's thrown-404 renderer otherwise
      // replaces Cache-Control with no-cache and can add its own error payload.
      setResponseStatus(event, failure.statusCode)
      return {
        statusCode: failure.statusCode,
        message: failure.code,
        data: { code: failure.code },
      }
    }
  })
}

export function requireSameOrigin(event: H3Event) {
  const config = readConfig(process.env)
  if (
    getHeader(event, 'origin') !== config.appOrigin ||
    getHeader(event, 'sec-fetch-site') === 'cross-site' ||
    getHeader(event, 'x-inventory-request') !== '1'
  )
    fail(403, 'ORIGIN_FORBIDDEN')
}

/** Reusable by future authenticated SSR as well as each protected API handler. */
export async function requireSession(event: H3Event) {
  const token = getCookie(event, sessionCookie)
  if (!token) fail(401, 'UNAUTHENTICATED')
  const session = await authenticateSession(
    getDatabase(),
    readConfig(process.env).jwtSecret,
    token,
  )
  if (!session) fail(401, 'UNAUTHENTICATED')
  event.context.inventorySession = session
  return session
}

export function writeSessionCookie(
  event: H3Event,
  token: string,
  expiresAt: string,
) {
  setCookie(event, sessionCookie, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: readConfig(process.env).appOrigin.startsWith('https:'),
    path: '/',
    maxAge: sessionSeconds,
    expires: new Date(expiresAt),
  })
}

export function clearSessionCookie(event: H3Event) {
  setCookie(event, sessionCookie, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: readConfig(process.env).appOrigin.startsWith('https:'),
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  })
}

export function orderId(event: H3Event) {
  const id = getRouterParam(event, 'id') ?? ''
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647)
    fail(400, 'INVALID_ORDER_ID')
  return Number(id)
}

export function productId(event: H3Event) {
  const id = getRouterParam(event, 'id') ?? ''
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647)
    fail(400, 'INVALID_PRODUCT_ID')
  return Number(id)
}

/** Bounded JSON parser: limit bytes even for chunked requests, not just Content-Length. */
export async function readJsonObject(
  event: H3Event,
  maxBytes = 4096,
): Promise<Record<string, unknown>> {
  if (
    getHeader(event, 'content-type')?.split(';')[0]?.trim().toLowerCase() !==
    'application/json'
  )
    fail(415, 'JSON_REQUIRED')
  const raw = await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = []
    let size = 0
    let exceeded = false
    event.node.req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > maxBytes) {
        exceeded = true
        chunks.length = 0
      } else if (!exceeded) chunks.push(chunk)
    })
    event.node.req.once('error', () =>
      reject(new ApiFailure(400, 'INVALID_BODY')),
    )
    event.node.req.once('end', () => {
      if (exceeded) reject(new ApiFailure(413, 'BODY_TOO_LARGE'))
      else resolve(Buffer.concat(chunks).toString('utf8'))
    })
  })
  try {
    const body: unknown = JSON.parse(raw)
    if (!body || typeof body !== 'object' || Array.isArray(body))
      fail(400, 'INVALID_BODY')
    return body as Record<string, unknown>
  } catch {
    fail(400, 'INVALID_BODY')
  }
}
