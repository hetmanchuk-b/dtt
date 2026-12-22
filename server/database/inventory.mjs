import { transaction } from './client.mjs'
import { parseOrderCreation } from '../../shared/order-creation.mjs'
import { parseProductCreation } from '../../shared/product-creation.mjs'
import { placeholderPhoto } from '../../shared/product-photo.mjs'

/** Parent-first locking matches product deletion and reset. All response reads
 * use this transaction, not readOrder's separate read-only transaction.
 * @param {import('pg').Pool} database
 * @param {number} orderId
 * @param {unknown} body
 */
export async function createProduct(database, orderId, body) {
  if (!Number.isSafeInteger(orderId) || orderId <= 0 || orderId > 2147483647)
    throw new Error('Invalid order id')
  const input = parseProductCreation(body)
  if (!input) throw new Error('Invalid product creation')
  return transaction(database, async (client) => {
    await client.query('LOCK TABLE orders IN ROW EXCLUSIVE MODE')
    const parent = await client.query(
      'SELECT id FROM orders WHERE id = $1 FOR UPDATE',
      [orderId],
    )
    if (!parent.rowCount) return null
    const { rows } = await client.query(
      `INSERT INTO products (
        serial_number, is_new, photo, title, type, specification,
        guarantee_start, guarantee_end, usd_minor, uah_minor,
        default_currency, order_id, date
      ) VALUES ($1, $2, $3, $4, $5, '', $6, $7, $8, $9, 'USD', $10, now())
      RETURNING id`,
      [
        input.serialNumber,
        Boolean(input.isNew),
        placeholderPhoto,
        input.title,
        input.type,
        input.guarantee.start,
        input.guarantee.end,
        input.minor.USD,
        input.minor.UAH,
        orderId,
      ],
    )
    const [summary] = await readOrders(client, orderId)
    const products = await readProducts(client, { order: orderId })
    const product = products.find((item) => item.id === rows[0].id)
    if (!product) throw new Error('Created product missing')
    return { product, order: { ...summary, products } }
  })
}

/** Insert and read the empty summary before any other mutation can see the row.
 * @param {import('pg').Pool} database
 * @param {unknown} body
 */
export async function createOrder(database, body) {
  const input = parseOrderCreation(body)
  if (!input) throw new Error('Invalid order creation')
  return transaction(database, async (client) => {
    const { rows } = await client.query(
      'INSERT INTO orders(title, date, description) VALUES ($1, $2, $3) RETURNING id',
      [input.title, input.date, input.description],
    )
    const [order] = await readOrders(client, rows[0].id)
    return order
  })
}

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
 * @param {{ type?: string, order?: number, id?: number }} [filter]
 */
export async function readProducts(database, filter = {}) {
  // Cast calendar dates to text: pg must not turn them into local-midnight instants.
  const { rows } = await database.query(
    `SELECT p.*, o.title AS order_title, guarantee_start::text AS start_date,
    guarantee_end::text AS end_date FROM products p JOIN orders o ON o.id = p.order_id
    WHERE ($1::text IS NULL OR p.type = $1) AND ($2::integer IS NULL OR p.order_id = $2)
    AND ($3::integer IS NULL OR p.id = $3)
    ORDER BY p.id`,
    [filter.type ?? null, filter.order ?? null, filter.id ?? null],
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

/** @param {import('pg').Pool | import('pg').PoolClient} database
 * @param {number} id
 */
export async function readProduct(database, id) {
  const [product] = await readProducts(database, { id })
  return product ?? null
}

/** Delete only the product and return its parent's committed summary.
 * @param {import('pg').Pool} database
 * @param {number} id
 */
export async function deleteProduct(database, id) {
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647)
    throw new Error('Invalid product id')
  return transaction(database, async (client) => {
    // Match order deletion's table lock before row locks: otherwise reset could
    // hold its table locks while waiting for our parent row, blocking our DELETE.
    await client.query('LOCK TABLE orders IN ROW EXCLUSIVE MODE')
    const parent = await client.query(
      `SELECT id FROM orders
      WHERE id = (SELECT order_id FROM products WHERE id = $1) FOR UPDATE`,
      [id],
    )
    if (!parent.rowCount) return null
    const orderId = parent.rows[0].id
    const deleted = await client.query(
      'DELETE FROM products WHERE id = $1 AND order_id = $2',
      [id, orderId],
    )
    if (!deleted.rowCount) return null
    const [order] = await readOrders(client, orderId)
    return order
  })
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
