import { migrate } from '../server/database/migrate.mjs'
import { seedDemo } from '../server/database/demo.mjs'

/** Explicit hosting opt-in only; callers must not open HTTP before this resolves.
 * @param {import('pg').Pool} database
 */
export async function prepareDatabase(database) {
  const migrations = await migrate(database)
  const seeded = await seedDemo(database)
  return { migrations: migrations.length, seeded }
}
