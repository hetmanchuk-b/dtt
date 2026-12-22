import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import pg from 'pg'
import { io } from 'socket.io-client'
import { migrate } from '../server/database/migrate.mjs'
import { seedDemo } from '../server/database/demo.mjs'
import { baselineProducts } from '../server/database/baseline.mjs'
import { checkSignedOutSsr } from './check-ssr.mjs'
import { checkHealth } from './check-health.mjs'
import {
  signSessionToken,
  sessionCookie,
  sessionSeconds,
} from '../server/auth/tokens.mjs'

if (!process.env.TEST_DATABASE_URL) {
  console.error(
    'Set TEST_DATABASE_URL to local/isolated PostgreSQL, never the public demo. Build first.',
  )
  process.exit(1)
}
const testUrl = new URL(process.env.TEST_DATABASE_URL)
if (!['localhost', '127.0.0.1', '[::1]'].includes(testUrl.hostname)) {
  console.error('Refusing destructive checks on a non-loopback database host.')
  process.exit(1)
}
const schema = `stage3_${randomUUID().replaceAll('-', '')}`
const admin = new pg.Pool({ connectionString: testUrl.href })
const url = new URL(testUrl)
url.searchParams.set('options', `-c search_path=${schema}`)
const database = new pg.Pool({ connectionString: url.href })
const secret = randomBytes(48).toString('base64url')
const sockets = []
const counts = new Map()
let child
let step = 'setup'
let origin

async function check(label, operation) {
  step = label
  await operation()
}

async function request(
  path,
  {
    method = 'GET',
    cookie,
    body,
    rawBody,
    headers = {},
    status = 200,
    code,
  } = {},
) {
  step = `${step.split(' :: ')[0]} :: ${method} ${path}`
  const requestHeaders = new Headers()
  if (method !== 'GET') {
    requestHeaders.set('Origin', origin)
    requestHeaders.set('X-Inventory-Request', '1')
  }
  if (cookie) requestHeaders.set('Cookie', cookie)
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json')
  for (const [key, value] of Object.entries(headers)) {
    if (value === null) requestHeaders.delete(key)
    else requestHeaders.set(key, value)
  }
  const response = await fetch(`${origin}${path}`, {
    method,
    headers: requestHeaders,
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
    signal: AbortSignal.timeout(5000),
  })
  const data = await response.json()
  step += ` (HTTP ${response.status}, expected ${status}; code ${typeof data.data?.code === 'string' && /^[A-Z_]+$/.test(data.data.code) ? data.data.code : 'none'})`
  assert.equal(response.status, status)
  step += ` cache=${response.headers.get('cache-control')}`
  if (path !== '/api/health')
    assert.match(response.headers.get('cache-control'), /no-store/)
  if (code) assert.equal(data.data?.code, code)
  return {
    response,
    data,
    cookie: response.headers.getSetCookie()[0]?.split(';')[0],
  }
}

async function socketConnection(cookie, socketOrigin = origin, denied = false) {
  const socket = io(origin, {
    transports: ['websocket'],
    reconnection: false,
    timeout: 3000,
    extraHeaders: {
      Origin: socketOrigin,
      ...(cookie ? { Cookie: cookie } : {}),
    },
  })
  sockets.push(socket)
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Socket check timed out')),
      4000,
    )
    socket.on('tabs:count', (payload) => counts.set(socket, payload.count))
    socket.once('tabs:count', (payload) => {
      clearTimeout(timer)
      if (
        denied ||
        Object.keys(payload).join(',') !== 'count' ||
        !Number.isSafeInteger(payload.count) ||
        payload.count < 1
      )
        reject(new Error('Unexpected authorized count'))
      else resolve()
    })
    socket.once('connect_error', () => {
      clearTimeout(timer)
      if (denied) resolve()
      else reject(new Error('Socket authorization failed'))
    })
  })
  return socket
}

