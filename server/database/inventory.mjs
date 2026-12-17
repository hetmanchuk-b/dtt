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

/** @param {import('pg').Pool} database */
export async function readOrders(database) {
  const { rows } =
    await database.query(`SELECT o.*, t.product_count, t.usd_minor, t.uah_minor
    FROM orders o JOIN order_totals t USING(id) ORDER BY o.id`)
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    date: row.date.toISOString(),
    description: row.description,
    productCount: row.product_count,
    totals: { USD: moneyValue(row.usd_minor), UAH: moneyValue(row.uah_minor) },
  }))
}

/** @param {import('pg').Pool} database */
export async function readProducts(database) {
  // Cast calendar dates to text: pg must not turn them into local-midnight instants.
  const { rows } =
    await database.query(`SELECT *, guarantee_start::text AS start_date,
    guarantee_end::text AS end_date FROM products ORDER BY id`)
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
    date: row.date.toISOString(),
  }))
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
