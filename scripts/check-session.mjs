import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import pg from 'pg'
import { migrate } from '../server/database/migrate.mjs'
import { seedDemo, resetDemo } from '../server/database/demo.mjs'
import { checkInventorySsr } from './check-ssr.mjs'
import { checkPreferences } from './check-preferences.mjs'
import { checkOrders } from './check-orders.mjs'
import { checkOrderNavigation } from './check-order-navigation.mjs'
import { checkOrderCreation } from './check-order-creation.mjs'
import { checkProductCreation } from './check-product-creation.mjs'
import { checkProducts } from './check-products.mjs'
import { checkInventoryRefresh } from './check-inventory-refresh.mjs'
import { checkOverview } from './check-overview.mjs'
import { checkDemoReset } from './check-demo-reset.mjs'
import {
  checkWarehouseMap,
  mockWarehouseTiles,
} from './check-warehouse-map.mjs'
import { checkDeletion } from './check-deletion.mjs'
import { checkProductDeletion } from './check-product-deletion.mjs'
import { checkTabs } from './check-tabs.mjs'
import {
  observeBrowserContext,
  expectResourceError,
  withSignedOutSessionDiagnostics,
} from './browser-diagnostics.mjs'
import {
  signSessionToken,
  sessionCookie,
  sessionSeconds,
} from '../server/auth/tokens.mjs'

if (!process.env.TEST_DATABASE_URL) {
  console.error(
    'Set TEST_DATABASE_URL to isolated/local PostgreSQL, never the public demo. Build and install Playwright Chromium first.',
  )
  process.exit(1)
}
const schema = `session_${randomUUID().replaceAll('-', '')}`
const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL })
const url = new URL(process.env.TEST_DATABASE_URL)
url.searchParams.set('options', `-c search_path=${schema}`)
const database = new pg.Pool({ connectionString: url.href })
const secret = randomBytes(48).toString('base64url')
let child, browser, origin
let phase = 'setup'
const clientErrors = []

async function check(name, operation) {
  phase = name
  await operation()
}
check.withSignedOutSession = (name, operation) =>
  check(name, () => withSignedOutSessionDiagnostics(name, origin, operation))

