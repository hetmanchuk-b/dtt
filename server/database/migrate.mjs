import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { transaction } from './client.mjs'

/** @param {import('pg').Pool} database */
export async function migrate(database) {
  const directory = new URL('./migrations/', import.meta.url)
  const files = (await readdir(directory))
    .filter((file) => /^\d+_[a-z_]+\.sql$/.test(file))
    .sort()
  return transaction(database, async (client) => {
    // Serialize migration runners; each batch is all-or-nothing.
    await client.query('SELECT pg_advisory_xact_lock(204812, 1)')
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`)
    const { rows } = await client.query(
      'SELECT name, checksum FROM schema_migrations ORDER BY name',
    )
    const applied = new Map(rows.map((row) => [row.name, row.checksum]))
    const completed = []
    for (const name of applied.keys()) {
      if (!files.includes(name))
        throw new Error('An applied migration file is missing')
    }
    for (const file of files) {
      // Git checkouts may use CRLF locally and LF inside Linux containers.
      const sql = (await readFile(new URL(file, directory), 'utf8')).replaceAll(
        '\r\n',
        '\n',
      )
      const checksum = createHash('sha256').update(sql).digest('hex')
      if (applied.has(file)) {
        if (applied.get(file) !== checksum)
          throw new Error('An applied migration was modified')
        continue
      }
      if (rows.some((row) => row.name > file))
        throw new Error('Cannot apply an out-of-order migration')
      await client.query(sql)
      await client.query(
        'INSERT INTO schema_migrations(name, checksum) VALUES ($1, $2)',
        [file, checksum],
      )
      completed.push(file)
    }
    return completed
  })
}
