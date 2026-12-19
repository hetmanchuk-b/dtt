import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { expect } from '@playwright/test'
import { resetDemo } from '../server/database/demo.mjs'
import { withExpectedDiagnostic } from './browser-diagnostics.mjs'

const localeNames = { ru: 'Обзор', en: 'Overview', uk: 'Огляд' }

async function chartChunks() {
  const directory = '.output/public/_nuxt'
  const library = new Set()
  for (const file of await readdir(directory)) {
    if (!file.endsWith('.js')) continue
    const source = await readFile(join(directory, file), 'utf8')
    // Chart.js preserves this runtime diagnostic even when license comments and
    // exported class names have been stripped by the production minifier.
    if (source.includes('Canvas is already in use'))
      library.add(`/_nuxt/${file}`)
  }
  assert.ok(library.size, 'Build production Chart.js before this check')
  const adapter = new Set()
  for (const path of [
    '.nuxt/dist/server/client.manifest.json',
    '.nuxt/dist/server/client.manifest.mjs',
    '.output/server/chunks/build/client.manifest.mjs',
  ]) {
    let manifest
    try {
      manifest = path.endsWith('.json')
        ? JSON.parse(await readFile(path, 'utf8'))
        : (await import(pathToFileURL(join(process.cwd(), path)).href)).default
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ERR_MODULE_NOT_FOUND')
        continue
      throw error
    }
    for (const [key, entry] of Object.entries(manifest)) {
      if (
        /product-type-chart\.ts/.test(`${key} ${entry.src ?? ''}`) &&
        entry.file
      )
        adapter.add(`/_nuxt/${entry.file.replace(/^\/?_nuxt\//, '')}`)
    }
  }
  // Vite normally bundles the statically imported library into the lazy adapter.
  // A failed library dependency also exercises the adapter's real import rejection.
  const activation = adapter.size ? adapter : library
  return { library, activation, all: new Set([...library, ...adapter]) }
}

function groups(products) {
  const counts = new Map()
  for (const product of products)
    counts.set(product.type, (counts.get(product.type) ?? 0) + 1)
  return [...counts].sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  )
}

