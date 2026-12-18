import assert from 'node:assert/strict'
import { io } from 'socket.io-client'
import { sessionCookie } from '../server/auth/tokens.mjs'

// A separate cookie/session, never the user's browser session. No inventory writes.
const origin = process.env.TEST_APP_ORIGIN ?? 'http://localhost:3000'
const sockets = []
let cookie
let step = 'login'

function connect(authenticated) {
  const socket = io(origin, {
    autoConnect: false,
    transports: ['websocket'],
    reconnection: false,
    timeout: 5000,
    extraHeaders: {
      Origin: origin,
      ...(authenticated ? { Cookie: cookie } : {}),
    },
  })
  sockets.push(socket)
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Socket timeout')), 7000)
    socket.once('tabs:count', (payload) => {
      clearTimeout(timer)
      try {
        assert.equal(authenticated, true)
        assert.deepEqual(Object.keys(payload), ['count'])
        assert.ok(Number.isSafeInteger(payload.count) && payload.count >= 1)
        assert.equal(socket.io.engine.transport.name, 'websocket')
        resolve()
      } catch {
        reject(new Error('Unexpected count/transport'))
      }
    })
    socket.once('connect_error', (error) => {
      clearTimeout(timer)
      if (
        !authenticated &&
        error.message === 'UNAUTHENTICATED' &&
        socket.io.engine.transport.name === 'websocket'
      )
        resolve()
      else reject(new Error('Unexpected socket authorization result'))
    })
    socket.connect()
  })
}

async function authRequest(path, body) {
  return fetch(`${origin}/api/auth/${path}`, {
    method: 'POST',
    headers: {
      Origin: origin,
      'X-Inventory-Request': '1',
      'Content-Type': 'application/json',
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(7000),
  })
}

try {
  const login = await authRequest('login', {
    username: 'demo',
    password: 'demo-inventory-2026',
  })
  cookie = login.headers
    .getSetCookie()
    .find((value) => value.startsWith(`${sessionCookie}=`))
    ?.split(';')[0]
  assert.equal(login.status, 200)
  assert.ok(cookie)
  step = 'unauthenticated WebSocket rejection'
  await connect(false)
  step = 'authenticated WebSocket count'
  await connect(true)
  step = 'health'
  const health = await fetch(`${origin}/api/health`, {
    signal: AbortSignal.timeout(5000),
  })
  assert.equal(health.status, 200)
  console.log(
    'PASS: production WebSocket rejects missing authentication and emits an authenticated authoritative count',
  )
} catch {
  console.error(
    `FAIL: production socket check during ${step} (details suppressed)`,
  )
  process.exitCode = 1
} finally {
  for (const socket of sockets) socket.disconnect()
  if (cookie) {
    try {
      const logout = await authRequest('logout', {})
      assert.equal(logout.status, 200)
    } catch {
      console.error('FAIL: socket check session cleanup (details suppressed)')
      process.exitCode = 1
    }
  }
}