async function expectCount(socket, expected) {
  const until = Date.now() + 4000
  while (counts.get(socket) !== expected) {
    if (Date.now() >= until) throw new Error('Count did not converge')
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}

async function deadline(promise) {
  let timer
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Deadline exceeded')), 5000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

async function startProduction(appOrigin = origin) {
  child = spawn(process.execPath, ['runtime/server.mjs'], {
    cwd: process.cwd(),
    stdio: 'ignore',
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: new URL(origin).port,
      APP_ORIGIN: appOrigin,
      DATABASE_URL: url.href,
      JWT_SECRET: secret,
      NODE_ENV: 'production',
    },
  })
  let spawnFailed = false
  child.on('error', () => {
    spawnFailed = true
  })
  for (let i = 0; i < 100; i++) {
    if (spawnFailed || child.exitCode !== null)
      throw new Error('Production process failed')
    try {
      if (
        (
          await fetch(`${origin}/api/health`, {
            signal: AbortSignal.timeout(500),
          })
        ).ok
      )
        return
    } catch {
      /* Startup race only. */
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Production startup timed out')
}

async function stopProduction() {
  if (child?.pid && child.exitCode === null) {
    const exited = once(child, 'exit')
    child.kill('SIGTERM')
    try {
      await deadline(exited)
    } catch {
      child.kill('SIGKILL')
      await exited
    }
  }
}

try {
  await admin.query(`CREATE SCHEMA ${schema}`)
  assert.equal(
    (await database.query('SELECT current_schema() AS schema')).rows[0].schema,
    schema,
  )
  await migrate(database)
  await seedDemo(database)
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const port = reservation.address().port
  await new Promise((resolve) => reservation.close(resolve))
  origin = `http://127.0.0.1:${port}`
  await check('production startup', () => startProduction())
  await check('unauthenticated access and mutation origin', async () => {
    for (const path of [
      '/api/auth/session',
      '/api/orders',
      '/api/orders/1',
      '/api/products',
      '/api/products/1',
    ])
      await request(path, { status: 401, code: 'UNAUTHENTICATED' })
    await request('/api/orders', {
      method: 'POST',
      body: { title: 'Unauthorized', date: '2028-01-01' },
      status: 401,
      code: 'UNAUTHENTICATED',
    })
    await request('/api/orders/1/products', {
      method: 'POST',
      body: {},
      status: 401,
      code: 'UNAUTHENTICATED',
    })
    await request('/api/orders/1', {
      method: 'DELETE',
      status: 401,
      code: 'UNAUTHENTICATED',
    })
    await request('/api/products/1', {
      method: 'DELETE',
      status: 401,
      code: 'UNAUTHENTICATED',
    })
    await request('/api/demo/reset', {
      method: 'POST',
      body: { confirm: true },
      status: 401,
      code: 'UNAUTHENTICATED',
    })
    for (const headers of [
      { Origin: 'https://attacker.invalid' },
      { Origin: null },
      { 'X-Inventory-Request': null },
      { 'Sec-Fetch-Site': 'cross-site' },
    ]) {
      await request('/api/auth/login', {
        method: 'POST',
        body: { username: 'demo', password: 'demo-inventory-2026' },
        headers,
        status: 403,
        code: 'ORIGIN_FORBIDDEN',
      })
    }
    await request('/api/auth/login', {
      method: 'POST',
      body: { username: 'demo', password: 'wrong' },
      status: 401,
      code: 'INVALID_CREDENTIALS',
    })
    await request('/api/auth/login', {
      method: 'POST',
      body: { username: 'demo', password: {} },
      status: 400,
      code: 'INVALID_BODY',
    })
    await request('/api/auth/login', {
      method: 'POST',
      body: { username: 'demo', password: 'x'.repeat(5000) },
      status: 413,
      code: 'BODY_TOO_LARGE',
    })
  })

  let browserA, browserB
  await check('public demo login and HttpOnly cookie contract', async () => {
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { username: 'demo', password: 'demo-inventory-2026' },
    })
    browserA = login.cookie
    assert.ok(browserA.startsWith(`${sessionCookie}=`))
    const header = login.response.headers.getSetCookie()[0]
    assert.match(header, /HttpOnly/i)
    assert.match(header, /SameSite=Lax/i)
    assert.match(header, /Path=\//i)
    assert.match(header, /Max-Age=28800/i)
    assert.doesNotMatch(header, /Secure/i)
    assert.equal(login.data.token, undefined)
    assert.equal(login.data.user.username, 'demo')
    assert.ok(
      Date.parse(login.data.expiresAt) - Date.now() <= sessionSeconds * 1000,
    )
    browserB = (
      await request('/api/auth/login', {
        method: 'POST',
        body: { username: 'demo', password: 'demo-inventory-2026' },
      })
    ).cookie
    await request('/api/auth/session', { cookie: browserA })
    await request('/api/auth/session', { cookie: browserB })
    await request('/api/orders', {
      cookie: `${sessionCookie}=invalid.jwt`,
      status: 401,
      code: 'UNAUTHENTICATED',
    })
  })
  await check(
    'concurrent login rotation cannot orphan an authorized session',
    async () => {
      const previous = browserA
      const oldSocket = await socketConnection(previous)
      const oldDisconnected = once(oldSocket, 'disconnect')
      const responses = await Promise.all(
        [0, 1].map(() =>
          fetch(`${origin}/api/auth/login`, {
            method: 'POST',
            headers: {
              Origin: origin,
              'X-Inventory-Request': '1',
              'Content-Type': 'application/json',
              Cookie: previous,
            },
            body: JSON.stringify({
              username: 'demo',
              password: 'demo-inventory-2026',
            }),
            signal: AbortSignal.timeout(5000),
          }),
        ),
      )
      assert.deepEqual(
        responses.map((response) => response.status).sort(),
        [200, 409],
      )
      const winner = responses.find((response) => response.status === 200)
      const loser = responses.find((response) => response.status === 409)
      assert.equal((await loser.json()).data.code, 'LOGIN_SESSION_CHANGED')
      assert.equal(loser.headers.getSetCookie().length, 0)
      browserA = winner.headers.getSetCookie()[0].split(';')[0]
      await deadline(oldDisconnected)
      assert.equal(
        (
          await database.query(
            'SELECT count(*)::integer AS count FROM auth_sessions WHERE NOT revoked',
          )
        ).rows[0].count,
        2,
      )
      const winnerSocket = await socketConnection(browserA)
      const winnerDisconnected = once(winnerSocket, 'disconnect')
      // Stale-cookie logout must revoke the winning replacement as well.
      await request('/api/auth/logout', { method: 'POST', cookie: previous })
      await deadline(winnerDisconnected)
      await request('/api/auth/session', {
        cookie: previous,
        status: 401,
        code: 'UNAUTHENTICATED',
      })
      await request('/api/auth/session', {
        cookie: browserA,
        status: 401,
        code: 'UNAUTHENTICATED',
      })
      await request('/api/auth/session', { cookie: browserB })
      browserA = (
        await request('/api/auth/login', {
          method: 'POST',
          body: { username: 'demo', password: 'demo-inventory-2026' },
        })
      ).cookie
    },
  )

  let originalOrders, originalProducts
  await check(
    'lists, ownership, detail, filters, totals and validation',
    async () => {
      originalOrders = (await request('/api/orders', { cookie: browserA })).data
        .orders
      originalProducts = (await request('/api/products', { cookie: browserA }))
        .data.products
      assert.equal(originalOrders.length, 6)
      assert.equal(originalProducts.length, 20)
      assert.deepEqual(
        originalProducts.map((product) => product.serialNumber),
        baselineProducts.map((product) => product.serialNumber),
      )
      assert.deepEqual(originalOrders[5].totals, { USD: '0.00', UAH: '0.00' })
      const detail = (await request('/api/orders/1', { cookie: browserA })).data
        .order
      assert.equal(detail.products.length, detail.productCount)
      assert.ok(
        detail.products.every(
          (p) => p.order === 1 && p.orderTitle === detail.title,
        ),
      )
      assert.equal(typeof detail.totals.USD, 'string')
      assert.equal(typeof detail.products[0].price[0].value, 'string')
      assert.equal(detail.products[0].guarantee.start, '2024-01-01')
      const filtered = (
        await request('/api/products?type=Monitors', { cookie: browserA })
      ).data
      assert.ok(
        filtered.products.length > 0 &&
          filtered.products.every((p) => p.type === 'Monitors'),
      )
      assert.equal(
        filtered.countsByType.reduce((sum, row) => sum + row.count, 0),
        20,
      )
      for (const id of ['0', '-1', '1.2', '2147483648', '001'])
        await request(`/api/orders/${id}`, {
          cookie: browserA,
          status: 400,
          code: 'INVALID_ORDER_ID',
        })
      await request('/api/orders/999', {
        cookie: browserA,
        status: 404,
        code: 'ORDER_NOT_FOUND',
      })
      for (const query of [
        'type=invalid',
        'type=Monitors&type=Laptops',
        'type=',
        'unknown=x',
      ])
        await request(`/api/products?${query}`, {
          cookie: browserA,
          status: 400,
          code: 'INVALID_PRODUCT_TYPE',
        })
    },
  )
  await check(
    'order creation validation, authorization and unchanged inventory on rejection',
    async () => {
      const body = { title: 'New order', date: '2028-02-29' }
      for (const headers of [
        { Origin: 'https://attacker.invalid' },
        { Origin: null },
        { 'X-Inventory-Request': null },
        { 'Sec-Fetch-Site': 'cross-site' },
      ])
        await request('/api/orders', {
          method: 'POST',
          cookie: browserA,
          body,
          headers,
          status: 403,
          code: 'ORIGIN_FORBIDDEN',
        })
      await request('/api/orders', {
        method: 'POST',
        cookie: `${sessionCookie}=invalid.jwt`,
        body,
        status: 401,
        code: 'UNAUTHENTICATED',
      })
      await request('/api/orders?extra=1', {
        method: 'POST',
        cookie: browserA,
        body,
        status: 400,
        code: 'INVALID_QUERY',
      })
      for (const invalid of [
        null,
        [],
        'text',
        12,
        {},
        { ...body, title: '' },
        { ...body, title: '  \n ' },
        { ...body, title: 1 },
        { ...body, title: {} },
        { ...body, title: 'x'.repeat(256) },
        { ...body, description: null },
        { ...body, description: false },
        { ...body, description: 'x'.repeat(2001) },
        { ...body, id: 100 },
        { ...body, products: [] },
        { ...body, totals: { USD: '10.00' } },
        { ...body, title: 'NUL\u0000' },
        { ...body, description: '\uD800' },
        { title: 'Missing date' },
        { ...body, date: 20280229 },
        ...[
          '1900-02-29',
          '2027-02-29',
          '2028-04-31',
          '0000-01-01',
          '10000-01-01',
          '2028-1-01',
          '2028-01-01T00:00:00Z',
          '2028-01-01\n',
        ].map((date) => ({ ...body, date })),
      ])
        await request('/api/orders', {
          method: 'POST',
          cookie: browserA,
          body: invalid,
          status: 400,
          code: 'INVALID_BODY',
        })
      await request('/api/orders', {
        method: 'POST',
        cookie: browserA,
        rawBody: '{',
        headers: { 'Content-Type': 'application/json' },
        status: 400,
        code: 'INVALID_BODY',
      })
      await request('/api/orders', {
        method: 'POST',
        cookie: browserA,
        body,
        headers: { 'Content-Type': 'text/plain' },
        status: 415,
        code: 'JSON_REQUIRED',
      })
      await request('/api/orders', {
        method: 'POST',
        cookie: browserA,
        body: { ...body, description: 'x'.repeat(17000) },
        status: 413,
        code: 'BODY_TOO_LARGE',
      })
      assert.deepEqual(
        (await request('/api/orders', { cookie: browserB })).data.orders,
        originalOrders,
      )
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
    },
  )
  await check(
    'order creation returns persisted empty summaries, supports Unicode bounds and reset',
    async () => {
      const inputs = [
        {
          title: '  New order  ',
          description: '  Details  ',
          date: '0001-01-01',
        },
        { title: 'Unicode', description: 'ї'.repeat(2000), date: '0099-12-31' },
        { title: 'я'.repeat(255), date: '2000-02-29' },
        { title: 'Last day', description: '', date: '9999-12-31' },
      ]
      const created = await Promise.all(
        inputs.map(async (body) => {
          const result = await request('/api/orders', {
            method: 'POST',
            cookie: browserA,
            body,
            status: 201,
          })
          assert.deepEqual(Object.keys(result.data), ['order'])
          const order = result.data.order
          assert.ok(
            Number.isSafeInteger(order.id) &&
              order.id > 6 &&
              order.id <= 2147483647,
          )
          assert.deepEqual(order, {
            id: order.id,
            title: body.title.trim(),
            description: (body.description ?? '').trim(),
            date: `${body.date}T00:00:00.000Z`,
            productCount: 0,
            totals: { USD: '0.00', UAH: '0.00' },
          })
          assert.deepEqual(
            (await request(`/api/orders/${order.id}`, { cookie: browserB }))
              .data.order,
            { ...order, products: [] },
          )
          return order
        }),
      )
      assert.equal(
        new Set(created.map((order) => order.id)).size,
        inputs.length,
      )
      assert.deepEqual(
        (await request('/api/orders', { cookie: browserB })).data.orders,
        [...originalOrders, ...created].sort((a, b) => a.id - b.id),
      )
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
      await request('/api/demo/reset', {
        method: 'POST',
        cookie: browserA,
        body: { confirm: true },
      })
      assert.deepEqual(
        (await request('/api/orders', { cookie: browserB })).data.orders,
        originalOrders,
      )
      const next = (
        await request('/api/orders', {
          method: 'POST',
          cookie: browserA,
          body: { title: 'After reset', date: '2028-01-01' },
          status: 201,
        })
      ).data.order
      assert.ok(next.id > Math.max(...created.map((order) => order.id)))
      await request('/api/demo/reset', {
        method: 'POST',
        cookie: browserA,
        body: { confirm: true },
      })
    },
  )
  await check('safe creation error rolls back the inserted row', async () => {
    await database.query(`CREATE FUNCTION reject_order_creation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'private-order-diagnostic'; END $$;
      CREATE TRIGGER reject_order_creation AFTER INSERT ON orders FOR EACH ROW EXECUTE FUNCTION reject_order_creation()`)
    const failure = await request('/api/orders', {
      method: 'POST',
      cookie: browserA,
      body: { title: 'Failed', date: '2028-01-01' },
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
    })
    assert.doesNotMatch(
      JSON.stringify(failure.data),
      /private-order-diagnostic|postgresql:|reject_order_creation/,
    )
    assert.deepEqual(
      (await request('/api/orders', { cookie: browserB })).data.orders,
      originalOrders,
    )
    assert.deepEqual(
      (await request('/api/products', { cookie: browserB })).data.products,
      originalProducts,
    )
    await database.query(
      'DROP TRIGGER reject_order_creation ON orders; DROP FUNCTION reject_order_creation()',
    )
  })
  const productBody = {
    title: '  New product 💻  ',
    type: 'Monitors',
    serialNumber: '2147483647',
    isNew: 1,
    guarantee: { start: '0001-01-01', end: '9999-12-31' },
    price: { USD: '92233720368547758.07', UAH: '0.01' },
  }
  const exactTotals = (products) =>
    Object.fromEntries(
      ['USD', 'UAH'].map((currency, index) => {
        const minor = products.reduce(
          (sum, product) =>
            sum + BigInt(product.price[index].value.replace('.', '')),
          0n,
        )
        return [
          currency,
          `${minor / 100n}.${String(minor % 100n).padStart(2, '0')}`,
        ]
      }),
    )
  const assertCreatedProduct = ({ product, order }) => {
    assert.ok(
      Number.isSafeInteger(product.id) &&
        product.id > 20 &&
        product.id <= 2147483647,
    )
    assert.equal(product.order, order.id)
    assert.equal(product.orderTitle, order.title)
    assert.deepEqual(
      order.products.find((row) => row.id === product.id),
      product,
    )
    assert.ok(order.products.every((row) => row.order === order.id))
    assert.equal(order.productCount, order.products.length)
    assert.deepEqual(order.totals, exactTotals(order.products))
    assert.equal(product.photo, '/images/product-placeholder.svg')
    assert.equal(product.specification, '')
    assert.ok(Math.abs(Date.parse(product.date) - Date.now()) < 30000)
  }
  await check(
    'product creation strict validation, auth, owner and bounded body',
    async () => {
      for (const headers of [
        { Origin: 'https://attacker.invalid' },
        { Origin: null },
        { 'X-Inventory-Request': null },
        { 'Sec-Fetch-Site': 'cross-site' },
      ])
        await request('/api/orders/6/products', {
          method: 'POST',
          cookie: browserA,
          body: productBody,
          headers,
          status: 403,
          code: 'ORIGIN_FORBIDDEN',
        })
      await request('/api/orders/6/products', {
        method: 'POST',
        cookie: `${sessionCookie}=invalid.jwt`,
        body: productBody,
        status: 401,
        code: 'UNAUTHENTICATED',
      })
      for (const id of ['0', '-1', '1.2', '2147483648', '001', '1e0', 'abc'])
        await request(`/api/orders/${id}/products`, {
          method: 'POST',
          cookie: browserA,
          body: productBody,
          status: 400,
          code: 'INVALID_ORDER_ID',
        })
      await request('/api/orders/2147483647/products', {
        method: 'POST',
        cookie: browserA,
        body: productBody,
        status: 404,
        code: 'ORDER_NOT_FOUND',
      })
      await request('/api/orders/6/products?order=1', {
        method: 'POST',
        cookie: browserA,
        body: productBody,
        status: 400,
        code: 'INVALID_QUERY',
      })
      for (const body of [
        null,
        [],
        'text',
        1,
        {},
        ...Object.keys(productBody).map((key) =>
          Object.fromEntries(
            Object.entries(productBody).filter(([name]) => name !== key),
          ),
        ),
        ...[
          'id',
          'order',
          'orderId',
          'photo',
          'date',
          'specification',
          'extra',
        ].map((key) => ({ ...productBody, [key]: 'untrusted' })),
        ...[
          '',
          ' \n ',
          'x'.repeat(256),
          '\u0000',
          '\uD800',
          '\uDC00',
          null,
          1,
        ].map((title) => ({ ...productBody, title })),
        ...['Other', 'monitors', '', null, []].map((type) => ({
          ...productBody,
          type,
        })),
        ...[
          0,
          1,
          2147483647,
          2147483648,
          9007199254740992,
          true,
          false,
          null,
          [],
          {},
          -1,
          1.5,
          '',
          ' \n\t\u00a0 ',
          'x'.repeat(256),
          '💻'.repeat(128),
          '\u0000',
          'SN\u0000A',
          '\uD800',
          '\uDC00',
          'A\uD800B',
        ].map((serialNumber) => ({
          ...productBody,
          serialNumber,
        })),
        ...[true, false, '1', null, 2].map((isNew) => ({
          ...productBody,
          isNew,
        })),
        ...[
          null,
          [],
          {},
          { ...productBody.guarantee, extra: 'x' },
          { start: '1900-02-29', end: '2028-01-01' },
          { start: '0000-01-01', end: '9999-12-31' },
          { start: '2028-03-01', end: '2028-02-29' },
          { start: '2028-02-29', end: '2028-02-29\n' },
        ].map((guarantee) => ({ ...productBody, guarantee })),
        ...[null, [], {}, { ...productBody.price, EUR: '1' }].map((price) => ({
          ...productBody,
          price,
        })),
        ...[
          null,
          1,
          true,
          '-1',
          '1e2',
          '1.234',
          '01',
          '1\n',
          '92233720368547758.08',
        ].flatMap((price) =>
          ['USD', 'UAH'].map((currency) => ({
            ...productBody,
            price: { ...productBody.price, [currency]: price },
          })),
        ),
      ])
        await request('/api/orders/6/products', {
          method: 'POST',
          cookie: browserA,
          body,
          status: 400,
          code: 'INVALID_BODY',
        })
      await request('/api/orders/6/products', {
        method: 'POST',
        cookie: browserA,
        rawBody: '{',
        headers: { 'Content-Type': 'application/json' },
        status: 400,
        code: 'INVALID_BODY',
      })
      await request('/api/orders/6/products', {
        method: 'POST',
        cookie: browserA,
        body: productBody,
        headers: { 'Content-Type': 'text/plain' },
        status: 415,
        code: 'JSON_REQUIRED',
      })
      await request('/api/orders/6/products', {
        method: 'POST',
        cookie: browserA,
        body: { ...productBody, title: 'x'.repeat(9000) },
        status: 413,
        code: 'BODY_TOO_LARGE',
      })
      assert.deepEqual(
        (await request('/api/orders', { cookie: browserB })).data.orders,
        originalOrders,
      )
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
    },
  )
  await check(
    'concurrent product creation returns full authoritative detail and exact independent prices',
    async () => {
      const created = await Promise.all(
        Array.from({ length: 3 }, async () => {
          const response = await request('/api/orders/6/products', {
            method: 'POST',
            cookie: browserA,
            body: productBody,
            status: 201,
          })
          assert.deepEqual(Object.keys(response.data).sort(), [
            'order',
            'product',
          ])
          assert.match(
            response.response.headers.get('cache-control'),
            /private/,
          )
          assert.equal(response.response.headers.get('vary'), 'Cookie')
          assertCreatedProduct(response.data)
          const { product } = response.data
          assert.equal(product.title, productBody.title.trim())
          assert.equal(product.serialNumber, productBody.serialNumber)
          assert.equal(product.type, 'Monitors')
          assert.equal(product.isNew, 1)
          assert.deepEqual(product.guarantee, productBody.guarantee)
          assert.deepEqual(product.price, [
            { value: productBody.price.USD, symbol: 'USD', isDefault: 1 },
            { value: '0.01', symbol: 'UAH', isDefault: 0 },
          ])
          return response.data
        }),
      )
      assert.equal(new Set(created.map(({ product }) => product.id)).size, 3)
      assert.deepEqual(
        created.map(({ order }) => order.productCount).sort(),
        [1, 2, 3],
      )
      const detail = (await request('/api/orders/6', { cookie: browserB })).data
        .order
      assert.deepEqual(
        detail,
        created.find(({ order }) => order.productCount === 3).order,
      )
      assert.deepEqual(detail.totals, {
        USD: '276701161105643274.21',
        UAH: '0.03',
      })
      for (const { product } of created)
        assert.deepEqual(
          (await request(`/api/products/${product.id}`, { cookie: browserB }))
            .data.product,
          product,
        )
      await request('/api/demo/reset', {
        method: 'POST',
        cookie: browserA,
        body: { confirm: true },
      })
      const next = (
        await request('/api/orders/6/products', {
          method: 'POST',
          cookie: browserA,
          body: {
            ...productBody,
            title: 'я'.repeat(255),
            serialNumber: '0',
            isNew: 0,
            guarantee: { start: '0099-12-31', end: '0400-02-29' },
            price: { USD: '1.2', UAH: '0' },
          },
          status: 201,
        })
      ).data
      assertCreatedProduct(next)
      assert.ok(
        next.product.id > Math.max(...created.map(({ product }) => product.id)),
      )
      assert.equal(next.product.title.length, 255)
      assert.equal(next.product.serialNumber, '0')
      assert.equal(next.product.isNew, 0)
      assert.deepEqual(next.product.guarantee, {
        start: '0099-12-31',
        end: '0400-02-29',
      })
      assert.deepEqual(next.order.totals, { USD: '1.20', UAH: '0.00' })
      await request('/api/demo/reset', {
        method: 'POST',
        cookie: browserA,
        body: { confirm: true },
      })
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
    },
  )
  await check(
    'string serials preserve text across POST, every GET DTO, reconnect and reset',
    async () => {
      const created = []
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
        const result = (
          await request('/api/orders/6/products', {
            method: 'POST',
            cookie: browserA,
            body: { ...productBody, serialNumber },
            status: 201,
          })
        ).data
        assertCreatedProduct(result)
        const { product } = result
        assert.equal(product.serialNumber, serialNumber.trim())
        assert.equal(typeof product.serialNumber, 'string')
        created.push(product)
        for (const path of ['/api/products', '/api/products?type=Monitors']) {
          const products = (await request(path, { cookie: browserB })).data
            .products
          assert.deepEqual(
            products.find((row) => row.id === product.id),
            product,
          )
        }
        assert.deepEqual(
          (await request('/api/products/' + product.id, { cookie: browserB }))
            .data.product,
          product,
        )
        const detail = (await request('/api/orders/6', { cookie: browserB }))
          .data.order
        assert.deepEqual(
          detail.products.find((row) => row.id === product.id),
          product,
        )
      }
      await stopProduction()
      await startProduction()
      for (const product of created)
        assert.deepEqual(
          (await request('/api/products/' + product.id, { cookie: browserB }))
            .data.product,
          product,
        )
      await request('/api/demo/reset', {
        method: 'POST',
        cookie: browserA,
        body: { confirm: true },
      })
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
      const restored = (await request('/api/orders/1', { cookie: browserB }))
        .data.order
      assert.deepEqual(
        restored.products,
        originalProducts.filter((product) => product.order === 1),
      )
    },
  )
  await check(
    'product creation safe errors and transaction rollback',
    async () => {
      await database.query(`CREATE FUNCTION reject_product_creation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'private-product-diagnostic'; END $$;
      CREATE TRIGGER reject_product_creation AFTER INSERT ON products FOR EACH ROW EXECUTE FUNCTION reject_product_creation()`)
      const failure = await request('/api/orders/6/products', {
        method: 'POST',
        cookie: browserA,
        body: productBody,
        status: 503,
        code: 'SERVICE_UNAVAILABLE',
      })
      assert.doesNotMatch(
        JSON.stringify(failure.data),
        /private-product-diagnostic|postgresql:|reject_product_creation/,
      )
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
      assert.deepEqual(
        (await request('/api/orders', { cookie: browserB })).data.orders,
        originalOrders,
      )
      await database.query(
        'DROP TRIGGER reject_product_creation ON products; DROP FUNCTION reject_product_creation()',
      )
    },
  )
  await check(
    'product creation serializes with product deletion, parent deletion and reset',
    async () => {
      const reset = () =>
        request('/api/demo/reset', {
          method: 'POST',
          cookie: browserA,
          body: { confirm: true },
        })
      const create = () =>
        request('/api/orders/1/products', {
          method: 'POST',
          cookie: browserA,
          body: productBody,
          status: 201,
        })
      const [created] = await Promise.all([
        create(),
        request('/api/products/1', { method: 'DELETE', cookie: browserB }),
      ])
      assertCreatedProduct(created.data)
      const detail = (await request('/api/orders/1', { cookie: browserB })).data
        .order
      assert.equal(detail.productCount, originalOrders[0].productCount)
      assert.ok(
        detail.products.some((row) => row.id === created.data.product.id),
      )
      assert.ok(detail.products.every((row) => row.id !== 1))
      assert.deepEqual(detail.totals, exactTotals(detail.products))
      await reset()
      // Either serialization is valid: successful create is then cascaded, or the
      // deleted parent is reported missing. Never return a driver/FK error.
      const responses = await Promise.all([
        fetch(`${origin}/api/orders/1/products`, {
          method: 'POST',
          headers: {
            Origin: origin,
            'X-Inventory-Request': '1',
            'Content-Type': 'application/json',
            Cookie: browserA,
          },
          body: JSON.stringify(productBody),
          signal: AbortSignal.timeout(5000),
        }),
        request('/api/orders/1', { method: 'DELETE', cookie: browserB }),
      ])
      const response = responses[0]
      const payload = await response.json()
      assert.match(response.headers.get('cache-control'), /no-store/)
      assert.ok([201, 404].includes(response.status))
      if (response.status === 201) assertCreatedProduct(payload)
      else assert.equal(payload.data.code, 'ORDER_NOT_FOUND')
      await request('/api/orders/1', {
        cookie: browserA,
        status: 404,
        code: 'ORDER_NOT_FOUND',
      })
      await reset()
      const [restored] = await Promise.all([create(), reset()])
      assertCreatedProduct(restored.data)
      const products = (await request('/api/products', { cookie: browserB }))
        .data.products
      assert.deepEqual(
        products,
        products.length === 20
          ? originalProducts
          : [...originalProducts, restored.data.product],
      )
      await reset()
      // Fixed types remain available when every original product has been removed.
      await database.query('DELETE FROM products')
      for (const type of ['Monitors', 'Laptops', 'Keyboards']) {
        const result = (
          await request('/api/orders/6/products', {
            method: 'POST',
            cookie: browserA,
            body: { ...productBody, type },
            status: 201,
          })
        ).data
        assertCreatedProduct(result)
        assert.equal(result.product.type, type)
      }
      await reset()
      assert.deepEqual(
        (await request('/api/orders', { cookie: browserB })).data.orders,
        originalOrders,
      )
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
    },
  )
  await check('CSRF rejection preserves inventory', async () => {
    await request('/api/orders/1', {
      method: 'DELETE',
      cookie: browserA,
      headers: { Origin: 'https://attacker.invalid' },
      status: 403,
      code: 'ORIGIN_FORBIDDEN',
    })
    await request('/api/demo/reset', {
      method: 'POST',
      cookie: browserA,
      body: { confirm: true },
      headers: { 'X-Inventory-Request': null },
      status: 403,
      code: 'ORIGIN_FORBIDDEN',
    })
    assert.deepEqual(
      (await request('/api/orders', { cookie: browserA })).data.orders,
      originalOrders,
    )
  })
  await check(
    'individual product read, validation, CSRF, deletion, exact totals and empty parent',
    async () => {
      for (const product of originalProducts)
        assert.deepEqual(
          (await request(`/api/products/${product.id}`, { cookie: browserA }))
            .data,
          { product },
        )
      for (const method of ['GET', 'DELETE']) {
        for (const id of [
          '0',
          '-1',
          '1.2',
          '2147483648',
          '001',
          '1e0',
          'abc',
          '1%20OR%201=1',
        ])
          await request(`/api/products/${id}`, {
            method,
            cookie: browserA,
            status: 400,
            code: 'INVALID_PRODUCT_ID',
          })
        await request('/api/products/2147483647', {
          method,
          cookie: browserA,
          status: 404,
          code: 'PRODUCT_NOT_FOUND',
        })
      }
      for (const headers of [
        { Origin: 'https://attacker.invalid' },
        { Origin: null },
        { 'X-Inventory-Request': null },
        { 'Sec-Fetch-Site': 'cross-site' },
      ])
        await request('/api/products/1', {
          method: 'DELETE',
          cookie: browserA,
          headers,
          status: 403,
          code: 'ORIGIN_FORBIDDEN',
        })
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
      assert.deepEqual(
        (await request('/api/orders', { cookie: browserB })).data.orders,
        originalOrders,
      )

      const parent = originalOrders.find(
        (order) => order.id === originalProducts[0].order,
      )
      let remaining = originalProducts
      function expectedParent() {
        const products = remaining.filter(
          (product) => product.order === parent.id,
        )
        return {
          ...parent,
          productCount: products.length,
          totals: Object.fromEntries(
            ['USD', 'UAH'].map((currency) => {
              const minor = products.reduce(
                (sum, product) =>
                  sum +
                  BigInt(
                    product.price
                      .find((price) => price.symbol === currency)
                      .value.replace('.', ''),
                  ),
                0n,
              )
              return [
                currency,
                `${minor / 100n}.${String(minor % 100n).padStart(2, '0')}`,
              ]
            }),
          ),
        }
      }
      for (const [index, product] of originalProducts
        .filter((product) => product.order === parent.id)
        .entries()) {
        remaining = remaining.filter((row) => row.id !== product.id)
        const options = { method: 'DELETE', cookie: browserA }
        if (index === 0) {
          const responses = await Promise.all(
            [browserA, browserB].map((cookie) =>
              fetch(`${origin}/api/products/${product.id}`, {
                method: 'DELETE',
                headers: {
                  Origin: origin,
                  'X-Inventory-Request': '1',
                  Cookie: cookie,
                },
                signal: AbortSignal.timeout(5000),
              }),
            ),
          )
          assert.deepEqual(
            responses.map((response) => response.status).sort(),
            [200, 404],
          )
          for (const response of responses) {
            assert.match(response.headers.get('cache-control'), /no-store/)
            const data = await response.json()
            if (response.status === 200)
              assert.deepEqual(data, { deleted: true, order: expectedParent() })
            else assert.equal(data.data.code, 'PRODUCT_NOT_FOUND')
          }
        } else
          assert.deepEqual(
            (await request(`/api/products/${product.id}`, options)).data,
            { deleted: true, order: expectedParent() },
          )
        await request(`/api/products/${product.id}`, {
          ...options,
          status: 404,
          code: 'PRODUCT_NOT_FOUND',
        })
        await request(`/api/products/${product.id}`, {
          cookie: browserB,
          status: 404,
          code: 'PRODUCT_NOT_FOUND',
        })
        assert.deepEqual(
          (await request('/api/products', { cookie: browserB })).data.products,
          remaining,
        )
        assert.deepEqual(
          (await request('/api/orders', { cookie: browserB })).data.orders,
          originalOrders.map((order) =>
            order.id === parent.id ? expectedParent() : order,
          ),
        )
        const detail = (
          await request(`/api/orders/${parent.id}`, { cookie: browserB })
        ).data.order
        assert.deepEqual(detail, {
          ...expectedParent(),
          products: remaining.filter((product) => product.order === parent.id),
        })
        const overview = (await request('/api/products', { cookie: browserB }))
          .data
        assert.equal(
          overview.countsByType.reduce((sum, row) => sum + row.count, 0),
          remaining.length,
        )
        for (const { type, count } of overview.countsByType)
          assert.equal(
            count,
            remaining.filter((product) => product.type === type).length,
          )
      }
      assert.deepEqual(expectedParent(), {
        ...parent,
        productCount: 0,
        totals: { USD: '0.00', UAH: '0.00' },
      })
      await request('/api/demo/reset', {
        method: 'POST',
        cookie: browserA,
        body: { confirm: true },
      })
      assert.deepEqual(
        (await request('/api/orders', { cookie: browserB })).data.orders,
        originalOrders,
      )
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
    },
  )
  await check(
    'safe individual deletion failure rolls back inventory',
    async () => {
      await database.query(`CREATE FUNCTION reject_product_delete() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'private-product-diagnostic'; END $$;
    CREATE TRIGGER reject_product_delete AFTER DELETE ON products FOR EACH ROW EXECUTE FUNCTION reject_product_delete()`)
      const failure = await request('/api/products/1', {
        method: 'DELETE',
        cookie: browserA,
        status: 503,
        code: 'SERVICE_UNAVAILABLE',
      })
      assert.doesNotMatch(
        JSON.stringify(failure.data),
        /private-product-diagnostic|postgresql:|reject_product_delete/,
      )
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
      assert.deepEqual(
        (await request('/api/orders', { cookie: browserB })).data.orders,
        originalOrders,
      )
      await database.query(
        'DROP TRIGGER reject_product_delete ON products; DROP FUNCTION reject_product_delete()',
      )
    },
  )
  await check(
    'delete cascade, stale deletion, reset confirmation and reproducibility',
    async () => {
      await request('/api/orders/1', { method: 'DELETE', cookie: browserA })
      await request('/api/orders/1', {
        method: 'DELETE',
        cookie: browserA,
        status: 404,
        code: 'ORDER_NOT_FOUND',
      })
      assert.equal(
        (await request('/api/orders', { cookie: browserB })).data.orders.length,
        5,
      )
      assert.equal(
        (await request('/api/products', { cookie: browserB })).data.products
          .length,
        16,
      )
      await request('/api/demo/reset', {
        method: 'POST',
        cookie: browserA,
        body: { confirm: false },
        status: 400,
        code: 'RESET_CONFIRMATION_REQUIRED',
      })
      assert.equal(
        (await request('/api/products', { cookie: browserB })).data.products
          .length,
        16,
      )
      await request('/api/demo/reset', {
        method: 'POST',
        cookie: browserA,
        body: { confirm: true },
      })
      assert.deepEqual(
        (await request('/api/orders', { cookie: browserB })).data.orders,
        originalOrders,
      )
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
    },
  )
  await check(
    'safe database error and reset rollback through HTTP',
    async () => {
      await database.query(`CREATE FUNCTION reject_reset() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'private-test-diagnostic'; END $$;
      CREATE TRIGGER reject_reset BEFORE INSERT ON orders FOR EACH ROW EXECUTE FUNCTION reject_reset()`)
      const failure = await request('/api/demo/reset', {
        method: 'POST',
        cookie: browserA,
        body: { confirm: true },
        status: 503,
        code: 'SERVICE_UNAVAILABLE',
      })
      assert.doesNotMatch(
        JSON.stringify(failure.data),
        /private-test-diagnostic|postgresql:|reject_reset/,
      )
      assert.deepEqual(
        (await request('/api/products', { cookie: browserB })).data.products,
        originalProducts,
      )
      await database.query(
        'DROP TRIGGER reject_reset ON orders; DROP FUNCTION reject_reset()',
      )
    },
  )
  await check('socket authentication and browser-scoped logout', async () => {
    await socketConnection(undefined, origin, true)
    await socketConnection(browserA, 'https://attacker.invalid', true)
    const a1 = await socketConnection(browserA)
    await expectCount(a1, 1)
    const a2 = await socketConnection(browserA)
    await expectCount(a1, 2)
    const b = await socketConnection(browserB)
    await expectCount(a1, 3)
    await expectCount(a2, 3)
    await expectCount(b, 3)
    await request('/api/health')
    await checkHealth(origin)
    assert.equal(counts.get(b), 3)
    // An explicit reconnect is a replacement connection, not a second tab count.
    a2.disconnect()
    await expectCount(b, 2)
    const a2Replacement = await socketConnection(browserA)
    await expectCount(b, 3)
    const disconnected = Promise.all([
      once(a1, 'disconnect'),
      once(a2Replacement, 'disconnect'),
    ])
    const logout = await request('/api/auth/logout', {
      method: 'POST',
      cookie: browserA,
    })
    assert.match(logout.response.headers.getSetCookie()[0], /Max-Age=0/i)
    await deadline(disconnected)
    assert.equal(b.connected, true)
    await expectCount(b, 1)
    await request('/api/auth/session', {
      cookie: browserA,
      status: 401,
      code: 'UNAUTHENTICATED',
    })
    await request('/api/auth/session', { cookie: browserB })
    await socketConnection(browserA, origin, true)
    await checkSignedOutSsr(origin, browserA)
    await request('/api/auth/logout', { method: 'POST', cookie: browserA })
  })
  await check(
    'JWT expiry rejects HTTP and disconnects an established socket',
    async () => {
      const id = randomUUID()
      const issuedAt = Math.floor(Date.now() / 1000) - sessionSeconds + 3
      const token = await signSessionToken(secret, id, issuedAt)
      const exp = issuedAt + sessionSeconds
      await database.query(
        'INSERT INTO auth_sessions(id, family_id, expires_at) VALUES ($1, $1, to_timestamp($2))',
        [id, exp],
      )
      const cookie = `${sessionCookie}=${token}`
      const observer = sockets.find((socket) => socket.connected)
      await expectCount(observer, 1)
      const socket = await socketConnection(cookie)
      await expectCount(observer, 2)
      await deadline(once(socket, 'disconnect'))
      await expectCount(observer, 1)
      await request('/api/orders', {
        cookie,
        status: 401,
        code: 'UNAUTHENTICATED',
      })
      await socketConnection(cookie, origin, true)
      await checkSignedOutSsr(origin, cookie)
      await request('/api/auth/session', { cookie: browserB })
    },
  )
  await check(
    'persistent authorization and revocation after process restart',
    async () => {
      await stopProduction()
      await startProduction()
      await request('/api/auth/session', {
        cookie: browserA,
        status: 401,
        code: 'UNAUTHENTICATED',
      })
      await request('/api/auth/session', { cookie: browserB })
      await socketConnection(browserA, origin, true)
      await checkSignedOutSsr(origin, browserA)
      const restored = await socketConnection(browserB)
      await expectCount(restored, 1)
    },
  )
  await check('Secure cookie attributes behind an HTTPS origin', async () => {
    await stopProduction()
    const httpsOrigin = origin.replace('http:', 'https:')
    await startProduction(httpsOrigin)
    // Model TLS termination: HTTPS Origin reaches the application's internal HTTP listener.
    const login = await request('/api/auth/login', {
      method: 'POST',
      body: { username: 'demo', password: 'demo-inventory-2026' },
      headers: { Origin: httpsOrigin },
    })
    assert.match(login.response.headers.getSetCookie()[0], /; Secure(?:;|$)/i)
    const logout = await request('/api/auth/logout', {
      method: 'POST',
      cookie: login.cookie,
      headers: { Origin: httpsOrigin },
    })
    assert.match(logout.response.headers.getSetCookie()[0], /; Secure(?:;|$)/i)
  })
  console.log(
    'PASS: isolated production API smoke (auth, CSRF, strict order/product creation/string serial preservation across DTOs/restart/reset, UTC dates/calendar warranties, concurrent generated IDs, full snapshots/exact bigint money, create/delete/reset races/rollback, empty inventory types, lists/detail/filter, individual product deletion, safe errors, browser logout, sockets, expiry, restart and cookie flags)',
  )
} catch {
  console.error(
    `API smoke failed during: ${step} (details suppressed to protect credentials)`,
  )
  process.exitCode = 1
} finally {
  for (const socket of sockets) socket.disconnect()
  await stopProduction()
  await database.end()
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
  await admin.end()
}
