import { createServer } from 'node:http'
import { readConfig } from './config.mjs'
import { attachSockets } from './socket.mjs'
import { closeDatabase, getDatabase } from '../server/database/client.mjs'
import { prepareDatabase } from './prepare-database.mjs'

const config = readConfig(process.env)

if (config.prepareDatabase) {
  try {
    await prepareDatabase(getDatabase())
    console.log('Database preparation complete')
  } catch {
    // Driver errors can contain credentials. Fail closed before opening HTTP.
    console.error('Database preparation failed; HTTP server was not started')
    await closeDatabase().catch(() => {})
    process.exit(1)
  }
}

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
