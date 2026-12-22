import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { migrate } from '../server/database/migrate.mjs'
import { seedDemo, resetDemo } from '../server/database/demo.mjs'
import {
  createOrder,
  deleteOrder,
  deleteProduct,
  readOrders,
  readProduct,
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
    '003_order_creation.sql',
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

  // Simulate an upgrade from the explicit-ID schema, including a preexisting
  // non-baseline ID. The new sequence starts above it without altering old rows.
  await transaction(db, async (client) => {
    await client.query('ALTER TABLE orders ALTER COLUMN id DROP DEFAULT')
    await client.query('DROP SEQUENCE orders_id_seq')
    await client.query(
      "DELETE FROM schema_migrations WHERE name = '003_order_creation.sql'",
    )
    await client.query(
      "INSERT INTO orders(id, title, date, description) VALUES (1000, 'Legacy order', '2028-01-01T00:00:00Z', '')",
    )
  })
  assert.deepEqual(await migrate(db), ['003_order_creation.sql'])
  const upgraded = await createOrder(db, {
    title: 'After upgrade',
    date: '2028-01-01',
  })
  assert.ok(upgraded.id > 1000)
  assert.deepEqual((await readOrders(db)).slice(0, 6), original.orders)
  await resetDemo(db)

  // Concurrent creation generates unique IDs, exact empty summaries and UTC days
  // even with a non-UTC database timezone. Reset never rewinds generated IDs.
  const created = await Promise.all(
    ['0001-01-01', '0099-12-31', '2000-02-29', '9999-12-31'].map((date) =>
      createOrder(db, {
        title: '  New order  ',
        description: '  Details  ',
        date,
      }),
    ),
  )
  assert.equal(new Set(created.map((order) => order.id)).size, created.length)
  for (const [index, order] of created.entries()) {
    assert.ok(order.id > 6 && order.id <= 2147483647)
    assert.deepEqual(order, {
      id: order.id,
      title: 'New order',
      description: 'Details',
      date:
        ['0001-01-01', '0099-12-31', '2000-02-29', '9999-12-31'][index] +
        'T00:00:00.000Z',
      productCount: 0,
      totals: { USD: '0.00', UAH: '0.00' },
    })
  }
  assert.deepEqual(await readProducts(db), original.products)
  assert.deepEqual((await readOrders(db)).slice(0, 6), original.orders)
  for (const body of [
    { title: ' ', date: '2028-01-01' },
    { title: 'Title', date: '1900-02-29' },
    { title: 'Title', date: '2028-01-01', id: 123 },
  ])
    await assert.rejects(createOrder(db, body))
  await db.end()
  db = new pg.Pool(options)
  await assertIsolation(db)
  assert.equal(
    (await readOrders(db)).length,
    10,
    'Created orders survive reconnect',
  )
  await resetDemo(db)
  const next = await createOrder(db, {
    title: 'After reset',
    date: '2028-01-01',
  })
  assert.ok(next.id > Math.max(...created.map((order) => order.id)))
  assert.equal(next.description, '')
  await resetDemo(db)
  await db.query(`CREATE FUNCTION reject_order_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'private-order-diagnostic'; END $$;
    CREATE TRIGGER reject_order_insert AFTER INSERT ON orders FOR EACH ROW EXECUTE FUNCTION reject_order_insert()`)
  await assert.rejects(createOrder(db, { title: 'Fails', date: '2028-01-01' }))
  assert.deepEqual(await readOrders(db), original.orders)
  await db.query(
    'DROP TRIGGER reject_order_insert ON orders; DROP FUNCTION reject_order_insert()',
  )
  // Creation and reset serialize; either a complete baseline or baseline plus
  // the complete new empty order is visible after both have committed.
  for (let attempt = 0; attempt < 3; attempt++) {
    const [, order] = await Promise.all([
      resetDemo(db),
      createOrder(db, { title: 'Concurrent', date: '2028-01-01' }),
    ])
    const orders = await readOrders(db)
    assert.deepEqual(
      orders,
      orders.length === 6 ? original.orders : [...original.orders, order],
    )
    assert.deepEqual(await readProducts(db), original.products)
    await resetDemo(db)
  }

  // Product reads share the full list DTO; IDs remain canonical PostgreSQL ints.
  for (const product of original.products)
    assert.deepEqual(await readProduct(db, product.id), product)
  assert.equal(await readProduct(db, 2147483647), null)
  for (const id of [0, -1, 1.5, 2147483648, Number.NaN])
    await assert.rejects(deleteProduct(db, id))
  assert.equal(await deleteProduct(db, 2147483647), null)

  // Deletion must not UPDATE its parent, even to acquire a row lock.
  await db.query(`CREATE FUNCTION reject_parent_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'unexpected parent update'; END $$;
    CREATE TRIGGER reject_parent_update BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION reject_parent_update()`)
  const parent = original.orders[0]
  const owned = original.products.filter(
    (product) => product.order === parent.id,
  )
  const results = await Promise.all([
    deleteProduct(db, owned[0].id),
    deleteProduct(db, owned[0].id),
  ])
  assert.equal(results.filter((result) => result === null).length, 1)
  const afterFirst = owned.slice(1)
  const expectedSummary = (products) => ({
    ...parent,
    productCount: products.length,
    totals: Object.fromEntries(
      ['USD', 'UAH'].map((currency, index) => [
        currency,
        moneyValue(
          String(
            products.reduce(
              (sum, product) =>
                sum +
                BigInt(
                  baselineProducts.find((row) => row.id === product.id).price[
                    index
                  ].minor,
                ),
              0n,
            ),
          ),
        ),
      ]),
    ),
  })
  assert.deepEqual(results.find(Boolean), expectedSummary(afterFirst))
  assert.equal(await deleteProduct(db, owned[0].id), null)
  assert.equal(await readProduct(db, owned[0].id), null)
  for (const [index, product] of afterFirst.entries())
    assert.deepEqual(
      await deleteProduct(db, product.id),
      expectedSummary(afterFirst.slice(index + 1)),
    )
  assert.deepEqual(await readOrders(db), [
    { ...parent, productCount: 0, totals: { USD: '0.00', UAH: '0.00' } },
    ...original.orders.slice(1),
  ])
  assert.deepEqual(
    await readProducts(db),
    original.products.filter((product) => product.order !== parent.id),
  )
  await db.query(
    'DROP TRIGGER reject_parent_update ON orders; DROP FUNCTION reject_parent_update()',
  )
  await resetDemo(db)
  // Independently stored UAH must not follow USD; aggregate beyond bigint/JS limits.
  await db.query(
    "UPDATE products SET usd_minor = '9223372036854775807', uah_minor = 1 WHERE order_id = 1",
  )
  const largeSummary = await deleteProduct(db, owned[0].id)
  assert.deepEqual(largeSummary.totals, {
    USD: '276701161105643274.21',
    UAH: '0.03',
  })
  await resetDemo(db)

  // A locked parent blocks BEFORE the product is locked/deleted. A concurrently
  // committed cascade makes the individual deletion return missing, not a summary.
  for (const cascade of [false, true]) {
    const blocker = await db.connect()
    let pending
    try {
      await blocker.query('BEGIN')
      const pid = (await blocker.query('SELECT pg_backend_pid() AS pid'))
        .rows[0].pid
      await blocker.query(
        cascade
          ? 'DELETE FROM orders WHERE id = 1'
          : 'SELECT id FROM orders WHERE id = 1 FOR UPDATE',
      )
      pending = deleteProduct(db, owned[0].id)
      const deadline = Date.now() + 5000
      while (
        !(
          await db.query(
            'SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))',
            [pid],
          )
        ).rowCount
      ) {
        assert.ok(
          Date.now() < deadline,
          'Individual deletion must wait for parent',
        )
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      if (!cascade)
        await db.query(
          'SELECT id FROM products WHERE id = $1 FOR UPDATE NOWAIT',
          [owned[0].id],
        )
      assert.deepEqual(await readProducts(db), original.products)
      await blocker.query('COMMIT')
      assert.deepEqual(
        await pending,
        cascade ? null : expectedSummary(afterFirst),
      )
    } finally {
      await blocker.query('ROLLBACK')
      blocker.release()
      await pending
    }
    await resetDemo(db)
  }
  // Reset and individual deletion can serialize in either order, never deadlock
  // or expose a partially restored inventory / remove the parent order.
  for (let attempt = 0; attempt < 3; attempt++) {
    await Promise.all([resetDemo(db), deleteProduct(db, owned[0].id)])
    const products = await readProducts(db)
    assert.ok([19, 20].includes(products.length))
    assert.deepEqual(
      products,
      products.length === 20
        ? original.products
        : original.products.filter((product) => product.id !== owned[0].id),
    )
    assert.deepEqual(
      await readOrders(db),
      products.length === 20
        ? original.orders
        : [expectedSummary(afterFirst), ...original.orders.slice(1)],
    )
    await resetDemo(db)
  }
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
    'Database checks passed (isolated schema; migration, seed, concurrent creation/UTC dates/monotonic IDs/reset/rollback, exact totals, constraints, individual deletion/empty parent, parent-first locks, cascade/reset races, rollback, concurrency, reconnect)',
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