// Call from check-session.mjs while its session_* database and cookie are live.
// This helper owns its contexts; its independent logout never revokes the caller.
export async function checkOverview({
  browser,
  origin,
  cookie,
  database,
  check,
  clientErrors,
}) {
  assert.match(
    (await database.query('SELECT current_schema() AS name')).rows[0].name,
    /^session_[a-f0-9]{32}$/,
    'Overview deletion checks require the isolated session harness',
  )
  const chunks = await chartChunks()
  console.log('Overview production lazy chunks:', [...chunks.all].join(', '))
  const contexts = []
  let mutated = false
  async function context({
    authenticated = true,
    locale = 'ru',
    ...options
  } = {}) {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      ...options,
    })
    contexts.push(ctx)
    await ctx.addCookies([
      { name: 'inventory_locale', value: locale, url: origin },
      ...(authenticated
        ? [
            {
              name: 'inventory_session',
              value: cookie.split('=').slice(1).join('='),
              url: origin,
              httpOnly: true,
            },
          ]
        : []),
    ])
    return ctx
  }
  async function page(ctx) {
    const tab = await ctx.newPage()
    tab.on('pageerror', () => clientErrors.push('overview-pageerror'))
    tab.on('console', (message) => {
      if (/hydration/i.test(message.text()))
        clientErrors.push('overview-hydration')
    })
    return tab
  }
  const chart = (tab) => tab.getByTestId('product-type-chart')
  async function hydrated(tab) {
    await tab.waitForFunction(() =>
      Boolean(document.querySelector('#__nuxt')?.__vue_app__),
    )
  }
  async function navigate(tab, path) {
    await tab.getByRole('navigation').locator(`a[href="/${path}"]`).click()
    await expect(tab).toHaveURL(`${origin}/${path}`)
    await expect(tab.getByTestId(`protected-${path}`)).toBeVisible()
  }
  async function summary(tab, products) {
    await expect(tab.getByTestId('overview-summary')).toBeVisible()
    await expect(tab.getByTestId('overview-total')).toHaveText(
      String(products.length),
    )
    const rows = tab
      .getByTestId('overview-summary')
      .locator('[data-product-type]')
    await expect(rows).toHaveCount(groups(products).length)
    const actual = await rows.evaluateAll((elements) =>
      elements.map((element) => [
        element.dataset.productType,
        Number(element.querySelector('[data-testid="type-count"]').textContent),
      ]),
    )
    assert.deepEqual(actual, groups(products))
    assert.equal(
      actual.reduce((sum, [, count]) => sum + count, 0),
      products.length,
    )
  }
  async function pixels(tab) {
    return chart(tab)
      .locator('canvas')
      .evaluate((canvas) => {
        // Read from a dedicated probe canvas, not the rendering context. This
        // keeps the test from generating Chromium's repeated-readback warning.
        const probe = document.createElement('canvas')
        probe.width = canvas.width
        probe.height = canvas.height
        const context = probe.getContext('2d', { willReadFrequently: true })
        context.drawImage(canvas, 0, 0)
        const data = context.getImageData(0, 0, probe.width, probe.height).data
        let painted = 0
        let hash = 0
        for (let index = 0; index < data.length; index += 4) {
          if (data[index + 3]) painted++
          hash = (Math.imul(hash, 31) + data[index] + data[index + 3]) | 0
        }
        return { painted, hash, width: canvas.width, height: canvas.height }
      })
  }
  async function rendered(tab) {
    await expect(chart(tab)).toHaveAttribute('data-chart-status', 'ready')
    await expect(chart(tab).locator('canvas')).toHaveCount(1)
    await expect(chart(tab).locator('canvas')).toHaveAttribute(
      'aria-hidden',
      'true',
    )
    await expect
      .poll(async () => (await pixels(tab)).painted)
      .toBeGreaterThan(0)
    const box = await chart(tab).locator('canvas').boundingBox()
    assert.ok(
      box.width > 100 && box.height > 100,
      'Chart has stable usable sizing',
    )
  }
  const wake = (tab) =>
    tab.evaluate(() => window.dispatchEvent(new Event('focus')))
  const isChunk = (url, files = chunks.all) => files.has(new URL(url).pathname)
  async function installCleanupProbe(ctx) {
    await ctx.addInitScript(() => {
      // Observe native resources without replacing the renderer or its library.
      const observers = []
      const NativeObserver = window.ResizeObserver
      window.ResizeObserver = class extends NativeObserver {
        constructor(callback) {
          super(callback)
          this.probe = { targets: new Set(), chart: false }
          observers.push(this.probe)
        }
        observe(target, options) {
          this.probe.targets.add(target)
          this.probe.chart ||= Boolean(
            target.closest('[data-testid="product-type-chart"]'),
          )
          return super.observe(target, options)
        }
        unobserve(target) {
          this.probe.targets.delete(target)
          return super.unobserve(target)
        }
        disconnect() {
          this.probe.targets.clear()
          return super.disconnect()
        }
      }
      const listeners = []
      const add = EventTarget.prototype.addEventListener
      const remove = EventTarget.prototype.removeEventListener
      const capture = (options) =>
        typeof options === 'boolean' ? options : Boolean(options?.capture)
      EventTarget.prototype.addEventListener = function (
        type,
        listener,
        options,
      ) {
        if (this instanceof HTMLCanvasElement)
          listeners.push({
            target: this,
            type,
            listener,
            capture: capture(options),
            active: true,
          })
        return add.call(this, type, listener, options)
      }
      EventTarget.prototype.removeEventListener = function (
        type,
        listener,
        options,
      ) {
        for (const entry of listeners)
          if (
            entry.target === this &&
            entry.type === type &&
            entry.listener === listener &&
            entry.capture === capture(options)
          )
            entry.active = false
        return remove.call(this, type, listener, options)
      }
      window.__overviewProbe = { observers, listeners }
    })
  }
  async function disposed(tab) {
    await expect(tab.getByTestId('product-type-chart')).toHaveCount(0)
    await expect
      .poll(() =>
        tab.evaluate(() => {
          const { observers, listeners } = window.__overviewProbe
          return (
            observers.filter((entry) => entry.chart && entry.targets.size)
              .length +
            listeners.filter(
              (entry) => entry.active && !entry.target.isConnected,
            ).length
          )
        }),
      )
      .toBe(0)
  }
  try {
    const main = await context({ reducedMotion: 'reduce' })
    const productsResponse = await main.request.get(`${origin}/api/products`)
    assert.equal(productsResponse.status(), 200)
    const all = (await productsResponse.json()).products
    assert.ok(
      all.length,
      'Run Overview checks before destructive empty-data checks',
    )
    await check('Overview anonymous SSR stays protected', async () => {
      const response = await fetch(`${origin}/overview`, { redirect: 'manual' })
      assert.equal(response.status, 302)
      assert.equal(response.headers.get('location'), '/login')
      assert.ok(
        !(await response.text()).includes('data-testid="overview-summary"'),
      )
    })
    await check.withSignedOutSession(
      'production chart chunks stay absent on idle Login, Orders and Products',
      async () => {
        for (const path of ['login', 'orders', 'products']) {
          const ctx = await context({ authenticated: path !== 'login' })
          const tab = await page(ctx)
          const fetched = []
          tab.on('request', (request) => {
            if (isChunk(request.url()))
              fetched.push(new URL(request.url()).pathname)
          })
          await tab.goto(`${origin}/${path}`)
          await hydrated(tab)
          await tab.waitForLoadState('networkidle')
          // Nuxt's visible-link idle prefetch must have an opportunity to run.
          await tab.waitForTimeout(2000)
          assert.deepEqual(fetched, [], `No chart prefetch on ${path}`)
          await ctx.close()
        }
      },
    )
    await check(
      'Overview real summary SSR and Chart.js render in RU/EN/UK',
      async () => {
        for (const locale of ['ru', 'en', 'uk']) {
          const ssr = await context({ locale, javaScriptEnabled: false })
          const serverTab = await page(ssr)
          const response = await serverTab.goto(`${origin}/overview`)
          assert.equal(response.status(), 200)
          await expect(serverTab.locator('html')).toHaveAttribute(
            'lang',
            locale,
          )
          await expect(serverTab.locator('h1')).toHaveText(localeNames[locale])
          await summary(serverTab, all)
          assert.ok(
            !(await response.text()).includes(
              cookie.split('=').slice(1).join('='),
            ),
          )
          await ssr.close()
          const ctx = await context({ locale, reducedMotion: 'reduce' })
          await ctx.addInitScript((locale) => {
            if (location.origin === 'null') return
            localStorage.setItem('inventory:locale', locale)
            localStorage.setItem('inventory:product-type', 'Monitors')
          }, locale)
          const tab = await page(ctx)
          const fetched = new Set()
          tab.on('request', (request) =>
            fetched.add(new URL(request.url()).pathname),
          )
          await tab.goto(`${origin}/overview`)
          await hydrated(tab)
          await summary(tab, all)
          await rendered(tab)
          assert.ok(
            [...chunks.library].some((path) => fetched.has(path)),
            'Real production Chart.js chunk loaded on Overview',
          )
          await tab
            .getByTestId('locale-select')
            .selectOption(locale === 'en' ? 'uk' : 'en')
          await summary(tab, all)
          await rendered(tab)
          await ctx.close()
        }
      },
    )
    await check(
      'Overview pending/error/empty states stay distinct in RU/EN/UK while map and reset survive',
      async () => {
        for (const [locale, loading, unavailable, empty] of [
          [
            'ru',
            'Загрузка данных…',
            'Не удалось загрузить данные.',
            'Продуктов пока нет.',
          ],
          [
            'en',
            'Loading data…',
            'Could not load data.',
            'There are no products yet.',
          ],
          [
            'uk',
            'Завантаження даних…',
            'Не вдалося завантажити дані.',
            'Продуктів поки немає.',
          ],
        ]) {
          const ctx = await context({ locale, reducedMotion: 'reduce' })
          const first = await page(ctx)
          let release
          const held = new Promise((resolve) => {
            release = resolve
          })
          try {
            await first.goto(`${origin}/overview`)
            await rendered(first)
            await first.waitForLoadState('networkidle')
            let mode = 'error'
            await first.route('**/api/products', async (route) => {
              if (mode === 'error') {
                await held
                return route.fulfill({
                  status: 503,
                  contentType: 'application/json',
                  body: '{}',
                })
              }
              return route.fulfill({
                status: 200,
                contentType: 'application/json',
                body: JSON.stringify({
                  products: [],
                  types: [],
                  countsByType: {},
                }),
              })
            })
            await wake(first)
            await expect(first.locator('.inventory-content')).toContainText(
              loading,
            )
            await expect(first.getByTestId('overview-summary')).toHaveCount(0)
            await expect(chart(first)).toHaveCount(0)
            release()
            await expect(
              first.locator('.inventory-content [role="alert"]'),
            ).toContainText(unavailable)
            await expect(first.getByTestId('overview-summary')).toHaveCount(0)
            mode = 'empty'
            await first.locator('.inventory-content button').click()
            await summary(first, [])
            await expect(first.getByTestId('overview-summary')).toContainText(
              empty,
            )
            await expect(chart(first)).toHaveCount(0)
            await expect(first.getByTestId('warehouse-map')).toHaveAttribute(
              'data-map-status',
              'ready',
            )
            await expect(first.getByTestId('open-demo-reset')).toBeEnabled()
          } finally {
            release()
            await ctx.close()
          }
        }
      },
    )
    await installCleanupProbe(main)
    const tab = await page(main)
    await check(
      'Overview narrow reduced-motion chart, route return and native resource teardown',
      async () => {
        await tab.goto(`${origin}/orders`)
        await hydrated(tab)
        await navigate(tab, 'overview')
        await rendered(tab)
        assert.ok(
          await tab.evaluate(() =>
            window.__overviewProbe.observers.some(
              (entry) => entry.chart && entry.targets.size > 0,
            ),
          ),
          'Native probe observed a live responsive chart before checking teardown',
        )
        await tab.setViewportSize({ width: 390, height: 844 })
        await rendered(tab)
        await expect
          .poll(() =>
            tab.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          )
          .toBe(true)
        const artifact = join(tmpdir(), 'inventory-overview-narrow.png')
        await tab.screenshot({ path: artifact, fullPage: true })
        console.log(`Overview visual artifact: ${artifact}`)
        const canvas = await chart(tab).locator('canvas').elementHandle()
        await tab.waitForTimeout(100)
        const first = await pixels(tab)
        await tab.waitForTimeout(350)
        assert.deepEqual(
          await pixels(tab),
          first,
          'Reduced-motion chart does not keep animating',
        )
        // Use the wide navigation to leave without changing the mobile menu contract.
        await tab.setViewportSize({ width: 1280, height: 900 })
        await navigate(tab, 'products')
        await disposed(tab)
        assert.equal(
          await canvas.evaluate((element) => element.isConnected),
          false,
        )
        await navigate(tab, 'overview')
        await rendered(tab)
        assert.equal(
          await chart(tab)
            .locator('canvas')
            .evaluate((element, old) => element === old, canvas),
          false,
        )
        await canvas.dispose()
      },
    )
    await check(
      'real isolated deletion refreshes Overview on wake and route return',
      async () => {
        const before = await pixels(tab)
        const canvas = await chart(tab).locator('canvas').elementHandle()
        const order = all[0].order
        mutated = true
        const response = await main.request.delete(
          `${origin}/api/orders/${order}`,
          {
            headers: { Origin: origin, 'X-Inventory-Request': '1' },
          },
        )
        assert.equal(response.status(), 200)
        const remaining = all.filter((product) => product.order !== order)
        await wake(tab)
        await summary(tab, remaining)
        await rendered(tab)
        assert.equal(
          await chart(tab)
            .locator('canvas')
            .evaluate((element, old) => element === old, canvas),
          false,
          'Existing inventory wake hides the pending read and disposes the old chart',
        )
        await expect
          .poll(async () => (await pixels(tab)).hash)
          .not.toBe(before.hash)
        await navigate(tab, 'orders')
        await disposed(tab)
        await navigate(tab, 'overview')
        await summary(tab, remaining)
        await rendered(tab)
        await canvas.dispose()
        await resetDemo(database)
        mutated = false
      },
    )
    await check(
      'real lazy import failure keeps summary and recovers via chart Retry',
      async () => {
        const ctx = await context({ reducedMotion: 'reduce' })
        const first = await page(ctx)
        let failed = 0
        await ctx.route('**/_nuxt/*.js*', (route) => {
          if (isChunk(route.request().url(), chunks.activation)) {
            failed++
            return route.abort('failed')
          }
          return route.continue()
        })
        await first.goto(`${origin}/orders`)
        await hydrated(first)
        await navigate(first, 'overview')
        await expect(chart(first)).toHaveAttribute('data-chart-status', 'error')
        assert.ok(failed > 0, 'A real lazy module request was rejected')
        await summary(first, all)
        await expect(first.getByTestId('chart-retry')).toBeEnabled()
        await ctx.unroute('**/_nuxt/*.js*')
        await first.getByTestId('chart-retry').click()
        await rendered(first)
        await summary(first, all)
        await ctx.close()
      },
    )
    await check(
      'real canvas render failure preserves summary and retries cleanly',
      async () => {
        const ctx = await context({ reducedMotion: 'reduce' })
        await ctx.addInitScript(() => {
          const getContext = HTMLCanvasElement.prototype.getContext
          window.__denyChartContext = true
          HTMLCanvasElement.prototype.getContext = function (...args) {
            if (
              window.__denyChartContext &&
              this.closest('[data-testid="product-type-chart"]')
            )
              return null
            return getContext.apply(this, args)
          }
        })
        const first = await page(ctx)
        const expected = {
          type: 'error',
          source: `${origin}${[...chunks.library][0]}`,
          text: /^Failed to create chart: can't acquire context from the given item$/,
        }
        await withExpectedDiagnostic(first, expected, async () => {
          await first.goto(`${origin}/overview`)
          await expect(chart(first)).toHaveAttribute(
            'data-chart-status',
            'error',
          )
        })
        await summary(first, all)
        await withExpectedDiagnostic(first, expected, async () => {
          await first.getByTestId('chart-retry').click()
          await expect(chart(first)).toHaveAttribute(
            'data-chart-status',
            'error',
          )
        })
        await first.evaluate(() => {
          window.__denyChartContext = false
        })
        await first.getByTestId('chart-retry').click()
        await rendered(first)
        await summary(first, all)
        await ctx.close()
      },
    )
    for (const operation of ['navigate', 'logout'])
      await check.withSignedOutSession(
        `late real chart import is ignored after ${operation}`,
        async () => {
          // A real login gives this context its own revocation family.
          const ctx = await context({
            authenticated: false,
            reducedMotion: 'reduce',
          })
          await installCleanupProbe(ctx)
          const first = await page(ctx)
          let release
          const held = new Promise((resolve) => {
            release = resolve
          })
          let started = 0
          const handlers = []
          await ctx.route('**/_nuxt/*.js*', (route) => {
            if (!isChunk(route.request().url(), chunks.activation))
              return route.continue()
            started++
            const handling = (async () => {
              await held
              try {
                await route.continue()
              } catch {
                /* Context/navigation may abort the import. */
              }
            })()
            handlers.push(handling)
            return handling
          })
          try {
            await first.goto(`${origin}/login`)
            await hydrated(first)
            await first.locator('#username').fill('demo')
            await first.locator('#password').fill('demo-inventory-2026')
            await first.locator('button[type="submit"]').click()
            await expect(first).toHaveURL(`${origin}/orders`)
            // A click's default load wait would wait for the intentionally held chunk.
            await first
              .getByRole('navigation')
              .locator('a[href="/overview"]')
              .evaluate((link) => link.click())
            await expect.poll(() => started).toBeGreaterThan(0)
            await expect(chart(first)).toHaveAttribute(
              'data-chart-status',
              'loading',
            )
            await summary(first, all)
            if (operation === 'navigate') await navigate(first, 'orders')
            else {
              await first
                .getByRole('button', { name: 'Выйти', exact: true })
                .click()
              await expect(first).toHaveURL(`${origin}/login`)
            }
            release()
            await Promise.all(handlers)
            await first.waitForLoadState('networkidle')
            await disposed(first)
            await expect(first.locator('canvas')).toHaveCount(0)
            if (operation === 'navigate') {
              await navigate(first, 'overview')
              await rendered(first)
            } else
              await expect(first.getByTestId('protected-overview')).toHaveCount(
                0,
              )
          } finally {
            release()
            await ctx.close()
          }
        },
      )
  } finally {
    try {
      await Promise.all(contexts.map((ctx) => ctx.close()))
    } finally {
      if (mutated) await resetDemo(database)
    }
  }
}
