import { getDatabase, closeDatabase } from '../server/database/client.mjs'
import { migrate } from '../server/database/migrate.mjs'
import { seedDemo } from '../server/database/demo.mjs'

try {
  const command = process.argv[2]
  if (command === 'migrate') {
    const applied = await migrate(getDatabase())
    console.log(`Applied ${applied.length} migration(s)`)
  } else if (command === 'seed') {
    const seeded = await seedDemo(getDatabase())
    console.log(
      seeded ? 'Baseline seeded' : 'Already initialized; inventory unchanged',
    )
  } else {
    throw new Error('Expected migrate or seed')
  }
} catch {
  // Driver diagnostics can expose credentials. Keep CLI failures deliberately safe.
  console.error(
    'Database command failed. Check configuration, connectivity and migration state.',
  )
  process.exitCode = 1
} finally {
  await closeDatabase()
}
