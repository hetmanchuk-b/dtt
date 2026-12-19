import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { expect } from '@playwright/test'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const tilePattern = 'https://tile.openstreetmap.org/**'
// Deterministic local image: regression tests never pan/zoom/load-test OSM.
const tile = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
  'base64',
)
export async function mockWarehouseTiles(context) {
  await context.route(tilePattern, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/png',
      headers: { 'access-control-allow-origin': '*' },
      body: tile,
    }),
  )
}
async function mapChunks() {
  const files = new Set()
  const libraries = new Set()
  for (const file of await readdir('.output/public/_nuxt')) {
    if (!/\.(js|css)$/.test(file)) continue
    const source = await readFile(`.output/public/_nuxt/${file}`, 'utf8')
    if (source.includes('Map container is already initialized.')) {
      assert.ok(
        !source.includes('Canvas is already in use'),
        'Leaflet and Chart.js must remain separate lazy library chunks',
      )
      files.add(`/_nuxt/${file}`)
      libraries.add(`/_nuxt/${file}`)
    }
    if (file.endsWith('.css') && source.includes('.leaflet-pane'))
      files.add(`/_nuxt/${file}`)
  }
  assert.ok(
    libraries.size && files.size > libraries.size,
    'Build lazy Leaflet JS and CSS first',
  )
  return { files, libraries }
}
export async function checkWarehouseMap({
  browser,
  realContext,
  origin,
  cookie,
  check,
  clientErrors,
}) {
  const chunks = await mapChunks()
  console.log(
    'Warehouse production lazy code/styles:',
    [...chunks.files].join(', '),
  )
  const contexts = []
  const widget = (tab) => tab.getByTestId('warehouse-map')
  async function context(options = {}, real = false) {
    const ctx = await (real
      ? realContext(options)
      : browser.newContext(options))
    contexts.push(ctx)
    await ctx.addCookies([
      {
        name: 'inventory_session',
        value: cookie.split('=').slice(1).join('='),
        url: origin,
        httpOnly: true,
      },
      { name: 'inventory_locale', value: options.locale ?? 'ru', url: origin },
    ])
    return ctx
  }
  async function page(ctx) {
    const tab = await ctx.newPage()
    tab.on('pageerror', () => clientErrors.push('warehouse-pageerror'))
    tab.on('console', (message) => {
      if (/hydration/i.test(message.text()))
        clientErrors.push('warehouse-hydration')
    })
    return tab
  }
  const ready = (tab) =>
    expect(widget(tab)).toHaveAttribute('data-map-status', 'ready')
  async function navigate(tab, path) {
    const nav = tab.getByRole('navigation')
    const toggle = nav.getByRole('button', { name: 'Навигация', exact: true })
    if (
      (await toggle.isVisible()) &&
      (await toggle.getAttribute('aria-expanded')) === 'false'
    )
      await toggle.click()
    await nav.locator(`a[href="/${path}"]`).click()
    await expect(tab).toHaveURL(`${origin}/${path}`)
  }
  try {
    await check(
      'map JS/CSS/tiles stay deferred on idle unrelated routes including link prefetch',
      async () => {
        for (const path of ['login', 'orders', 'products']) {
          const ctx = await context()
          const tab = await page(ctx)
          const fetched = []
          tab.on('request', (request) => {
            const url = new URL(request.url())
            if (
              chunks.files.has(url.pathname) ||
              url.hostname === 'tile.openstreetmap.org' ||
              /marker-(icon|shadow)/.test(url.pathname)
            )
              fetched.push(url.href)
          })
          await tab.goto(`${origin}/${path}`)
          await tab.waitForLoadState('networkidle')
          await tab.waitForTimeout(2000)
          assert.deepEqual(fetched, [], `No map prefetch on ${path}`)
          await ctx.close()
        }
      },
    )
    await check(
      'map SSR text, real Leaflet marker/attribution and hydration work in RU/EN/UK',
      async () => {
        for (const locale of ['ru', 'en', 'uk']) {
          const ctx = await context({ locale })
          await ctx.addInitScript((locale) => {
            if (location.origin !== 'null')
              localStorage.setItem('inventory:locale', locale)
          }, locale)
          const response = await ctx.request.get(`${origin}/overview`)
          const html = await response.text()
          assert.ok(
            html.includes('warehouse-test-data') &&
              html.includes('51.508, -0.128'),
          )
          const tab = await page(ctx)
          const fetched = new Set()
          tab.on('request', (request) =>
            fetched.add(new URL(request.url()).pathname),
          )
          await tab.goto(`${origin}/overview`)
          await ready(tab)
          assert.ok(
            [...chunks.files].every((file) => fetched.has(file)),
            'JS and CSS loaded on activation',
          )
          await expect(widget(tab).locator('.warehouse-pin')).toHaveCount(1)
          await expect(
            widget(tab).locator('.leaflet-control-attribution'),
          ).toContainText('OpenStreetMap')
          await expect(
            widget(tab).locator(
              'a[href="https://www.openstreetmap.org/copyright"]',
            ),
          ).toBeVisible()
          await expect(tab.getByTestId('warehouse-location')).toContainText(
            '51.508, -0.128',
          )
          await tab.getByTestId('locale-select').selectOption('en')
          await expect(widget(tab).locator('.warehouse-pin')).toHaveAttribute(
            'aria-label',
            /Test data: a fictional warehouse/,
          )
          await expect(
            widget(tab).locator('.leaflet-control-zoom-in'),
          ).toHaveAttribute('aria-label', 'Zoom in')
          await ctx.close()
        }
      },
    )
    await check(
      'narrow map keyboard, page scroll, repeat route entry and native listener teardown',
      async () => {
        const ctx = await context({
          viewport: { width: 390, height: 844 },
          reducedMotion: 'reduce',
        })
        await ctx.addInitScript(
          (libraries) => {
            const entries = []
            const add = EventTarget.prototype.addEventListener
            const remove = EventTarget.prototype.removeEventListener
            EventTarget.prototype.addEventListener = function (
              type,
              listener,
              options,
            ) {
              if (
                this === window ||
                this === document ||
                (this instanceof Element && this.closest('.map-surface'))
              )
                entries.push({
                  target: this,
                  type,
                  listener,
                  active: true,
                  map: libraries.some((file) =>
                    new Error().stack.includes(file),
                  ),
                })
              return add.call(this, type, listener, options)
            }
            EventTarget.prototype.removeEventListener = function (
              type,
              listener,
              options,
            ) {
              for (const entry of entries)
                if (
                  entry.target === this &&
                  entry.type === type &&
                  entry.listener === listener
                )
                  entry.active = false
              return remove.call(this, type, listener, options)
            }
            window.__mapListeners = entries
          },
          [...chunks.libraries],
        )
        const tab = await page(ctx)
        await tab.goto(`${origin}/overview`)
        await ready(tab)
        const surface = widget(tab).locator('.map-surface')
        await surface.focus()
        await expect(surface).toBeFocused()
        const before = await surface
          .locator('.leaflet-map-pane')
          .getAttribute('style')
        await tab.keyboard.press('ArrowRight')
        await expect(surface.locator('.leaflet-map-pane')).not.toHaveAttribute(
          'style',
          before,
        )
        await tab.keyboard.press('Tab')
        await expect(surface).not.toBeFocused()
        await surface.scrollIntoViewIfNeeded()
        const scroll = await tab.evaluate(() => window.scrollY)
        await surface.hover()
        await tab.mouse.wheel(0, -180)
        await expect
          .poll(() => tab.evaluate(() => window.scrollY))
          .toBeLessThan(scroll)
        assert.ok(
          await tab.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          'No horizontal overflow',
        )
        const artifact = join(tmpdir(), 'inventory-warehouse-narrow.png')
        await widget(tab).screenshot({ path: artifact })
        console.log('Warehouse visual artifact:', artifact)
        assert.ok(
          await tab.evaluate(() =>
            window.__mapListeners.some((entry) => entry.map && entry.active),
          ),
          'Native Leaflet listeners were observed',
        )
        for (let entry = 0; entry < 2; entry++) {
          await navigate(tab, 'orders')
          await expect(widget(tab)).toHaveCount(0)
          assert.equal(
            await tab.evaluate(
              () =>
                window.__mapListeners.filter(
                  (entry) =>
                    entry.map &&
                    entry.active &&
                    (entry.target === window ||
                      entry.target === document ||
                      (entry.target instanceof Element &&
                        entry.target.classList.contains('map-surface'))),
                ).length,
            ),
            0,
          )
          await navigate(tab, 'overview')
          await ready(tab)
          await expect(widget(tab).locator('.warehouse-pin')).toHaveCount(1)
        }
        await ctx.close()
      },
    )
    await check(
      'tile denial preserves text/chart, removes failed map and supports explicit Retry',
      async () => {
        for (const [locale, failure] of [
          ['ru', 'Карта недоступна.'],
          ['en', 'Map unavailable.'],
          ['uk', 'Карта недоступна.'],
        ]) {
          const ctx = await context({ locale, reducedMotion: 'reduce' })
          await ctx.route(tilePattern, (route) =>
            route.abort('blockedbyclient'),
          )
          const tab = await page(ctx)
          await tab.goto(`${origin}/overview`)
          await expect(widget(tab)).toHaveAttribute('data-map-status', 'error')
          await expect(widget(tab)).toContainText(failure)
          await expect(tab.getByTestId('warehouse-location')).toBeVisible()
          await expect(tab.getByTestId('open-demo-reset')).toBeEnabled()
          await expect(tab.getByTestId('product-type-chart')).toHaveAttribute(
            'data-chart-status',
            'ready',
          )
          await expect(widget(tab).locator('.warehouse-pin')).toHaveCount(0)
          await ctx.unroute(tilePattern)
          await mockWarehouseTiles(ctx)
          await tab.getByTestId('map-retry').focus()
          await tab.keyboard.press('Enter')
          await ready(tab)
          await expect(widget(tab).locator('.warehouse-pin')).toHaveCount(1)
          await ctx.close()
        }
      },
    )
    await check(
      'map import rejection preserves fallback and retries independently',
      async () => {
        const ctx = await context()
        await ctx.route('**/_nuxt/*.js', (route) =>
          chunks.libraries.has(new URL(route.request().url()).pathname)
            ? route.abort('failed')
            : route.continue(),
        )
        const tab = await page(ctx)
        await tab.goto(`${origin}/orders`)
        await navigate(tab, 'overview')
        await expect(widget(tab)).toHaveAttribute('data-map-status', 'error')
        await expect(tab.getByTestId('warehouse-location')).toBeVisible()
        await ctx.unroute('**/_nuxt/*.js')
        await tab.getByTestId('map-retry').click()
        await ready(tab)
        await ctx.close()
      },
    )
    await check.withSignedOutSession(
      'late map imports after navigation/logout never initialize a detached widget',
      async () => {
        for (const destination of ['orders', 'logout']) {
          const ctx = await context()
          await ctx.clearCookies()
          const tab = await page(ctx)
          await tab.goto(`${origin}/login`)
          await tab.waitForFunction(() =>
            Boolean(document.querySelector('#__nuxt')?.__vue_app__),
          )
          await tab.locator('#username').fill('demo')
          await tab.locator('#password').fill('demo-inventory-2026')
          await tab.locator('button[type="submit"]').click()
          await expect(tab).toHaveURL(`${origin}/orders`)
          let release
          const gate = new Promise((resolve) => {
            release = resolve
          })
          let requested
          const started = new Promise((resolve) => {
            requested = resolve
          })
          await ctx.route('**/_nuxt/*.js', async (route) => {
            if (!chunks.libraries.has(new URL(route.request().url()).pathname))
              return route.continue()
            requested()
            await gate
            await route.continue().catch(() => {})
          })
          const tiles = []
          tab.on('request', (request) => {
            if (request.url().startsWith('https://tile.openstreetmap.org/'))
              tiles.push(request.url())
          })
          await tab.goto(`${origin}/overview`, {
            waitUntil: 'domcontentloaded',
          })
          await started
          if (destination === 'logout') {
            await tab
              .getByRole('button', { name: 'Выйти', exact: true })
              .click()
            await expect(tab).toHaveURL(`${origin}/login`)
          } else await navigate(tab, destination)
          release()
          await tab.waitForLoadState('networkidle')
          await expect(widget(tab)).toHaveCount(0)
          assert.deepEqual(tiles, [])
          await ctx.close()
        }
      },
    )
    if (process.env.MAP_REAL_PROVIDER === '1')
      await check(
        'bounded real OSM viewport smoke check (no panning, zooming or cache bypass)',
        async () => {
          // No request routing: browser HTTP cache and native request headers are intact.
          const ctx = await context(
            { viewport: { width: 390, height: 844 } },
            true,
          )
          const tab = await page(ctx)
          const requests = []
          const responses = []
          tab.on('request', (request) => {
            if (request.url().startsWith('https://tile.openstreetmap.org/'))
              requests.push(request)
          })
          tab.on('response', (response) => {
            if (response.url().startsWith('https://tile.openstreetmap.org/'))
              responses.push(response)
          })
          await tab.goto(`${origin}/overview`)
          await ready(tab)
          assert.ok(
            requests.length > 0 && requests.length <= 12,
            'Only one small viewport requested',
          )
          for (const request of requests) {
            const headers = await request.allHeaders()
            assert.ok(headers.referer?.startsWith(origin))
            assert.ok(headers['user-agent'])
            assert.ok(
              !headers.cookie &&
                !headers.authorization &&
                !headers['x-inventory-request'],
            )
            assert.ok(!headers['cache-control'] && !headers.pragma)
          }
          assert.ok(responses.some((response) => response.status() === 200))
          console.log(
            `Real OSM coverage: one 390px viewport, ${requests.length} tile requests; native browser cache/Referer/UA, no app credentials.`,
          )
          await ctx.close()
        },
      )
    else
      console.log(
        'Real OSM provider not contacted; opt in with MAP_REAL_PROVIDER=1 for one bounded viewport check.',
      )
  } finally {
    for (const ctx of contexts) await ctx.close().catch(() => {})
  }
}
