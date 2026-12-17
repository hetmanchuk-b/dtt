import {
  baselineOrders,
  baselineProducts,
  baselineVersion,
} from './baseline.mjs'
import { transaction } from './client.mjs'

/** @param {import('pg').PoolClient} client */
async function insertBaseline(client) {
  for (const order of baselineOrders) {
    await client.query(
      'INSERT INTO orders(id, title, date, description) VALUES ($1, $2, $3, $4)',
      [order.id, order.title, order.date, order.description],
    )
  }
  for (const product of baselineProducts) {
    await client.query(
      `INSERT INTO products (
      id, serial_number, is_new, photo, title, type, specification,
      guarantee_start, guarantee_end, usd_minor, uah_minor, default_currency, order_id, date
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)`,
      [
        product.id,
        product.serialNumber,
        Boolean(product.isNew),
        product.photo,
        product.title,
        product.type,
        product.specification,
        product.guarantee.start,
        product.guarantee.end,
        product.price[0].minor,
        product.price[1].minor,
        product.price.find((price) => price.isDefault)?.symbol,
        product.order,
        product.date,
      ],
    )
  }
  await client.query(
    `INSERT INTO demo_state(id, baseline_version) VALUES (true, $1)
    ON CONFLICT (id) DO UPDATE SET baseline_version = EXCLUDED.baseline_version, initialized_at = now()`,
    [baselineVersion],
  )
}

/** Seed only a fresh domain; never recreate deletions on subsequent calls.
 * @param {import('pg').Pool} database
 */
export async function seedDemo(database) {
  return transaction(database, async (client) => {
    await lockInventory(client)
    const initialized = await client.query('SELECT 1 FROM demo_state')
    if (initialized.rowCount) return false
    const existing = await client.query(
      'SELECT 1 FROM orders UNION ALL SELECT 1 FROM products LIMIT 1',
    )
    if (existing.rowCount)
      throw new Error('Refusing to seed nonempty inventory')
    await insertBaseline(client)
    return true
  })
}

/** Server-only primitive, deliberately not exposed by an endpoint or reset CLI.
 * Stage 3 must require authentication and confirmation before calling this.
 * @param {import('pg').Pool} database
 */
export async function resetDemo(database) {
  return transaction(database, async (client) => {
    await lockInventory(client)
    await client.query('DELETE FROM orders')
    await insertBaseline(client)
  })
}

/** Lock before any row locks. Conflicts with ordinary INSERT/UPDATE/DELETE too,
 * so reset cannot interleave partial data with deletion from any connection.
 * @param {import('pg').PoolClient} client
 */
async function lockInventory(client) {
  await client.query(
    'LOCK TABLE orders, products, demo_state IN SHARE ROW EXCLUSIVE MODE',
  )
}
