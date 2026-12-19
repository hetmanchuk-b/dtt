import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import { io } from 'socket.io-client'
import pg from 'pg'
import { migrate } from '../server/database/migrate.mjs'
import { seedDemo } from '../server/database/demo.mjs'
import { stopProcess } from './stop-process.mjs'
import {
  observeBrowserContext,
  withSignedOutSessionDiagnostics,
  withServerOfflineDiagnostics,
} from './browser-diagnostics.mjs'
import {
  sessionCookie,
  sessionSeconds,
  signSessionToken,
} from '../server/auth/tokens.mjs'

// A focused production/browser gate, never run against public demo data.
if (!process.env.TEST_DATABASE_URL) {
  console.error(
    'Set TEST_DATABASE_URL to isolated/local PostgreSQL. Build and install Chromium first.',
  )
  process.exit(1)
}
const schema = `realtime_${randomUUID().replaceAll('-', '')}`
const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL })
const url = new URL(process.env.TEST_DATABASE_URL)
url.searchParams.set('options', `-c search_path=${schema}`)
const database = new pg.Pool({ connectionString: url.href })
const secret = randomBytes(48).toString('base64url')
const clientErrors = []
const wire = new Map()
const relays = []
let child, browser, origin
let phase = 'setup'
let blocked = false
let loginPosts = 0
let createdSchema = false

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function check(name, operation) {
  phase = name
  await operation()
  console.log(`PASS: ${name}`)
}
check.withSignedOutSession = (name, operation) =>
  check(name, () => withSignedOutSessionDiagnostics(name, origin, operation))

check.withServerRestart = (name, operation) =>
  check.withSignedOutSession(name, () =>
    withServerOfflineDiagnostics(name, origin, operation),
  )

