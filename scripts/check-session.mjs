import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { chromium, expect } from '@playwright/test'
import pg from 'pg'
import { migrate } from '../server/database/migrate.mjs'
import { seedDemo } from '../server/database/demo.mjs'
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
  const a = await browser.newContext()
  const b = await browser.newContext()
  let a1, a2, b1
  await check('unauthenticated SSR and invalid credentials', async () => {
    const response = await fetch(`${origin}/orders`, { redirect: 'manual' })
    assert.equal(response.status, 302)
    assert.equal(response.headers.get('location'), '/login')
    assert.ok(
      !(await response.text()).includes('data-testid="protected-orders"'),
    )
    a1 = await page(a)
    await fill(a1, 'incorrect')
    await a1.locator('button[type="submit"]').click()
    await expect(a1.getByTestId('login-error')).toContainText('Неверное имя')
    await expect(a1.locator('#password')).toHaveValue('')
  })
  await check(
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
  await check(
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
  await check(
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
  await check(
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
  await check(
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
  await check(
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
  await check(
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
  await check('denied lock API permits logout but not new login', async () => {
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
  })
  assert.deepEqual(
    clientErrors,
    [],
    'No browser runtime/hydration errors expected',
  )
  console.log(
    'PASS: isolated Chromium session checks (SSR, login coordination, logout, fallback channels, conflicts, service failure, expiry and no token exposure)',
  )
} catch {
  console.error(
    `Session browser checks failed during: ${phase} (credential details suppressed)`,
  )
  process.exitCode = 1
} finally {
  await browser?.close()
  await stopProcess()
  await database.end()
  await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
  await admin.end()
}
