import pg from 'pg'

let pool

/** Lazy: importing this module never connects, including health/build requests. */
export function getDatabase() {
  if (!pool) {
    const connectionString = process.env.DATABASE_URL
    if (!connectionString) throw new Error('DATABASE_URL is required')
    pool = new pg.Pool({
      connectionString,
      max: 5,
      connectionTimeoutMillis: 5000,
      idleTimeoutMillis: 30000,
    })
    // Do not log pg errors: they can contain connection details or domain data.
    pool.on('error', () => console.error('Idle database connection failed'))
  }
  return pool
}

export async function closeDatabase() {
  const current = pool
  pool = undefined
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
