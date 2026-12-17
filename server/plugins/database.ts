import { closeDatabase } from '../database/client.mjs'

export default defineNitroPlugin((nitroApp) => {
  const shutdown = () => {
    void closeDatabase().catch(() => {
      console.error('Database shutdown failed')
      process.exitCode = 1
    })
  }
  process.once('SIGTERM', shutdown)
  process.once('SIGINT', shutdown)
  nitroApp.hooks.hook('close', async () => {
    process.off('SIGTERM', shutdown)
    process.off('SIGINT', shutdown)
    await closeDatabase()
  })
})