async function health() {
  const response = await fetch(`${origin}/api/health`, {
    signal: AbortSignal.timeout(1000),
  })
  assert.equal(response.status, 200)
}
async function startProduction() {
  child = spawn(process.execPath, ['runtime/server.mjs'], {
    stdio: 'ignore',
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: new URL(origin).port,
      APP_ORIGIN: origin,
      DATABASE_URL: url.href,
      JWT_SECRET: secret,
      NODE_ENV: 'production',
    },
  })
  let failed = false
  child.on('error', () => {
    failed = true
  })
  for (let attempt = 0; attempt < 100; attempt++) {
    if (failed || child.exitCode !== null || child.signalCode !== null)
      throw new Error('Production startup failed')
    try {
      await health()
      return
    } catch {
      /* Startup race only. */
    }
    await pause(100)
  }
  throw new Error('Production startup timed out')
}
const stopProduction = () => stopProcess(child)
function packet(record, payload) {
  try {
    readPacket(record, payload)
  } catch {
    // Event callback errors must not bypass the script's schema/process cleanup.
    clientErrors.push('wire-contract')
  }
}
function readPacket(record, payload) {
  const text = typeof payload === 'string' ? payload : payload.toString()
  if (text.startsWith('0{')) {
    const handshake = JSON.parse(text.slice(1))
    record.pingInterval = handshake.pingInterval
    record.pingTimeout = handshake.pingTimeout
  }
  if (text.startsWith('40')) record.admitted = true
  if (text === '41') record.serverDisconnect = true
  if (text.startsWith('42')) {
    const [event, value] = JSON.parse(text.slice(2))
    assert.equal(event, 'tabs:count')
    assert.deepEqual(Object.keys(value), ['count'])
    assert.ok(Number.isSafeInteger(value.count) && value.count >= 0)
    record.counts.push(value.count)
  }
}
async function tab(context) {
  observeBrowserContext(context, { errors: clientErrors, phase: () => phase })
  const page = await context.newPage()
  const records = []
  const cdp = await context.newCDPSession(page)
  let upgrades = 0
  await cdp.send('Network.enable')
  cdp.on('Network.webSocketHandshakeResponseReceived', ({ response }) => {
    if (response.status === 101) upgrades++
  })
  wire.set(page, { records, upgrades: () => upgrades })
  page.on('pageerror', () => clientErrors.push('pageerror'))
  page.on('console', (message) => {
    if (/hydration/i.test(message.text())) clientErrors.push('hydration')
  })
  page.on('request', (request) => {
    if (
      new URL(request.url()).pathname === '/api/auth/login' &&
      request.method() === 'POST'
    )
      loginPosts++
  })
  page.on('websocket', (socket) => {
    if (new URL(socket.url()).searchParams.get('transport') !== 'websocket')
      clientErrors.push('unexpected-transport')
    const record = { admitted: false, closed: false, counts: [] }
    records.push(record)
    socket.on('framereceived', ({ payload }) => packet(record, payload))
    socket.on('close', () => {
      record.closed = true
    })
  })
  return page
}
async function login(page) {
  await page.goto(`${origin}/login`)
  await page.locator('#username').fill('demo')
  await page.locator('#password').fill('demo-inventory-2026')
  await page.locator('button[type="submit"]').click()
  await expect(page).toHaveURL(`${origin}/orders`)
}
async function live(page, count, timeout = 15000) {
  await expect(page.getByTestId('tab-counter')).toHaveAttribute(
    'data-state',
    'live',
    { timeout },
  )
  await expect(page.getByTestId('tab-count')).toHaveText(String(count), {
    timeout,
  })
}
async function stable(pages, count) {
  await Promise.all(pages.map((page) => live(page, count, 35000)))
  // Observe a stable window too, not merely one transient expected total.
  for (let sample = 0; sample < 10; sample++) {
    await pause(200)
    for (const page of pages) {
      assert.equal(
        await page.getByTestId('tab-count').textContent(),
        String(count),
      )
      const active = wire
        .get(page)
        .records.filter((record) => record.admitted && !record.closed)
      assert.equal(active.length, 1)
      assert.equal(active[0].counts.at(-1), count)
    }
  }
}
async function cookie(context) {
  const value = (await context.cookies()).find(
    (item) => item.name === sessionCookie,
  )
  assert.ok(value?.httpOnly)
  return `${sessionCookie}=${value.value}`
}
async function rejectedCookie(value) {
  const socket = io(origin, {
    autoConnect: false,
    transports: ['websocket'],
    reconnection: false,
    timeout: 3000,
    extraHeaders: { Origin: origin, Cookie: value },
  })
  let timer
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('Rejection timed out')), 5000)
      socket.once('connect', () =>
        reject(new Error('Invalid session admitted')),
      )
      socket.once('connect_error', (error) => {
        if (
          error.message === 'UNAUTHENTICATED' &&
          socket.io.engine.transport.name === 'websocket'
        )
          resolve()
        else reject(new Error('Unexpected rejection'))
      })
      socket.connect()
    })
  } finally {
    clearTimeout(timer)
    socket.disconnect()
  }
}
async function installLossRelay(page) {
  // Relay genuine server frames, not mocked count/auth events. While blocked,
  // drop frames both ways and do not propagate a browser close to the server:
  // the old server socket must disappear through its own heartbeat timeout.
  await page.routeWebSocket('**/socket.io/**', (client) => {
    const server = client.connectToServer()
    const record = {
      admitted: false,
      counts: [],
      serverClosed: false,
      clientClosed: false,
      droppedPings: 0,
    }
    relays.push(record)
    client.onMessage((message) => {
      if (!blocked) server.send(message)
    })
    server.onMessage((message) => {
      packet(record, message)
      if (blocked) {
        if (message === '2') record.droppedPings++
      } else client.send(message)
    })
    client.onClose(() => {
      record.clientClosed = true
      if (!blocked && !record.serverClosed) void server.close()
    })
    server.onClose(() => {
      record.serverClosed = true
      if (!record.clientClosed) void client.close()
    })
  })
}

