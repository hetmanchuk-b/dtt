import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { migrate } from '../server/database/migrate.mjs'
import { seedDemo, resetDemo } from '../server/database/demo.mjs'
import {
  deleteOrder,
  readOrders,
  readProducts,
  moneyValue,
} from '../server/database/inventory.mjs'
import { baselineProducts } from '../server/database/baseline.mjs'
import { transaction } from '../server/database/client.mjs'

// Explicit opt-in only. Every destructive operation is confined to a new schema.
if (!process.env.TEST_DATABASE_URL) {
  console.error(
    'Set TEST_DATABASE_URL to a local/isolated PostgreSQL database (never the public demo).',
  )
  process.exit(1)
}
const schema = `stage2_${randomUUID().replaceAll('-', '')}`
const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL })
// pg gives URL options precedence over Pool options. Override in the URL itself.
const isolatedUrl = new URL(process.env.TEST_DATABASE_URL)
isolatedUrl.searchParams.set(
  'options',
  `-c search_path=${schema} -c timezone=Pacific/Honolulu`,
)
const options = { connectionString: isolatedUrl.href, max: 5 }
async function assertIsolation(database) {
  const { rows } = await database.query('SELECT current_schema() AS schema')
  assert.equal(
    rows[0].schema,
    schema,
    'Refusing to operate outside the isolated schema',
  )
}
let db
try {
  await admin.query(`CREATE SCHEMA ${schema}`)
  db = new pg.Pool(options)
  await assertIsolation(db)
  const migrationRuns = await Promise.all([migrate(db), migrate(db)])
  assert.deepEqual(migrationRuns.flat(), [
    '001_inventory.sql',
    '002_auth_sessions.sql',
  ])
  assert.deepEqual(await migrate(db), [])
  const migrationRecord = (
    await db.query('SELECT * FROM schema_migrations ORDER BY name')
  ).rows[0]
  await db.query(
    "UPDATE schema_migrations SET checksum = 'tampered' WHERE name = $1",
    [migrationRecord.name],
  )
  await assert.rejects(migrate(db))
  await db.query('UPDATE schema_migrations SET checksum = $1 WHERE name = $2', [
    migrationRecord.checksum,
    migrationRecord.name,
  ])
  const seedRuns = await Promise.all([seedDemo(db), seedDemo(db)])
  assert.deepEqual(seedRuns.sort(), [false, true])
  assert.equal(await seedDemo(db), false)
  await db.query('DELETE FROM demo_state')
  await assert.rejects(seedDemo(db), 'Refuse nonempty unmarked inventory')
  await db.query('INSERT INTO demo_state(baseline_version) VALUES (1)')
  const original = {
    orders: await readOrders(db),
    products: await readProducts(db),
  }
  assert.equal(original.orders.length, 6)
  assert.equal(original.products.length, 20)
  assert.equal(new Set(original.products.map((p) => p.type)).size, 3)
  assert.equal(original.orders.filter((o) => o.productCount === 0).length, 1)
  assert.deepEqual(original.orders[5].totals, { USD: '0.00', UAH: '0.00' })
  for (const order of original.orders) {
    const products = baselineProducts.filter((p) => p.order === order.id)
    assert.equal(order.productCount, products.length)
    for (const [index, currency] of ['USD', 'UAH'].entries()) {
      const sum = products.reduce(
        (total, p) => total + BigInt(p.price[index].minor),
        0n,
      )
      assert.equal(order.totals[currency], moneyValue(String(sum)))
    }
  }
  const first = original.products[0]
  assert.equal(first.guarantee.start, '2024-01-01')
  assert.equal(first.date, '2017-06-29T12:09:33.000Z')
  assert.equal(first.order, 1)
  assert.equal(typeof first.price[0].value, 'string')
  JSON.stringify(original) // No BigInt leaks into JSON.

  for (const statement of [
    'UPDATE products SET order_id = 999 WHERE id = 1',
    'UPDATE products SET order_id = NULL WHERE id = 1',
    "UPDATE products SET guarantee_end = '2000-01-01' WHERE id = 1",
    'UPDATE products SET usd_minor = -1 WHERE id = 1',
    "UPDATE products SET default_currency = 'EUR' WHERE id = 1",
  ])
    await assert.rejects(db.query(statement))

  // Verify sums beyond both JS safe integers and the bigint column maximum.
  await db.query(
    "UPDATE products SET usd_minor = '9223372036854775807' WHERE order_id = 1",
  )
  assert.equal((await readOrders(db))[0].totals.USD, '368934881474191032.28')
  await resetDemo(db)
  assert.deepEqual(
    { orders: await readOrders(db), products: await readProducts(db) },
    original,
  )

  await assert.rejects(
    transaction(db, async (client) => {
      await client.query('DELETE FROM orders WHERE id = 1')
      throw new Error('rollback proof')
    }),
  )
  assert.deepEqual(await readProducts(db), original.products)
  assert.equal(await deleteOrder(db, 1), true)
  assert.equal(await deleteOrder(db, 1), false)
  assert.equal((await readProducts(db)).length, 16)
  assert.equal(await seedDemo(db), false)
  await db.end()
  db = new pg.Pool(options)
  await assertIsolation(db)
  assert.equal(
    (await readOrders(db)).length,
    5,
    'Reconnect must preserve mutation',
  )
  assert.equal((await readProducts(db)).length, 16)

  // Force reset to fail after DELETE and some inserts: old inventory must survive.
  const beforeFailure = {
    orders: await readOrders(db),
    products: await readProducts(db),
  }
  await db.query(`CREATE FUNCTION reject_seed() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN IF NEW.id = 2 THEN RAISE EXCEPTION 'test failure'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER reject_seed BEFORE INSERT ON products FOR EACH ROW EXECUTE FUNCTION reject_seed()`)
  await assert.rejects(resetDemo(db))
  assert.deepEqual(
    { orders: await readOrders(db), products: await readProducts(db) },
    beforeFailure,
  )
  await db.query(
    'DROP TRIGGER reject_seed ON products; DROP FUNCTION reject_seed()',
  )

  // An open DELETE blocks reset; readers cannot see the partial baseline.
  const deleting = await db.connect()
  try {
    await deleting.query('BEGIN')
    await deleting.query('DELETE FROM orders WHERE id = 2')
    let finished = false
    const resetting = resetDemo(db).then(() => {
      finished = true
    })
    await new Promise((resolve) => setTimeout(resolve, 100))
    assert.equal(finished, false)
    assert.deepEqual(await readProducts(db), beforeFailure.products)
    await deleting.query('COMMIT')
    await resetting
  } finally {
    await deleting.query('ROLLBACK')
    deleting.release()
  }
  assert.deepEqual(
    { orders: await readOrders(db), products: await readProducts(db) },
    original,
  )
  await Promise.all([resetDemo(db), deleteOrder(db, 3)])
  const remaining = await readProducts(db)
  assert.ok([16, 20].includes(remaining.length))
  assert.equal(
    remaining.some((p) => p.order === 3),
    remaining.length === 20,
  )
  await resetDemo(db)
  await db.query('DELETE FROM orders')
  assert.equal(
    await seedDemo(db),
    false,
    'An intentionally empty database stays empty',
  )
  assert.equal((await readProducts(db)).length, 0)
  await resetDemo(db)
  assert.deepEqual(
    { orders: await readOrders(db), products: await readProducts(db) },
    original,
  )
  console.log(
    'Stage 2 database checks passed (isolated schema; migration, seed, exact totals, constraints, cascade, rollback, concurrency, reconnect)',
  )
} catch {
  console.error(
    'Stage 2 database checks failed (details suppressed to protect connection data)',
  )
  process.exitCode = 1
} finally {
  await db?.end()
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
  await admin.end()
}
