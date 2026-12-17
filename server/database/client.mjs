import pg from 'pg'

// Nitro bundles this module, while runtime imports it directly. Share only the
// infrastructure pool (never request/user state) across both module instances.
const poolKey = Symbol.for('inventory.postgresql.pool')

/** Lazy: importing this module never connects, including health/build requests.
 * @returns {import('pg').Pool}
 */
export function getDatabase() {
  if (!globalThis[poolKey]) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) throw new Error('DATABASE_URL is required')
    const pool = new pg.Pool({
      connectionString,
      max: 5,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
    })
    // Do not log pg errors: they can contain connection details or domain data.
    pool.on('error', () => console.error('Idle database connection failed'))
    globalThis[poolKey] = pool
  }
  return globalThis[poolKey]
}

export async function closeDatabase() {
  const current = globalThis[poolKey]
  delete globalThis[poolKey]
  await current?.end()
}

/** @template T
 * @param {import('pg').Pool} database
 * @param {(client: import('pg').PoolClient) => Promise<T>} operation
 */
export async function transaction(database, operation) {
  const client = await database.connect()
  try {
    await client.query('BEGIN')
    const result = await operation(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