async function page(context) {
  const tab = await context.newPage()
  tab.on('pageerror', () => clientErrors.push('pageerror'))
  tab.on('console', (message) => {
    if (/hydration/i.test(message.text())) clientErrors.push('hydration')
  })
  await tab.goto(`${origin}/login`)
  await expect(tab.locator('#username')).toBeVisible()
  // Wait for the browser controller to be installed, not merely SSR HTML.
  await tab.waitForFunction(() =>
    Boolean(document.querySelector('#__nuxt')?.__vue_app__),
  )
  return tab
}
async function fill(tab, password = 'demo-inventory-2026') {
  await tab.locator('#username').fill('demo')
  await tab.locator('#password').fill(password)
}
async function login(tab) {
  await fill(tab)
  await tab.locator('button[type="submit"]').click()
  await expect(tab).toHaveURL(`${origin}/orders`)
}
async function signedOut(tab) {
  await expect(tab).toHaveURL(`${origin}/login`, { timeout: 12000 })
}
async function stopProcess() {
  if (child?.pid && child.exitCode === null) {
    const ended = once(child, 'exit')
    child.kill('SIGTERM')
    const force = setTimeout(() => child.kill('SIGKILL'), 10000)
    try {
      await ended
    } finally {
      clearTimeout(force)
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
  child = spawn(process.execPath, ['runtime/server.mjs'], {
    stdio: 'ignore',
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      APP_ORIGIN: origin,
      DATABASE_URL: url.href,
      JWT_SECRET: secret,
      NODE_ENV: 'production',
    },
  })
  let spawnFailed = false
  child.on('error', () => {
    spawnFailed = true
  })
  let ready = false
  for (let i = 0; i < 100; i++) {
    if (spawnFailed || child.exitCode !== null) throw new Error('Server failed')
    try {
      if (
        (
          await fetch(`${origin}/api/health`, {
            signal: AbortSignal.timeout(500),
          })
        ).ok
      ) {
        ready = true
        break
      }
    } catch {
      /* Startup race. */
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  assert.equal(ready, true)
  browser = await chromium.launch({ headless: true })
  const createContext = browser.newContext.bind(browser)
  const realContext = async (options) => {
    const context = await createContext(options)
    observeBrowserContext(context, { errors: clientErrors, phase: () => phase })
    return context
  }
  // All regression contexts use local tiles, including incidental Overview visits.
  // The map helper may explicitly use the unmodified factory for one opt-in smoke check.
  browser.newContext = async (options) => {
    const context = await realContext(options)
    await mockWarehouseTiles(context)
    return context
  }
  const a = await browser.newContext()
  const b = await browser.newContext()
  let a1, a2, b1
  await check.withSignedOutSession(
    'unauthenticated SSR and invalid credentials',
    async () => {
      const response = await fetch(`${origin}/orders`, { redirect: 'manual' })
      assert.equal(response.status, 302)
      assert.equal(response.headers.get('location'), '/login')
      assert.ok(
        !(await response.text()).includes('data-testid="protected-orders"'),
      )
      a1 = await page(a)
      await fill(a1, 'incorrect')
      expectResourceError(a1, `${origin}/api/auth/login`, 401)
      await a1.locator('button[type="submit"]').click()
      await expect(a1.getByTestId('login-error')).toContainText('Неверное имя')
      await expect(a1.locator('#password')).toHaveValue('')
    },
  )
  await check.withSignedOutSession(
    'simultaneous cookieless login and duplicate submit',
    async () => {
      a2 = await page(a)
      let posts = 0
      await a.route('**/api/auth/login', async (route) => {
        posts++
        await new Promise((resolve) => setTimeout(resolve, 200))
        await route.continue()
      })
      await Promise.all([fill(a1), fill(a2)])
      await Promise.all(
        [a1, a2].map((tab) =>
          tab.evaluate(() => {
            const form = document.querySelector('form')
            form.requestSubmit()
            form.requestSubmit()
          }),
        ),
      )
      await Promise.all(
        [a1, a2].map((tab) => expect(tab).toHaveURL(`${origin}/orders`)),
      )
      assert.equal(posts, 1)
      assert.equal(
        (
          await database.query(
            'SELECT count(*)::integer AS count FROM auth_sessions WHERE NOT revoked',
          )
        ).rows[0].count,
        1,
      )
      await a.unroute('**/api/auth/login')
      b1 = await page(b)
      await login(b1)
    },
  )
  await checkTabs({ browser, origin, a1, a2, b1, check, clientErrors })
  await check(
    'authenticated SSR isolation and no token serialization',
    async () => {
      const cookie = (await a.cookies()).find(
        (value) => value.name === sessionCookie,
      )
      assert.equal(cookie.httpOnly, true)
      const responses = await Promise.all(
        Array.from({ length: 12 }, async (_, index) => {
          const response = await fetch(`${origin}/orders`, {
            redirect: 'manual',
            headers:
              index % 2 ? { Cookie: `${sessionCookie}=${cookie.value}` } : {},
          })
          const html = await response.text()
          assert.equal(response.status, index % 2 ? 200 : 302)
          assert.equal(
            html.includes('data-testid="protected-orders"'),
            Boolean(index % 2),
          )
          assert.ok(!html.includes(cookie.value))
          assert.match(response.headers.get('cache-control'), /no-store/)
          assert.match(response.headers.get('vary'), /Cookie/i)
          return response.status
        }),
      )
      assert.equal(responses.length, 12)
      const storage = await a1.evaluate(() =>
        JSON.stringify({
          local: { ...localStorage },
          session: { ...sessionStorage },
        }),
      )
      assert.ok(!storage.includes(cookie.value))
    },
  )
  await check(
    'real inventory SSR isolation on every protected route',
    async () => {
      const cookie = (await a.cookies()).find(
        (value) => value.name === sessionCookie,
      )
      await checkInventorySsr(origin, `${sessionCookie}=${cookie.value}`)
      const root = await a.request.get(`${origin}/`, { maxRedirects: 0 })
      assert.equal(root.status(), 302)
      assert.equal(root.headers().location, '/orders')
    },
  )
  await check(
    'protected navigation, reload and explicit inventory hydration',
    async () => {
      for (const path of ['products', 'overview', 'orders']) {
        const label = {
          products: 'Продукты',
          overview: 'Обзор',
          orders: 'Приходы',
        }[path]
        await a1
          .getByRole('navigation')
          .getByRole('link', { name: label, exact: true })
          .click()
        await expect(a1).toHaveURL(`${origin}/${path}`)
        await expect(a1.getByTestId(`protected-${path}`)).toBeVisible()
        await expect(
          a1
            .getByRole('navigation')
            .getByRole('link', { name: label, exact: true }),
        ).toHaveAttribute('aria-current', 'page')
        await a1.reload()
        await expect(a1.getByTestId(`protected-${path}`)).toBeVisible()
        await a1.waitForFunction(() =>
          Boolean(document.querySelector('#__nuxt')?.__vue_app__),
        )
        const state = await a1.evaluate(
          () =>
            document.querySelector('#__nuxt').__vue_app__.config
              .globalProperties.$store.state.inventory,
        )
        assert.equal(state.status, 'ready')
        assert.equal(state.resource, path === 'orders' ? 'orders' : 'products')
        assert.equal(
          state[path === 'orders' ? 'orders' : 'products'].length,
          path === 'orders' ? 6 : 20,
        )
      }
      await a1.setViewportSize({ width: 390, height: 844 })
      const navigation = a1.getByRole('navigation')
      await expect(
        navigation.getByRole('link', { name: 'Продукты', exact: true }),
      ).not.toBeVisible()
      await navigation.getByRole('button', { name: 'Навигация' }).click()
      await expect(navigation.getByRole('button')).toHaveAttribute(
        'aria-expanded',
        'true',
      )
      await navigation
        .getByRole('link', { name: 'Продукты', exact: true })
        .click()
      await expect(a1).toHaveURL(`${origin}/products`)
      await expect(navigation.getByRole('button')).toHaveAttribute(
        'aria-expanded',
        'false',
      )
      assert.equal(
        await a1.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      )
      await a1.setViewportSize({ width: 1280, height: 800 })
      await navigation
        .getByRole('link', { name: 'Приходы', exact: true })
        .click()
    },
  )
  await checkInventoryRefresh({ browser, origin, check })
  await checkProducts({
    browser,
    origin,
    cookie: `${sessionCookie}=${(await a.cookies()).find((value) => value.name === sessionCookie).value}`,
    check,
    clientErrors,
  })
  await checkOrders({
    browser,
    origin,
    cookie: `${sessionCookie}=${(await a.cookies()).find((value) => value.name === sessionCookie).value}`,
    check,
    clientErrors,
  })
  await checkOrderNavigation({
    browser,
    origin,
    cookie: `${sessionCookie}=${(await a.cookies()).find((value) => value.name === sessionCookie).value}`,
    check,
    clientErrors,
  })
  await checkWarehouseMap({
    browser,
    realContext,
    origin,
    cookie: `${sessionCookie}=${(await a.cookies()).find((value) => value.name === sessionCookie).value}`,
    check,
    clientErrors,
  })
  await checkOverview({
    browser,
    origin,
    database,
    cookie: `${sessionCookie}=${(await a.cookies()).find((value) => value.name === sessionCookie).value}`,
    check,
    clientErrors,
  })
  await checkDemoReset({
    browser,
    origin,
    database,
    check,
    clientErrors,
    cookie: `${sessionCookie}=${(await a.cookies()).find((value) => value.name === sessionCookie).value}`,
  })
  await checkProductCreation({
    browser,
    origin,
    database,
    cookie: `${sessionCookie}=${(await a.cookies()).find((value) => value.name === sessionCookie).value}`,
    check,
    clientErrors,
  })
  await checkOrderCreation({
    browser,
    origin,
    database,
    cookie: `${sessionCookie}=${(await a.cookies()).find((value) => value.name === sessionCookie).value}`,
    check,
    clientErrors,
  })
  await checkProductDeletion({
    browser,
    origin,
    database,
    cookie: `${sessionCookie}=${(await a.cookies()).find((value) => value.name === sessionCookie).value}`,
    check,
    clientErrors,
  })
  await checkDeletion({
    browser,
    origin,
    database,
    cookie: `${sessionCookie}=${(await a.cookies()).find((value) => value.name === sessionCookie).value}`,
    check,
    clientErrors,
  })
  await check(
    'trailing-slash and mixed-case protected routes load and hydrate inventory',
    async () => {
      for (const variant of [
        'orders/',
        'products/',
        'overview/',
        'Orders',
        'Products',
        'Overview/',
      ]) {
        const path = variant.replace(/\/$/, '').toLowerCase()
        const response = await b.request.get(`${origin}/${variant}`)
        assert.equal(response.status(), 200)
        const html = await response.text()
        assert.ok(html.includes(`data-testid="protected-${path}"`))
        if (path !== 'overview')
          assert.ok(
            html.includes(
              `data-${path === 'orders' ? 'order' : 'product'}-id=`,
            ),
          )
        await a1.goto(`${origin}/${variant}`)
        await a1.waitForFunction(() =>
          Boolean(document.querySelector('#__nuxt')?.__vue_app__),
        )
        await expect(a1.getByTestId(`protected-${path}`)).toBeVisible()
        assert.equal(
          await a1.evaluate(
            () =>
              document.querySelector('#__nuxt').__vue_app__.config
                .globalProperties.$store.state.inventory.status,
          ),
          'ready',
        )
      }
      await a1
        .getByRole('navigation')
        .getByRole('link', { name: 'Приходы', exact: true })
        .click()
      await expect(a1).toHaveURL(`${origin}/orders`)
    },
  )
  await check(
    'inventory failure clears stale rows and retry repairs state',
    async () => {
      await a.route('**/api/products', (route) =>
        route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ data: { code: 'SERVICE_UNAVAILABLE' } }),
        }),
      )
      await a1
        .getByRole('navigation')
        .getByRole('link', { name: 'Продукты', exact: true })
        .click()
      await expect(a1.getByRole('alert')).toContainText(
        'Не удалось загрузить данные',
      )
      assert.equal(await a1.locator('[data-product-id]').count(), 0)
      assert.equal(await a1.locator('[data-order-id]').count(), 0)
      await a.unroute('**/api/products')
      await a1.getByRole('button', { name: 'Повторить загрузку' }).click()
      await expect(a1.locator('[data-product-id]')).toHaveCount(20)
      await a1
        .getByRole('navigation')
        .getByRole('link', { name: 'Приходы', exact: true })
        .click()
    },
  )
  await check(
    'empty inventory SSR and navigation clear previous data',
    async () => {
      await expect(a1).toHaveURL(`${origin}/orders`)
      await expect(a1.locator('[data-order-id]')).toHaveCount(6)
      await database.query('DELETE FROM orders')
      try {
        for (const path of ['orders', 'products']) {
          const response = await b.request.get(`${origin}/${path}`)
          assert.equal(response.status(), 200)
          const html = await response.text()
          assert.ok(!html.includes('data-order-id='))
          assert.ok(!html.includes('data-product-id='))
          assert.ok(
            html.includes(
              path === 'orders' ? 'Приходов пока нет.' : 'Продуктов пока нет.',
            ),
          )
        }
        await a1.bringToFront()
        await a1.evaluate(() => window.dispatchEvent(new Event('focus')))
        await expect(a1.locator('[data-order-id]')).toHaveCount(0)
        await expect(
          a1.getByTestId('protected-orders').getByRole('status'),
        ).toContainText('Приходов пока нет.')
      } finally {
        await resetDemo(database)
      }
      await a1.reload()
      await expect(a1.locator('[data-order-id]')).toHaveCount(6)
    },
  )
  await check(
    'inventory SSR outage returns safe 503 with no stale rows',
    async () => {
      await database.query(
        'ALTER TABLE products RENAME TO products_unavailable',
      )
      try {
        const response = await b.request.get(`${origin}/products`)
        assert.equal(response.status(), 503)
        const html = await response.text()
        assert.ok(html.includes('Не удалось загрузить данные'))
        assert.ok(!html.includes('data-product-id='))
        assert.ok(!html.includes('products_unavailable'))
      } finally {
        await database.query(
          'ALTER TABLE products_unavailable RENAME TO products',
        )
      }
    },
  )
  await check.withSignedOutSession(
    'browser wake during navigation keeps destination inventory',
    async () => {
      const context = await browser.newContext()
      const tab = await page(context)
      await login(tab)
      await tab.bringToFront()
      await tab.waitForLoadState('networkidle')
      let release
      const held = new Promise((resolve) => {
        release = resolve
      })
      let requests = 0
      await context.route('**/api/products', async (route) => {
        requests++
        await held
        try {
          await route.continue()
        } catch {
          /* A newer load superseded this one. */
        }
      })
      try {
        await tab
          .getByRole('navigation')
          .getByRole('link', { name: 'Продукты', exact: true })
          .evaluate((link) => link.click())
        await expect.poll(() => requests).toBe(1)
        await tab.evaluate(async () => {
          window.dispatchEvent(new Event('focus'))
          // Wake revalidates the session before asking inventory to load. Keep
          // the destination GET pending until that shared check has completed;
          // releasing earlier tests an ordinary subsequent refresh, not overlap.
          await document
            .querySelector('#__nuxt')
            .__vue_app__.config.globalProperties.$session.refresh()
        })
        release()
        await expect(tab).toHaveURL(`${origin}/products`)
        await expect(tab.locator('[data-product-id]')).toHaveCount(20)
        await tab.waitForLoadState('networkidle')
        assert.equal(requests, 1, 'Wake shares the pending destination request')
      } finally {
        release()
        await context.close()
      }
    },
  )
  await check.withSignedOutSession(
    'logout discards an in-flight inventory response',
    async () => {
      const context = await browser.newContext()
      const tab = await page(context)
      await login(tab)
      let release, observed
      const held = new Promise((resolve) => {
        release = resolve
      })
      const started = new Promise((resolve) => {
        observed = resolve
      })
      await context.route('**/api/products', async (route) => {
        observed()
        await held
        try {
          await route.continue()
        } catch {
          /* Aborted on invalidation. */
        }
      })
      try {
        await tab
          .getByRole('navigation')
          .getByRole('link', { name: 'Продукты', exact: true })
          .evaluate((link) => link.click())
        await started
        await tab.getByRole('button', { name: 'Выйти', exact: true }).click()
        await signedOut(tab)
        release()
        const state = await tab.evaluate(
          () =>
            document.querySelector('#__nuxt').__vue_app__.config
              .globalProperties.$store.state,
        )
        assert.equal(state.session.status, 'anonymous')
        assert.deepEqual(state.inventory.orders, [])
        assert.deepEqual(state.inventory.products, [])
        await expect(tab.locator('[data-product-id]')).toHaveCount(0)
      } finally {
        release()
        await context.close()
      }
    },
  )
  await check.withSignedOutSession(
    'inventory API 401 clears session and protected rows',
    async () => {
      const context = await browser.newContext()
      const tab = await page(context)
      await login(tab)
      await context.route('**/api/products', async (route) => {
        // Session validation just succeeded; revoke before the protected data read.
        expectResourceError(tab, `${origin}/api/products`, 401)
        await context.request.post(`${origin}/api/auth/logout`, {
          headers: { Origin: origin, 'X-Inventory-Request': '1' },
        })
        await route.continue()
      })
      await tab
        .getByRole('navigation')
        .getByRole('link', { name: 'Продукты', exact: true })
        .click()
      await signedOut(tab)
      await expect(tab.locator('[data-order-id]')).toHaveCount(0)
      await expect(tab.locator('[data-product-id]')).toHaveCount(0)
      await context.close()
    },
  )
  await check.withSignedOutSession(
    'same-browser logout with independent browser preserved',
    async () => {
      await a1.getByRole('button', { name: 'Выйти', exact: true }).click()
      await Promise.all([signedOut(a1), signedOut(a2)])
      assert.equal(
        (await b.request.get(`${origin}/api/auth/session`)).status(),
        200,
      )
      await expect(b1.getByTestId('protected-orders')).toBeVisible()
    },
  )
  await check.withSignedOutSession(
    'storage-event fallback when BroadcastChannel is disabled',
    async () => {
      const context = await browser.newContext()
      await context.addInitScript(() => {
        Object.defineProperty(window, 'BroadcastChannel', {
          value: undefined,
          configurable: true,
        })
      })
      const first = await page(context)
      const second = await page(context)
      await login(first)
      await expect(second).toHaveURL(`${origin}/orders`)
      await first.getByRole('button', { name: 'Выйти', exact: true }).click()
      await Promise.all([signedOut(first), signedOut(second)])
      await context.close()
    },
  )
  await check.withSignedOutSession(
    'poll fallback when channels and storage are blocked',
    async () => {
      const context = await browser.newContext()
      await context.addInitScript(() => {
        Object.defineProperty(window, 'BroadcastChannel', {
          value: undefined,
          configurable: true,
        })
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('blocked')
          },
          configurable: true,
        })
      })
      const first = await page(context)
      const second = await page(context)
      await login(first)
      await expect(second).toHaveURL(`${origin}/orders`, { timeout: 12000 })
      await first.getByRole('button', { name: 'Выйти', exact: true }).click()
      await Promise.all([signedOut(first), signedOut(second)])
      await context.close()
    },
  )
  await check.withSignedOutSession(
    'missing Web Locks fails closed without issuing login',
    async () => {
      const context = await browser.newContext()
      await context.addInitScript(() => {
        Object.defineProperty(navigator, 'locks', {
          value: undefined,
          configurable: true,
        })
      })
      const tab = await page(context)
      let posts = 0
      tab.on('request', (request) => {
        if (request.url().endsWith('/api/auth/login')) posts++
      })
      await fill(tab)
      await tab.locator('button[type="submit"]').click()
      await expect(tab.getByTestId('login-error')).toContainText('Web Locks')
      assert.equal(posts, 0)
      await context.close()
    },
  )
  await check.withSignedOutSession(
    'stalled requests release pending state and Web Lock',
    async () => {
      const context = await browser.newContext()
      const tab = await page(context)
      await tab.waitForLoadState('networkidle')
      let release
      const held = new Promise((resolve) => {
        release = resolve
      })
      await context.route('**/api/auth/session', async (route) => {
        await held
        try {
          await route.abort()
        } catch {
          /* Request already timed out. */
        }
      })
      try {
        await fill(tab)
        await tab.locator('button[type="submit"]').click()
        await expect(tab.getByTestId('login-error')).toContainText(
          'Не удалось проверить сессию',
          { timeout: 12000 },
        )
        await expect(tab.locator('button[type="submit"]')).toBeEnabled()
        assert.equal(
          await tab.evaluate(async () =>
            (await navigator.locks.query()).held.some(
              (lock) => lock.name === 'inventory:session:mutation',
            ),
          ),
          false,
        )
      } finally {
        release()
        await context.close()
      }
    },
  )
  await check.withSignedOutSession(
    'session conflict recovery requires an explicit retry',
    async () => {
      const context = await browser.newContext()
      let attempts = 0
      await context.route('**/api/auth/login', async (route) => {
        attempts++
        if (attempts === 1)
          await route.fulfill({
            status: 409,
            contentType: 'application/json',
            body: JSON.stringify({ data: { code: 'LOGIN_SESSION_CHANGED' } }),
          })
        else await route.continue()
      })
      const tab = await page(context)
      await fill(tab)
      await tab.locator('button[type="submit"]').click()
      await expect(tab.getByTestId('login-error')).toContainText(
        'Сессия изменилась',
      )
      assert.equal(attempts, 1)
      await login(tab)
      assert.equal(attempts, 2)
      await context.close()
    },
  )
  await check(
    'service failure retains validated state and retry repairs it',
    async () => {
      await b.route('**/api/auth/session', (route) =>
        route.fulfill({
          status: 503,
          contentType: 'application/json',
          body: JSON.stringify({ data: { code: 'SERVICE_UNAVAILABLE' } }),
        }),
      )
      await b1.reload()
      await expect(b1.getByRole('alert')).toContainText(
        'Не удалось проверить сессию',
      )
      await expect(b1.getByTestId('protected-orders')).toBeVisible()
      await expect(b1).toHaveURL(`${origin}/orders`)
      await b.unroute('**/api/auth/session')
      await b1.getByRole('button', { name: 'Повторить проверку' }).click()
      await expect(b1.getByRole('alert')).toHaveCount(0)
    },
  )
  await check(
    'SSR database failure is a safe 503, not a login redirect',
    async () => {
      await database.query(
        'ALTER TABLE auth_sessions RENAME TO auth_sessions_unavailable',
      )
      try {
        const response = await b.request.get(`${origin}/orders`)
        assert.equal(response.status(), 503)
        const html = await response.text()
        assert.ok(!html.includes('data-testid="protected-orders"'))
        assert.ok(!html.includes('auth_sessions_unavailable'))
      } finally {
        await database.query(
          'ALTER TABLE auth_sessions_unavailable RENAME TO auth_sessions',
        )
      }
    },
  )
  await check.withSignedOutSession(
    'expiry clears both tabs without affecting another browser',
    async () => {
      const context = await browser.newContext()
      const id = randomUUID()
      const exp = Math.floor(Date.now() / 1000) + 5
      const token = await signSessionToken(secret, id, exp - sessionSeconds)
      await database.query(
        'INSERT INTO auth_sessions(id, family_id, expires_at) VALUES ($1, $1, to_timestamp($2))',
        [id, exp],
      )
      await context.addCookies([
        {
          name: sessionCookie,
          value: token,
          url: origin,
          httpOnly: true,
          sameSite: 'Lax',
          expires: exp,
        },
      ])
      const first = await context.newPage()
      const second = await context.newPage()
      await Promise.all(
        [first, second].map((tab) => tab.goto(`${origin}/orders`)),
      )
      await expect(first.getByTestId('protected-orders')).toBeVisible()
      await Promise.all([signedOut(first), signedOut(second)])
      assert.equal(
        (await b.request.get(`${origin}/api/auth/session`)).status(),
        200,
      )
      await context.close()
    },
  )
  await check.withSignedOutSession(
    'denied lock API permits logout but not new login',
    async () => {
      const context = await browser.newContext()
      const tab = await page(context)
      await login(tab)
      await tab.evaluate(() => {
        Object.defineProperty(navigator, 'locks', {
          configurable: true,
          value: {
            request: () =>
              Promise.reject(new DOMException('denied', 'SecurityError')),
          },
        })
      })
      let logouts = 0
      tab.on('request', (request) => {
        if (request.url().endsWith('/api/auth/logout')) logouts++
      })
      await tab.getByRole('button', { name: 'Выйти', exact: true }).click()
      await signedOut(tab)
      assert.equal(logouts, 1)
      await fill(tab)
      await tab.locator('button[type="submit"]').click()
      await expect(tab.getByTestId('login-error')).toContainText('Web Locks')
      await context.close()
    },
  )
  await checkPreferences({
    browser,
    origin,
    cookie: `${sessionCookie}=${(await b.cookies()).find((value) => value.name === sessionCookie).value}`,
    check,
    clientErrors,
  })
  if (clientErrors.length)
    console.error(
      'Browser diagnostic categories:',
      JSON.stringify(clientErrors),
    )
  assert.deepEqual(
    clientErrors,
    [],
    'No browser runtime/hydration errors expected',
  )
  console.log(
    'PASS: isolated Chromium session/inventory/tab-counter checks (SSR isolation, three live tabs, socket lifecycle/navigation/logout, login/logout/expiry, Orders details, Products filter, confirmed deletion/cascade and shared demo reset/exact baseline, uncertain outcomes and late POSTs, stale GET/navigation/logout races, visibility generations, keyboard focus/scrolling, RU/EN/UK, preferences, motion and no token exposure)',
  )
} catch (error) {
  if (clientErrors.length)
    console.error(
      'Browser diagnostic categories:',
      JSON.stringify(clientErrors),
    )
  console.error(
    `Session browser checks failed during: ${phase} (credential details suppressed)`,
  )
  console.error(
    error.stack
      ?.split('\n')
      .filter((line) => /^\s+at /.test(line))
      .join('\n'),
  )
  process.exitCode = 1
} finally {
  await browser?.close()
  await stopProcess()
  await database.end()
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
  await admin.end()
}
