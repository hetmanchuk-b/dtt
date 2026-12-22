import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { migrate } from '../server/database/migrate.mjs'
import { seedDemo, resetDemo } from '../server/database/demo.mjs'
import {
  createOrder,
  createProduct,
  deleteOrder,
  deleteProduct,
  readOrders,
  readOrder,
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
const testUrl = new URL(process.env.TEST_DATABASE_URL)
if (!['localhost', '127.0.0.1', '[::1]'].includes(testUrl.hostname)) {
  console.error('Refusing destructive checks on a non-loopback database host.')
  process.exit(1)
}
const schema = `stage2_${randomUUID().replaceAll('-', '')}`
const admin = new pg.Pool({ connectionString: testUrl.href })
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
// Reconstruct the immutable 004 schema for upgrade regressions only.
async function restoreIntegerSerial(client) {
  await client.query(
    'ALTER TABLE products DROP CONSTRAINT products_serial_number_check',
  )
  await client.query(
    'ALTER TABLE products ALTER COLUMN serial_number TYPE integer USING serial_number::integer',
  )
  await client.query(
    'ALTER TABLE products ADD CONSTRAINT products_serial_number_check CHECK (serial_number >= 0)',
  )
  await client.query(
    "DELETE FROM schema_migrations WHERE name = '005_product_serial_text.sql'",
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
    '004_product_creation.sql',
    '005_product_serial_text.sql',
  ])
  assert.equal(
    (await db.query('SELECT last_value FROM products_id_seq')).rows[0]
      .last_value,
    '20',
    'Fresh migration reserves all baseline product IDs',
  )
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
  assert.deepEqual(
    original.products.map((product) => product.serialNumber),
    baselineProducts.map((product) => product.serialNumber),
  )
  JSON.stringify(original) // No BigInt leaks into JSON.

  for (const statement of [
    'UPDATE products SET order_id = 999 WHERE id = 1',
    'UPDATE products SET order_id = NULL WHERE id = 1',
    "UPDATE products SET guarantee_end = '2000-01-01' WHERE id = 1",
    'UPDATE products SET usd_minor = -1 WHERE id = 1',
    "UPDATE products SET default_currency = 'EUR' WHERE id = 1",
  ])
    await assert.rejects(db.query(statement))

  // Upgrade an actual 004 integer column, including zero/max serials and a
  // preexisting non-baseline ID. Preserve every field, relation and sequence.
  await transaction(db, async (client) => {
    await restoreIntegerSerial(client)
    await client.query('UPDATE products SET serial_number = 0 WHERE id = 1')
    await client.query(
      'UPDATE products SET serial_number = 2147483647 WHERE id = 2',
    )
    await client.query(`INSERT INTO products SELECT 1000, serial_number, is_new,
      photo, title, type, specification, guarantee_start, guarantee_end,
      usd_minor, uah_minor, default_currency, order_id, date FROM products WHERE id = 2`)
  })
  const legacyProducts = (
    await db.query(
      'SELECT p.*, serial_number::text AS serial_number FROM products p ORDER BY id',
    )
  ).rows
  const legacyOrders = await readOrders(db)
  const legacyState = (await db.query('SELECT * FROM demo_state')).rows
  const legacySequence = (await db.query('SELECT * FROM products_id_seq')).rows
  assert.equal(
    (
      await db.query(
        `SELECT data_type FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'products' AND column_name = 'serial_number'`,
      )
    ).rows[0].data_type,
    'integer',
  )
  assert.deepEqual((await Promise.all([migrate(db), migrate(db)])).flat(), [
    '005_product_serial_text.sql',
  ])
  assert.deepEqual(await migrate(db), [])
  assert.equal(
    (
      await db.query(
        `SELECT data_type FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'products' AND column_name = 'serial_number'`,
      )
    ).rows[0].data_type,
    'text',
  )
  assert.deepEqual(
    (await db.query('SELECT * FROM products ORDER BY id')).rows,
    legacyProducts,
  )
  assert.deepEqual(await readOrders(db), legacyOrders)
  assert.deepEqual(
    (await db.query('SELECT * FROM demo_state')).rows,
    legacyState,
  )
  assert.deepEqual(
    (await db.query('SELECT * FROM products_id_seq')).rows,
    legacySequence,
  )
  assert.equal((await readProduct(db, 1)).serialNumber, '0')
  assert.equal((await readProduct(db, 2)).serialNumber, '2147483647')
  const unicodeSerial = `${'💻'.repeat(127)}A`
  await db.query('UPDATE products SET serial_number = $1 WHERE id = 1', [
    unicodeSerial,
  ])
  assert.equal((await readProduct(db, 1)).serialNumber, unicodeSerial)
  for (const serial of ['', 'x'.repeat(256), '💻'.repeat(128)])
    await assert.rejects(
      db.query('UPDATE products SET serial_number = $1 WHERE id = 1', [serial]),
    )
  await resetDemo(db)
  assert.deepEqual(await readProducts(db), original.products)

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
    await restoreIntegerSerial(client)
    await client.query('ALTER TABLE orders ALTER COLUMN id DROP DEFAULT')
    await client.query('DROP SEQUENCE orders_id_seq')
    await client.query('ALTER TABLE products ALTER COLUMN id DROP DEFAULT')
    await client.query('DROP SEQUENCE products_id_seq')
    await client.query(
      "DELETE FROM schema_migrations WHERE name IN ('003_order_creation.sql', '004_product_creation.sql')",
    )
    await client.query(
      "INSERT INTO orders(id, title, date, description) VALUES (1000, 'Legacy order', '2028-01-01T00:00:00Z', '')",
    )
  })
  assert.deepEqual(await migrate(db), [
    '003_order_creation.sql',
    '004_product_creation.sql',
    '005_product_serial_text.sql',
  ])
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

  // Upgrade an explicit-ID inventory without changing old products or reusing IDs.
  await transaction(db, async (client) => {
    await restoreIntegerSerial(client)
    await client.query('ALTER TABLE products ALTER COLUMN id DROP DEFAULT')
    await client.query('DROP SEQUENCE products_id_seq')
    await client.query(
      "DELETE FROM schema_migrations WHERE name = '004_product_creation.sql'",
    )
    await client.query(`INSERT INTO products SELECT 1000, serial_number, is_new,
      photo, title, type, specification, guarantee_start, guarantee_end,
      usd_minor, uah_minor, default_currency, order_id, date FROM products WHERE id = 1`)
  })
  assert.deepEqual(await migrate(db), [
    '004_product_creation.sql',
    '005_product_serial_text.sql',
  ])
  const productBody = {
    title: '  New product 💻  ',
    type: 'Monitors',
    serialNumber: '2147483647',
    isNew: 1,
    guarantee: { start: '0001-01-01', end: '9999-12-31' },
    price: { USD: '92233720368547758.07', UAH: '0.01' },
  }
  const upgradedProduct = await createProduct(db, 6, productBody)
  assert.ok(upgradedProduct.product.id > 1000)
  assert.deepEqual((await readProducts(db)).slice(0, 20), original.products)
  await resetDemo(db)

  const detailTotals = (products) =>
    Object.fromEntries(
      ['USD', 'UAH'].map((currency, index) => [
        currency,
        moneyValue(
          String(
            products.reduce(
              (sum, product) =>
                sum + BigInt(product.price[index].value.replace('.', '')),
              0n,
            ),
          ),
        ),
      ]),
    )
  const assertCreation = (result) => {
    const { product, order } = result
    assert.ok(product.id > 20 && product.id <= 2147483647)
    assert.equal(product.title, productBody.title.trim())
    assert.equal(product.serialNumber, productBody.serialNumber)
    assert.equal(product.type, productBody.type)
    assert.equal(product.isNew, productBody.isNew)
    assert.equal(product.photo, '/images/product-placeholder.svg')
    assert.equal(product.specification, '')
    assert.deepEqual(product.guarantee, productBody.guarantee)
    assert.deepEqual(product.price, [
      { value: productBody.price.USD, symbol: 'USD', isDefault: 1 },
      { value: '0.01', symbol: 'UAH', isDefault: 0 },
    ])
    assert.ok(Math.abs(Date.parse(product.date) - Date.now()) < 30000)
    assert.equal(product.order, order.id)
    assert.equal(product.orderTitle, order.title)
    assert.deepEqual(
      order.products.find((row) => row.id === product.id),
      product,
    )
    assert.ok(order.products.every((row) => row.order === order.id))
    assert.equal(order.productCount, order.products.length)
    assert.deepEqual(order.totals, detailTotals(order.products))
    JSON.stringify(result)
  }
  // Parent serialization yields complete authoritative snapshots, including totals
  // greater than bigint and JS safe integer, without losing independent UAH cents.
  const added = await Promise.all(
    Array.from({ length: 4 }, () => createProduct(db, 6, productBody)),
  )
  assert.equal(new Set(added.map(({ product }) => product.id)).size, 4)
  assert.deepEqual(
    added.map(({ order }) => order.productCount).sort(),
    [1, 2, 3, 4],
  )
  added.forEach(assertCreation)
  assert.deepEqual((await readOrder(db, 6)).totals, {
    USD: '368934881474191032.28',
    UAH: '0.04',
  })
  await db.end()
  db = new pg.Pool(options)
  await assertIsolation(db)
  assert.equal(
    (await readProducts(db)).length,
    24,
    'Created products survive reconnect',
  )
  assert.equal(await createProduct(db, 2147483647, productBody), null)
  for (const id of [0, -1, 1.5, 2147483648, NaN])
    await assert.rejects(createProduct(db, id, productBody))
  for (const body of [
    { ...productBody, order: 1 },
    ...[
      0,
      1,
      -1,
      2147483648,
      null,
      true,
      [],
      {},
      '',
      ' \n\t ',
      'x'.repeat(256),
      '💻'.repeat(128),
      '\u0000',
      '\uD800',
      '\uDC00',
    ].map((serialNumber) => ({ ...productBody, serialNumber })),
    { ...productBody, guarantee: { start: '1900-02-29', end: '2000-01-01' } },
    { ...productBody, price: { USD: '92233720368547758.08', UAH: '0' } },
  ])
    await assert.rejects(createProduct(db, 6, body))
  await resetDemo(db)
  const afterProductReset = await createProduct(db, 6, productBody)
  assert.ok(
    afterProductReset.product.id >
      Math.max(...added.map(({ product }) => product.id)),
  )
  await resetDemo(db)
  await db.query(`CREATE FUNCTION reject_product_insert() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'private-product-diagnostic'; END $$;
    CREATE TRIGGER reject_product_insert AFTER INSERT ON products FOR EACH ROW EXECUTE FUNCTION reject_product_insert()`)
  await assert.rejects(createProduct(db, 6, productBody))
  assert.deepEqual(
    { orders: await readOrders(db), products: await readProducts(db) },
    original,
  )
  await db.query(
    'DROP TRIGGER reject_product_insert ON products; DROP FUNCTION reject_product_insert()',
  )

  // Creation waits for the parent before inserting. A committed parent deletion
  // returns missing, not an FK error. Parent locking must never perform UPDATE.
  await db.query(`CREATE FUNCTION reject_creation_parent_update() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'unexpected parent update'; END $$;
    CREATE TRIGGER reject_creation_parent_update BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION reject_creation_parent_update()`)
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
      pending = createProduct(db, 1, productBody)
      const deadline = Date.now() + 5000
      while (
        !(
          await db.query(
            'SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))',
            [pid],
          )
        ).rowCount
      ) {
        assert.ok(Date.now() < deadline, 'Creation must wait for parent')
        await new Promise((resolve) => setTimeout(resolve, 20))
      }
      if (!cascade)
        await db.query(
          'SELECT id FROM products WHERE order_id = 1 FOR UPDATE NOWAIT',
        )
      assert.deepEqual(await readProducts(db), original.products)
      await blocker.query('COMMIT')
      const result = await pending
      if (cascade) assert.equal(result, null)
      else assertCreation(result)
    } finally {
      await blocker.query('ROLLBACK')
      blocker.release()
      await pending
    }
    await resetDemo(db)
  }
  await db.query(
    'DROP TRIGGER reject_creation_parent_update ON orders; DROP FUNCTION reject_creation_parent_update()',
  )

  for (let attempt = 0; attempt < 3; attempt++) {
    const [created] = await Promise.all([
      createProduct(db, 1, productBody),
      deleteProduct(db, 1),
    ])
    assertCreation(created)
    const expected = [
      ...original.products.filter((row) => row.id !== 1 && row.order === 1),
      created.product,
    ]
    const detail = await readOrder(db, 1)
    assert.deepEqual(detail.products, expected)
    assert.deepEqual(detail.totals, detailTotals(expected))
    await resetDemo(db)
    const [racing] = await Promise.all([
      createProduct(db, 1, productBody),
      deleteOrder(db, 1),
    ])
    if (racing) assertCreation(racing)
    assert.equal(await readOrder(db, 1), null)
    assert.ok((await readProducts(db)).every((row) => row.order !== 1))
    await resetDemo(db)
    const [restored] = await Promise.all([
      createProduct(db, 1, productBody),
      resetDemo(db),
    ])
    assertCreation(restored)
    const products = await readProducts(db)
    assert.deepEqual(
      products,
      products.length === 20
        ? original.products
        : [...original.products, restored.product],
    )
    const restoredDetail = await readOrder(db, 1)
    assert.deepEqual(
      restoredDetail.totals,
      detailTotals(restoredDetail.products),
    )
    await resetDemo(db)
  }
  // Type choices are fixed, not derived from the current (possibly empty) data.
  await db.query('DELETE FROM orders')
  const emptyOwner = await createOrder(db, {
    title: 'Empty inventory',
    date: '2028-01-01',
  })
  for (const [index, type] of ['Monitors', 'Laptops', 'Keyboards'].entries()) {
    const result = await createProduct(db, emptyOwner.id, {
      ...productBody,
      type,
      serialNumber: '0',
      isNew: 0,
      guarantee: { start: '0099-12-31', end: '0400-02-29' },
      price: { USD: '1.2', UAH: '0' },
    })
    assert.equal(result.order.productCount, index + 1)
    assert.equal(result.product.type, type)
    assert.equal(result.product.isNew, 0)
    assert.equal(result.product.serialNumber, '0')
    assert.deepEqual(result.product.guarantee, {
      start: '0099-12-31',
      end: '0400-02-29',
    })
    assert.deepEqual(result.order.totals, {
      USD: moneyValue(String((index + 1) * 120)),
      UAH: '0.00',
    })
  }
  await resetDemo(db)
  assert.deepEqual(
    { orders: await readOrders(db), products: await readProducts(db) },
    original,
  )

  // String serials round-trip unchanged in every product/list/order DTO.
  for (const serialNumber of [
    'ABC',
    'SN-001-A',
    '00001234',
    '0',
    '2147483648',
    '90071992547409931234567890',
    '9'.repeat(255),
    ' \t\nSN  001-A\u00a0 ',
    '💻'.repeat(127) + 'A',
  ]) {
    const result = await createProduct(db, 6, { ...productBody, serialNumber })
    const expected = serialNumber.trim()
    assert.equal(result.product.serialNumber, expected)
    assert.equal(
      result.order.products.find((product) => product.id === result.product.id)
        .serialNumber,
      expected,
    )
    assert.deepEqual(await readProduct(db, result.product.id), result.product)
    assert.deepEqual(
      (await readProducts(db)).find(
        (product) => product.id === result.product.id,
      ),
      result.product,
    )
    assert.deepEqual(
      (await readProducts(db, { type: 'Monitors' })).find(
        (product) => product.id === result.product.id,
      ),
      result.product,
    )
    assert.deepEqual(
      (await readOrder(db, 6)).products.find(
        (product) => product.id === result.product.id,
      ),
      result.product,
    )
  }
  await resetDemo(db)
  assert.deepEqual(await readProducts(db), original.products)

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
    'Database checks passed (isolated schema; migration/legacy 004 string-serial preservation/idempotence, string-serial DTO round trips/strict validation/reset, legacy IDs, seed, concurrent order/product creation, UTC dates/calendar warranties, strict inputs/exact bigint money, full snapshots, monotonic IDs/reset/rollback, parent-first locks, product/order deletion/reset races, empty inventory types, reconnect)',
  )
} catch (error) {
  const location =
    error instanceof Error
      ? error.stack?.match(/check-database\.mjs:\d+:\d+/)?.[0]
      : null
  console.error(
    `Database checks failed${location ? ` near ${location}` : ''} (details suppressed to protect connection data)`,
  )
  process.exitCode = 1
} finally {
  await db?.end()
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
  await admin.end()
}
