import { transaction } from './client.mjs'

/** Exact decimal JSON text; never coerce prices or totals to Number.
 * @param {string} minor
 */
export function moneyValue(minor) {
  if (!/^\d+$/.test(minor))
    throw new Error('Expected nonnegative integer minor units')
  const value = BigInt(minor)
  return `${value / 100n}.${String(value % 100n).padStart(2, '0')}`
}

/** @param {import('pg').Pool | import('pg').PoolClient} database
 * @param {number | null} [id]
 */
export async function readOrders(database, id = null) {
  const { rows } = await database.query(
    `SELECT o.*, t.product_count, t.usd_minor, t.uah_minor
    FROM orders o JOIN order_totals t USING(id)
    WHERE ($1::integer IS NULL OR o.id = $1) ORDER BY o.id`,
    [id],
  )
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    date: row.date.toISOString(),
    description: row.description,
    productCount: row.product_count,
    totals: { USD: moneyValue(row.usd_minor), UAH: moneyValue(row.uah_minor) },
  }))
}

/** @param {import('pg').Pool | import('pg').PoolClient} database
 * @param {{ type?: string, order?: number }} [filter]
 */
export async function readProducts(database, filter = {}) {
  // Cast calendar dates to text: pg must not turn them into local-midnight instants.
  const { rows } = await database.query(
    `SELECT p.*, o.title AS order_title, guarantee_start::text AS start_date,
    guarantee_end::text AS end_date FROM products p JOIN orders o ON o.id = p.order_id
    WHERE ($1::text IS NULL OR p.type = $1) AND ($2::integer IS NULL OR p.order_id = $2)
    ORDER BY p.id`,
    [filter.type ?? null, filter.order ?? null],
  )
  return rows.map((row) => ({
    id: row.id,
    serialNumber: row.serial_number,
    isNew: Number(row.is_new),
    photo: row.photo,
    title: row.title,
    type: row.type,
    specification: row.specification,
    guarantee: { start: row.start_date, end: row.end_date },
    price: [
      {
        value: moneyValue(row.usd_minor),
        symbol: 'USD',
        isDefault: Number(row.default_currency === 'USD'),
      },
      {
        value: moneyValue(row.uah_minor),
        symbol: 'UAH',
        isDefault: Number(row.default_currency === 'UAH'),
      },
    ],
    order: row.order_id,
    orderTitle: row.order_title,
    date: row.date.toISOString(),
  }))
}

/** Consistent detail snapshot even if reset/delete commits between the two reads.
 * @param {import('pg').Pool} database
 * @param {number} id
 */
export async function readOrder(database, id) {
  return transaction(database, async (client) => {
    await client.query(
      'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY',
    )
    const [order] = await readOrders(client, id)
    if (!order) return null
    return { ...order, products: await readProducts(client, { order: id }) }
  })
}

/** Required FK performs the cascade in the same transaction.
 * @param {import('pg').Pool} database
 * @param {number} id
 */
export async function deleteOrder(database, id) {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Invalid order id')
  return transaction(database, async (client) => {
    const result = await client.query('DELETE FROM orders WHERE id = $1', [id])
    return result.rowCount === 1
  })
}
