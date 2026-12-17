import assert from 'node:assert/strict'
import { io } from 'socket.io-client'

const socket = io('http://localhost:3000', {
  transports: ['websocket'],
  reconnect: false,
  timeout: 5000,
})

const timer = setTimeout(() => {
  console.error('Fail: Socket.io response timed out')
  socket.disconnect()
  process.exitCode = 1
}, 7000)

socket.on('foundation:ready', (data) => {
  try {
    assert.equal(socket.io.engine.transport.name, 'websocket')
    assert.equal(data.message, 'Socket.io connection established')

    console.log('PASS: Socket.io connected using WebSocket on port 3000')
  } catch (error) {
    console.error(error)
    process.exitCode = 1
  } finally {
    clearTimeout(timer)
    socket.disconnect()
  }
})

socket.on('connect_error', (error) => {
  clearTimeout(timer)
  console.error(error)
  socket.disconnect()
  process.exitCode = 1
})
