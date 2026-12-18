import { createServer, type Server } from 'node:http'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { io, type Socket } from 'socket.io-client'
import { attachSockets } from '../runtime/socket.mjs'
import {
  sessionCookie,
  sessionRevokedEvent,
  sessionSeconds,
  signSessionToken,
} from '../server/auth/tokens.mjs'

// Exercise real HTTP/Engine.IO/Socket.IO and the real JWT validator. Only the
// PostgreSQL boundary is stubbed; production persistence is checked by test:api.
const database = vi.hoisted(() => ({ query: vi.fn() }))
vi.mock('../server/database/client.mjs', () => ({
  getDatabase: () => database,
}))

const secret = 'socket-tests-only-signing-key-not-for-runtime'
const rows = new Set<string>()
let server: Server
let runtime: ReturnType<typeof attachSockets>
let origin: string
let clients: Socket[]
let received: Map<Socket, { count: number }[]>

function deferred() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => (resolve = done))
  return { promise, resolve }
}

async function credential(secondsLeft = sessionSeconds) {
  const id = randomUUID()
  rows.add(id)
  const token = await signSessionToken(
    secret,
    id,
    Math.floor(Date.now() / 1000) - sessionSeconds + secondsLeft,
  )
  return { id, cookie: `${sessionCookie}=${token}` }
}

function client(cookie?: string, requestOrigin: string | null = origin) {
  const socket = io(origin, {
    autoConnect: false,
    transports: ['websocket'],
    reconnection: false,
    timeout: 2000,
    forceNew: true,
    extraHeaders: {
      ...(requestOrigin === null ? {} : { Origin: requestOrigin }),
      ...(cookie ? { Cookie: cookie } : {}),
    },
  })
  clients.push(socket)
  received.set(socket, [])
  socket.on('tabs:count', (payload) => received.get(socket)!.push(payload))
  return socket
}

async function count(socket: Socket, expected: number) {
  await vi.waitFor(
    () => expect(received.get(socket)?.at(-1)).toEqual({ count: expected }),
    { timeout: 4000, interval: 10 },
  )
}

async function connect(cookie?: string) {
  const socket = client(cookie)
  socket.connect()
  await vi.waitFor(() =>
    expect(received.get(socket)!.length).toBeGreaterThan(0),
  )
  return socket
}

async function rejected(socket: Socket, message?: string) {
  const error = once(socket, 'connect_error')
  socket.connect()
  const [result] = await error
  if (message) expect(result.message).toBe(message)
  expect(received.get(socket)).toEqual([])
  expect(socket.connected).toBe(false)
  socket.disconnect()
}

beforeEach(async () => {
  clients = []
  received = new Map()
  rows.clear()
  database.query.mockReset().mockImplementation(async (_sql, values) => ({
    rowCount: rows.has(values[0]) ? 1 : 0,
  }))
  server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'application/json' })
    response.end('{"status":"ok"}')
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('No test port')
  origin = `http://127.0.0.1:${address.port}`
  runtime = attachSockets(server, { appOrigin: origin, jwtSecret: secret })
})

afterEach(async () => {
  for (const socket of clients) socket.disconnect()
  runtime.close()
  await new Promise<void>((resolve) => server.close(() => resolve()))
  vi.restoreAllMocks()
})