try {
  await admin.query(`CREATE SCHEMA ${schema}`)
  createdSchema = true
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
  await startProduction()
  browser = await chromium.launch({ headless: true })
  const a = await browser.newContext()
  const b = await browser.newContext()
  const anonymous = await browser.newContext()
  const a1 = await tab(a)
  let a2 = await tab(a)
  const b1 = await tab(b)
  const monitor = await tab(anonymous)

  await check.withSignedOutSession(
    'two same-browser tabs plus an independent browser; actual HTTP 101 upgrades',
    async () => {
      await login(a1)
      await a2.goto(`${origin}/orders`)
      await Promise.all([live(a1, 2), live(a2, 2)])
      await login(b1)
      await stable([a1, a2, b1], 3)
      for (const page of [a1, a2, b1])
        assert.equal(wire.get(page).upgrades(), 1)
      assert.equal(loginPosts, 2)
    },
  )
  await check.withSignedOutSession(
    'anonymous login and monitoring never change the count',
    async () => {
      await monitor.goto(`${origin}/login`)
      await expect(monitor.locator('#username')).toBeVisible()
      await monitor.waitForFunction(() =>
        Boolean(document.querySelector('#__nuxt')?.__vue_app__),
      )
      for (let i = 0; i < 5; i++) await health()
      await pause(500)
      assert.equal(wire.get(monitor).records.length, 0)
      await stable([a1, a2, b1], 3)
    },
  )
  await check(
    'tab close removes only that tab; replacement counts once',
    async () => {
      await a2.close()
      await stable([a1, b1], 2)
      a2 = await tab(a)
      await installLossRelay(a2)
      await a2.goto(`${origin}/orders`)
      await live(a2, 3)
      await Promise.all([live(a1, 3), live(b1, 3)])
      assert.equal(
        relays.filter((record) => record.admitted && !record.serverClosed)
          .length,
        1,
      )
    },
  )
  await check(
    'silent WebSocket loss is removed by the unmodified server heartbeat',
    async () => {
      const old = relays.find(
        (record) => record.admitted && !record.serverClosed,
      )
      assert.equal(old.pingInterval, 25000)
      assert.equal(old.pingTimeout, 20000)
      const started = Date.now()
      blocked = true
      await live(b1, 2, old.pingInterval + old.pingTimeout + 10000)
      await expect.poll(() => old.serverClosed, { timeout: 5000 }).toBe(true)
      assert.ok(old.droppedPings >= 1)
      await expect(a2.getByTestId('tab-counter')).toHaveAttribute(
        'data-state',
        'unavailable',
        { timeout: 5000 },
      )
      await expect(a2.getByTestId('tab-count')).toHaveCount(0)
      await expect(a2.getByTestId('protected-orders')).toBeVisible()
      assert.ok(Date.now() - started >= old.pingTimeout - 1000)
      console.log(
        `Heartbeat removal observed after ${Date.now() - started} ms (25 s ping / 20 s timeout)`,
      )
    },
  )
  await check(
    'restoring frame delivery converges without duplicate admitted sockets',
    async () => {
      blocked = false
      await Promise.all([
        live(a1, 3, 35000),
        live(a2, 3, 35000),
        live(b1, 3, 35000),
      ])
      await pause(2000)
      assert.equal(
        relays.filter((record) => record.admitted && !record.serverClosed)
          .length,
        1,
      )
      assert.equal(loginPosts, 2)
      // Relayed sockets are covered above; direct clients retain one namespace each.
      for (const page of [a1, b1])
        assert.equal(
          wire.get(page).records.filter((r) => r.admitted && !r.closed).length,
          1,
        )
    },
  )
  await check.withServerRestart(
    'two production restarts recover existing browser sessions without re-login',
    async () => {
      const originalCookie = await cookie(a)
      for (let round = 0; round < 2; round++) {
        await stopProduction()
        for (const page of [a1, a2, b1]) {
          await expect(page.getByTestId('tab-counter')).toHaveAttribute(
            'data-state',
            'unavailable',
            { timeout: 10000 },
          )
          await expect(page.getByTestId('tab-count')).toHaveCount(0)
          await expect(page.getByTestId('protected-orders')).toBeVisible()
        }
        await startProduction()
        await Promise.all([a1, a2, b1].map((page) => live(page, 3, 35000)))
        await stable([a1, b1], 3)
        assert.equal(
          relays.filter((record) => record.admitted && !record.serverClosed)
            .length,
          1,
        )
        assert.equal(await cookie(a), originalCookie)
        assert.equal(loginPosts, 2)
      }
    },
  )
  await check.withSignedOutSession(
    'logout removes both same-browser sockets but not the independent browser',
    async () => {
      const revoked = await cookie(a)
      await a1.getByRole('button', { name: 'Выйти', exact: true }).click()
      for (const page of [a1, a2]) {
        await expect(page).toHaveURL(`${origin}/login`, { timeout: 12000 })
        await expect(page.getByTestId('tab-counter')).toHaveCount(0)
        await expect(page.getByTestId('protected-orders')).toHaveCount(0)
      }
      await stable([b1], 1)
      await rejectedCookie(revoked)
      await live(b1, 1)
      assert.equal(
        (await b.request.get(`${origin}/api/auth/session`)).status(),
        200,
      )
    },
  )
  await check.withSignedOutSession(
    'server JWT expiry removes two tabs despite a delayed client expiry clock',
    async () => {
      const c = await browser.newContext()
      // Prevent voluntary local expiry from proving a server-side guarantee. Only
      // this browser's Date.now lags; server time, JWT lifetime and timers are real.
      await c.addInitScript(() => {
        const realNow = Date.now.bind(Date)
        Date.now = () => realNow() - 60000
      })
      const id = randomUUID()
      const exp = Math.floor(Date.now() / 1000) + 12
      const token = await signSessionToken(secret, id, exp - sessionSeconds)
      await database.query(
        'INSERT INTO auth_sessions(id, family_id, expires_at) VALUES ($1, $1, to_timestamp($2))',
        [id, exp],
      )
      await c.addCookies([
        {
          name: sessionCookie,
          value: token,
          url: origin,
          httpOnly: true,
          sameSite: 'Lax',
          expires: exp + 60,
        },
      ])
      const first = await tab(c)
      const second = await tab(c)
      await Promise.all(
        [first, second].map((page) => page.goto(`${origin}/orders`)),
      )
      await Promise.all([first, second, b1].map((page) => live(page, 3)))
      for (const page of [first, second]) {
        await expect(page).toHaveURL(`${origin}/login`, { timeout: 15000 })
        await expect(page.getByTestId('tab-counter')).toHaveCount(0)
        assert.ok(
          wire.get(page).records.some((record) => record.serverDisconnect),
        )
      }
      await stable([b1], 1)
      await rejectedCookie(`${sessionCookie}=${token}`)
      assert.equal(
        (await c.request.get(`${origin}/api/auth/session`)).status(),
        401,
      )
      assert.equal(
        (await b.request.get(`${origin}/api/auth/session`)).status(),
        200,
      )
      assert.equal(loginPosts, 2) // no renewal or silent re-login
      await c.close()
    },
  )
  assert.equal(wire.get(monitor).records.length, 0)
  assert.equal(wire.get(monitor).upgrades(), 0)
  assert.deepEqual(clientErrors, [])
  console.log(
    'PASS: isolated Stage 6 production/Chromium realtime gate; no runtime or hydration errors',
  )
} catch (error) {
  console.error(
    `Realtime browser gate failed during: ${phase} (credential details suppressed)`,
  )
  console.error(
    error.stack
      ?.split('\n')
      .filter((line) => /^\s+at /.test(line))
      .join('\n'),
  )
  if (clientErrors.length)
    console.error(
      'Browser diagnostic categories:',
      JSON.stringify(clientErrors),
    )
  process.exitCode = 1
} finally {
  blocked = false
  // Attempt every cleanup even if a preceding resource cannot close. Never
  // print driver/browser diagnostics that could include credentials or cookies.
  for (const [label, operation] of [
    ['browser', () => browser?.close()],
    ['production process', stopProduction],
    ['test pool', () => database.end()],
    [
      'test schema',
      () =>
        createdSchema && admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`),
    ],
    ['admin pool', () => admin.end()],
  ]) {
    try {
      await operation()
    } catch {
      console.error(`Realtime cleanup failed: ${label} (details suppressed)`)
      process.exitCode = 1
    }
  }
}
