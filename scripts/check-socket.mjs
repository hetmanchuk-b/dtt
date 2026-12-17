import assert from 'node:assert/strict'
import { io } from 'socket.io-client'

// Negative production-port check needs no demo data or credentials. Positive
// authenticated upgrades/logout/expiry are verified by the isolated test:api run.
const socket = io('http://localhost:3000', {
  transports: ['websocket'],
  reconnection: false,
  timeout: 5000,
  extraHeaders: { Origin: 'http://localhost:3000' },
})
const timer = setTimeout(() => {
  console.error('FAIL: Socket.io rejection timed out')
  socket.disconnect()
  process.exitCode = 1
}, 7000)
socket.once('connect', () => {
  clearTimeout(timer)
  console.error('FAIL: Socket.io accepted an unauthenticated connection')
  socket.disconnect()
  process.exitCode = 1
})
socket.once('connect_error', (error) => {
  clearTimeout(timer)
  try {
    assert.equal(error.message, 'UNAUTHENTICATED')
    assert.equal(socket.io.engine.transport.name, 'websocket')
    console.log(
      'PASS: production WebSocket upgraded and rejected missing authentication',
    )
  } catch {
    console.error('FAIL: unexpected Socket.io transport/authentication result')
    process.exitCode = 1
  } finally {
    socket.disconnect()
  }
})
