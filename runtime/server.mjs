import { createServer } from 'node:http'
import { Server } from 'socket.io'
import { readConfig } from './config.mjs'

const config = readConfig(process.env)

const { listener } = await import('../.output/server/index.mjs')

const httpServer = createServer(listener)

const io = new Server(httpServer, {
  serveClient: false,
})

io.on('connection', (socket) => {
  socket.emit('foundation:ready', {
    message: 'Socket.io connection established',
  })
})

httpServer.on('error', (error) => {
  console.error(error)
  process.exitCode = 1
})

httpServer.listen(config.port, config.host, () => {
  console.log(`Listening on ${config.appOrigin}!`)
})

let stopping = false
function shutdown() {
  if (stopping) return
  stopping = true
  // Nitro's database plugin drains its lazy pool on the same signal.
  io.close()
  httpServer.close()
  httpServer.closeIdleConnections()
  const deadline = setTimeout(() => process.exit(1), 10000)
  deadline.unref()
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