describe('authenticated server tab count', () => {
  it('counts each admitted connection, publishes joins/leaves and ignores client totals', async () => {
    const a = await credential()
    const b = await credential()
    const first = await connect(a.cookie)
    await count(first, 1)
    const second = await connect(a.cookie)
    await count(first, 2)
    const third = await connect(b.cookie)
    await count(first, 3)
    await count(second, 3)
    await count(third, 3)
    expect(received.get(first)).toEqual([
      { count: 1 },
      { count: 2 },
      { count: 3 },
    ])
    expect(first.io.engine!.transport.name).toBe('websocket')

    first.emit('tabs:count', { count: 999 })
    const health = await fetch(`${origin}/api/health`)
    expect(health.status).toBe(200)
    expect(received.get(first)?.at(-1)).toEqual({ count: 3 })
    second.disconnect()
    await count(first, 2)
    third.disconnect()
    await count(first, 1)
    first.disconnect()
    await vi.waitFor(() => expect(runtime.io.sockets.sockets.size).toBe(0))
    const replacement = await connect(a.cookie)
    await count(replacement, 1)
  })

  it('rejects missing, invalid, expired and persistently revoked cookies without counting', async () => {
    const observer = await connect((await credential()).cookie)
    const expired = await credential(0)
    const revoked = await credential()
    rows.delete(revoked.id)
    const otherKey = await signSessionToken(
      secret + '-wrong',
      randomUUID(),
      Math.floor(Date.now() / 1000),
    )
    for (const cookie of [
      undefined,
      `${sessionCookie}=not.a.jwt`,
      `${sessionCookie}=${otherKey}`,
      expired.cookie,
      revoked.cookie,
    ])
      await rejected(client(cookie), 'UNAUTHENTICATED')
    expect(runtime.io.sockets.sockets.size).toBe(1)
    expect(received.get(observer)).toEqual([{ count: 1 }])
  })

  it('requires the exact origin, including for WebSocket-only handshakes', async () => {
    const cookie = (await credential()).cookie
    for (const requestOrigin of [null, 'https://attacker.invalid'])
      await rejected(client(cookie, requestOrigin))
    expect(database.query).not.toHaveBeenCalled()
    const allowed = await connect(cookie)
    await count(allowed, 1)
  })

  it('fails closed on database errors without exposing driver details', async () => {
    const cookie = (await credential()).cookie
    database.query.mockRejectedValueOnce(new Error('private-driver-diagnostic'))
    await rejected(client(cookie), 'UNAUTHENTICATED')
    const allowed = await connect(cookie)
    await count(allowed, 1)
  })

  it('removes every socket of a revoked session while another browser remains counted', async () => {
    const a = await credential()
    const b = await credential()
    const first = await connect(a.cookie)
    const second = await connect(a.cookie)
    const observer = await connect(b.cookie)
    await count(observer, 3)
    const gone = Promise.all([
      once(first, 'disconnect'),
      once(second, 'disconnect'),
    ])
    rows.delete(a.id)
    process.emit(sessionRevokedEvent, a.id)
    await gone
    await count(observer, 1)
    expect(observer.connected).toBe(true)
    // A duplicate invalidation must not decrement again.
    process.emit(sessionRevokedEvent, a.id)
    await rejected(client(a.cookie), 'UNAUTHENTICATED')
    expect(received.get(observer)?.at(-1)).toEqual({ count: 1 })
  })

  it('expires an established JWT without a client request or voluntary disconnect', async () => {
    const observer = await connect((await credential()).cookie)
    const short = await credential(3)
    const expiring = await connect(short.cookie)
    await count(observer, 2)
    const [reason] = await once(expiring, 'disconnect')
    expect(reason).toBe('io server disconnect')
    await count(observer, 1)
    await rejected(client(short.cookie), 'UNAUTHENTICATED')
  })

  it('does not admit a handshake whose session was revoked after its database read', async () => {
    const observer = await connect((await credential()).cookie)
    const pending = await credential()
    const read = deferred()
    const release = deferred()
    database.query.mockImplementationOnce(async () => {
      read.resolve()
      await release.promise
      return { rowCount: 1 } // stale authorized snapshot
    })
    const socket = client(pending.cookie)
    const refused = rejected(socket, 'UNAUTHENTICATED')
    await read.promise
    process.emit(sessionRevokedEvent, pending.id)
    release.resolve()
    await refused
    expect(received.get(observer)).toEqual([{ count: 1 }])
  })

  it('rechecks revocation between authentication middleware and connection admission', async () => {
    const observer = await connect((await credential()).cookie)
    const pending = await credential()
    const validated = deferred()
    const release = deferred()
    runtime.io.use((_socket, next) => {
      validated.resolve()
      void release.promise.then(() => next())
    })
    const socket = client(pending.cookie)
    const gone = once(socket, 'disconnect')
    socket.connect()
    await validated.promise
    process.emit(sessionRevokedEvent, pending.id)
    release.resolve()
    await gone
    expect(received.get(socket)).toEqual([])
    expect(received.get(observer)).toEqual([{ count: 1 }])
  })

  it('cancels session expiry timers on leave and removes revocation hooks on idempotent shutdown', async () => {
    const listeners = process.listenerCount(sessionRevokedEvent)
    const timeout = vi.spyOn(globalThis, 'setTimeout')
    const clear = vi.spyOn(globalThis, 'clearTimeout')
    const socket = await connect((await credential()).cookie)
    const expiryIndex = timeout.mock.calls.findIndex(
      (args) => typeof args[1] === 'number' && args[1] > 7 * 60 * 60 * 1000,
    )
    expect(expiryIndex).toBeGreaterThanOrEqual(0)
    const expiry = timeout.mock.results[expiryIndex]!.value
    socket.disconnect()
    await vi.waitFor(() => expect(clear).toHaveBeenCalledWith(expiry))
    const remaining = await connect((await credential()).cookie)
    const gone = once(remaining, 'disconnect')
    runtime.close()
    runtime.close()
    await gone
    expect(process.listenerCount(sessionRevokedEvent)).toBe(listeners - 1)
    expect(runtime.io.sockets.sockets.size).toBe(0)
  })

  it('does not admit authentication still pending when the server shuts down', async () => {
    const pending = await credential()
    const read = deferred()
    const release = deferred()
    const finished = deferred()
    database.query.mockImplementationOnce(async () => {
      read.resolve()
      await release.promise
      finished.resolve()
      return { rowCount: 1 }
    })
    const socket = client(pending.cookie)
    socket.connect()
    await read.promise
    runtime.close()
    release.resolve()
    await finished.promise
    await vi.waitFor(() => expect(socket.connected).toBe(false))
    expect(received.get(socket)).toEqual([])
    expect(runtime.io.sockets.sockets.size).toBe(0)
  })
})
