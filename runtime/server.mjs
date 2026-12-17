import { createServer } from 'node:http'
import { readConfig } from './config.mjs'
import { attachSockets } from './socket.mjs'
import { closeDatabase } from '../server/database/client.mjs'

const config = readConfig(process.env)

const { listener } = await import('../.output/server/index.mjs')

const httpServer = createServer(listener)

const sockets = attachSockets(httpServer, config)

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
  sockets.close()
  void closeDatabase().catch(() => {
    process.exitCode = 1
  })
  httpServer.close()
  httpServer.closeIdleConnections()
  const deadline = setTimeout(() => process.exit(1), 10000)
  deadline.unref()
}
process.once('SIGTERM', shutdown)
process.once('SIGINT', shutdown)
