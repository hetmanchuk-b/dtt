import { Server } from 'socket.io'
import { parseCookie } from 'cookie'
import { getDatabase } from '../server/database/client.mjs'
import { authenticateSession } from '../server/auth/sessions.mjs'
import {
  sessionCookie,
  sessionRevokedEvent,
  sessionSeconds,
} from '../server/auth/tokens.mjs'

/** Single-instance, server-authoritative authenticated connection count.
 * @param {import('node:http').Server} httpServer
 * @param {{ appOrigin: string, jwtSecret: string }} config
 */
export function attachSockets(httpServer, config) {
  const io = new Server(httpServer, {
    serveClient: false,
    allowRequest: (request, done) =>
      done(null, request.headers.origin === config.appOrigin),
  })
  // Only admitted connections enter this set. Engine transports and pending or
  // rejected namespace handshakes must never contribute to the count.
  const active = new Set()
  let closing = false
  const publishCount = () => {
    if (!closing) io.emit('tabs:count', { count: active.size })
  }
  // Covers logout racing a handshake that already read its session from PostgreSQL.
  // Tombstones outlive every possibly issued token, then are pruned.
  const revoked = new Map()
  const onRevoked = (id) => {
    revoked.set(id, Date.now() + sessionSeconds * 1000)
    io.in(`session:${id}`).disconnectSockets(true)
  }
  process.on(sessionRevokedEvent, onRevoked)
  const cleanup = setInterval(() => {
    for (const [id, deadline] of revoked)
      if (deadline <= Date.now()) revoked.delete(id)
  }, 60000)
  cleanup.unref()

  io.use(async (socket, next) => {
    try {
      const token = parseCookie(socket.request.headers.cookie ?? '')[
        sessionCookie
      ]
      const session = await authenticateSession(
        getDatabase(),
        config.jwtSecret,
        token,
      )
      if (closing || !session || revoked.has(session.id))
        return next(new Error('UNAUTHENTICATED'))
      socket.data.session = session
      next()
    } catch {
      next(new Error('UNAUTHENTICATED'))
    }
  })
  io.on('connection', (socket) => {
    const session = socket.data.session
    const remaining = Date.parse(session.expiresAt) - Date.now()
    if (
      closing ||
      !Number.isFinite(remaining) ||
      remaining <= 0 ||
      revoked.has(session.id)
    ) {
      socket.disconnect(true)
      return
    }
    socket.join(`session:${session.id}`)
    const expiry = setTimeout(() => socket.disconnect(true), remaining)
    expiry.unref()
    socket.once('disconnect', () => {
      clearTimeout(expiry)
      if (active.delete(socket.id)) publishCount()
    })
    active.add(socket.id)
    publishCount()
  })
  return {
    io,
    close() {
      if (closing) return
      closing = true
      process.off(sessionRevokedEvent, onRevoked)
      clearInterval(cleanup)
      io.close()
      active.clear()
      revoked.clear()
    },
  }
}
