import assert from 'node:assert/strict'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect } from '@playwright/test'
import { resetDemo } from '../server/database/demo.mjs'
import {
  baselineOrders,
  baselineProducts,
} from '../server/database/baseline.mjs'
import { moneyValue } from '../server/database/inventory.mjs'

function gate() {
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  return {
    resolve,
    get promise() {
      let timer
      return Promise.race([
        promise,
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Reset test gate timed out')),
            30000,
          )
        }),
      ]).finally(() => clearTimeout(timer))
    },
  }
}
export async function checkDemoReset({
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
    'Reset tests require the isolated session schema',
  )
  const contexts = []
  async function context(ownLogin = false) {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    })
    contexts.push(ctx)
    if (!ownLogin)
      await ctx.addCookies([
        {
          name: 'inventory_session',
          value: cookie.split('=').slice(1).join('='),
          url: origin,
          httpOnly: true,
        },
      ])
    return ctx
  }
  async function page(ctx, ownLogin = false) {
    const tab = await ctx.newPage()
    tab.on('pageerror', () => clientErrors.push('reset-pageerror'))
    tab.on('console', (message) => {
      if (/hydration/i.test(message.text()))
        clientErrors.push('reset-hydration')
    })
    if (ownLogin) {
      await tab.goto(`${origin}/login`)
      await tab.waitForFunction(() =>
        Boolean(document.querySelector('#__nuxt')?.__vue_app__),
      )
      await tab.locator('#username').fill('demo')
      await tab.locator('#password').fill('demo-inventory-2026')
      await tab.locator('button[type="submit"]').click()
      await expect(tab).toHaveURL(`${origin}/orders`)
    }
    return tab
  }
  async function visit(tab, path = 'overview') {
    await tab.goto(`${origin}/${path}`)
    await tab.waitForFunction(() =>
      Boolean(document.querySelector('#__nuxt')?.__vue_app__),
    )
    await tab.waitForLoadState('networkidle')
  }
  async function navigate(tab, path) {
    await tab.getByRole('navigation').locator(`a[href="/${path}"]`).click()
    await expect(tab).toHaveURL(`${origin}/${path}`)
  }
  const dialog = (tab) => tab.getByTestId('demo-reset-dialog')
  const reset = (tab) => tab.getByTestId('demo-reset')
  const confirm = (tab) => tab.getByTestId('confirm-demo-reset')
  async function open(tab) {
    await tab.getByTestId('open-demo-reset').click()
    await expect(dialog(tab)).toBeVisible()
  }
  async function restore(tab) {
    await open(tab)
    const completed = tab.waitForResponse(
      (response) =>
        response.url() === `${origin}/api/demo/reset` &&
        response.request().method() === 'POST',
    )
    await confirm(tab).click()
    assert.equal((await completed).status(), 200)
    await expect(dialog(tab)).not.toBeVisible()
    await expect(reset(tab)).toHaveAttribute('data-reset-outcome', 'restored')
    await expect(reset(tab)).toHaveAttribute('data-reset-refresh', 'ready')
    await expect(tab.getByTestId('overview-total')).toHaveText('20')
  }
  const wake = (tab) =>
    tab.evaluate(() => {
      // A distinct return to a tab, not another event in the previous wake burst.
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'hidden',
      })
      document.dispatchEvent(new Event('visibilitychange'))
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'visible',
      })
      document.dispatchEvent(new Event('visibilitychange'))
      window.dispatchEvent(new Event('focus'))
    })
  const mutationHeaders = { Origin: origin, 'X-Inventory-Request': '1' }
  async function api(ctx, path) {
    const response = await ctx.request.get(`${origin}/api/${path}`)
    assert.equal(response.status(), 200)
    return response.json()
  }
  async function remove(ctx, id) {
    assert.equal(
      (
        await ctx.request.delete(`${origin}/api/orders/${id}`, {
          headers: mutationHeaders,
        })
      ).status(),
      200,
    )
  }
  async function exactBaseline(ctx) {
    const { orders } = await api(ctx, 'orders')
    const { products, types } = await api(ctx, 'products')
    assert.equal(orders.length, 6)
    assert.equal(products.length, 20)
    assert.equal(types.length, 3)
    assert.deepEqual(
      products,
      baselineProducts.map((product) => ({
        ...product,
        date: new Date(product.date).toISOString(),
        orderTitle: baselineOrders.find((order) => order.id === product.order)
          .title,
        price: product.price.map(({ minor, ...price }) => ({
          value: moneyValue(minor),
          ...price,
        })),
      })),
    )
    for (const order of orders) {
      const baseline = baselineOrders.find((item) => item.id === order.id)
      assert.equal(order.title, baseline.title)
      assert.equal(order.date, new Date(baseline.date).toISOString())
      const owned = products.filter((product) => product.order === order.id)
      assert.equal(order.productCount, owned.length)
      for (const symbol of ['USD', 'UAH'])
        assert.equal(
          order.totals[symbol],
          moneyValue(
            owned
              .reduce(
                (total, product) =>
                  total +
                  BigInt(
                    product.price
                      .find((price) => price.symbol === symbol)
                      .value.replace('.', ''),
                  ),
                0n,
              )
              .toString(),
          ),
        )
    }
    assert.deepEqual(orders.find((order) => order.id === 6).totals, {
      USD: '0.00',
      UAH: '0.00',
    })
  }
  try {
    const ctx = await context()
    const tab = await page(ctx)
    await resetDemo(database)
    await check(
      'reset cancel/shared warning/focus/translations/narrow dialog send no POST',
      async () => {
        await visit(tab)
        let posts = 0
        tab.on('request', (request) => {
          if (request.url().endsWith('/api/demo/reset')) posts++
        })
        for (const [locale, warning] of [
          ['ru', 'для всех вкладок и всех пользователей'],
          ['en', 'for every tab and every user'],
          ['uk', 'для всіх вкладок і всіх користувачів'],
        ]) {
          await tab.getByTestId('locale-select').selectOption(locale)
          await open(tab)
          await expect(dialog(tab)).toContainText(warning)
          await expect(dialog(tab).locator('[autofocus]')).toBeFocused()
          await tab.keyboard.press('Escape')
          await expect(dialog(tab)).not.toBeVisible()
          await expect(tab.getByTestId('open-demo-reset')).toBeFocused()
        }
        await tab.getByTestId('locale-select').selectOption('ru')
        await tab.setViewportSize({ width: 390, height: 844 })
        await tab.emulateMedia({ reducedMotion: 'reduce' })
        await open(tab)
        // Chart.js resizes asynchronously after the viewport change. Capture a
        // settled narrow page, and fail rather than hiding persistent overflow.
        await expect
          .poll(() =>
            tab.evaluate(
              () => document.documentElement.scrollWidth <= innerWidth,
            ),
          )
          .toBe(true)
        const box = await dialog(tab).boundingBox()
        assert.ok(
          box.x >= 0 &&
            box.y >= 0 &&
            box.x + box.width <= 390 &&
            box.y + box.height <= 844,
        )
        assert.ok(
          await dialog(tab).evaluate(
            (node) => node.scrollWidth <= node.clientWidth,
          ),
        )
        const artifact = join(tmpdir(), 'inventory-demo-reset-narrow.png')
        await tab.screenshot({ path: artifact, fullPage: true })
        console.log('Demo reset visual artifact:', artifact)
        await tab.getByTestId('cancel-demo-reset').click()
        assert.equal(posts, 0)
        await tab.setViewportSize({ width: 1280, height: 900 })
      },
    )
    await check(
      'reset sends one exact POST, blocks pending dismissal and restores the versioned baseline',
      async () => {
        // Stage gate: keep one authenticated SPA through the full UI flow.
        await visit(tab, 'orders')
        await tab.locator('[data-delete-order-id="1"]').click()
        await expect(tab.getByTestId('delete-product-count')).toHaveText('4')
        await expect(tab.getByTestId('confirm-order-delete')).toBeEnabled()
        await tab.getByTestId('confirm-order-delete').click()
        await expect(tab.getByTestId('order-delete-dialog')).not.toBeVisible()
        await expect(tab.locator('[data-order-id]')).toHaveCount(5)
        await navigate(tab, 'overview')
        await expect(tab.getByTestId('overview-total')).toHaveText('16')
        await expect(tab.getByTestId('product-type-chart')).toHaveAttribute(
          'data-chart-status',
          'ready',
        )
        const started = gate(),
          release = gate(),
          handled = gate()
        let posts = 0
        await tab.route('**/api/demo/reset', async (route) => {
          posts++
          const request = route.request()
          assert.equal(request.method(), 'POST')
          assert.deepEqual(request.postDataJSON(), { confirm: true })
          assert.equal(request.headers()['x-inventory-request'], '1')
          started.resolve()
          await release.promise
          try {
            await route.continue()
          } finally {
            handled.resolve()
          }
        })
        try {
          await open(tab)
          await confirm(tab).click()
          await started.promise
          await tab.keyboard.press('Escape')
          await expect(dialog(tab)).toBeVisible()
          await expect(confirm(tab)).toBeDisabled()
          await expect(dialog(tab).locator('.dialog-status')).toBeFocused()
          await confirm(tab).evaluate((button) => {
            button.click()
            button.click()
          })
          release.resolve()
          await handled.promise
          await expect(reset(tab)).toHaveAttribute(
            'data-reset-refresh',
            'ready',
          )
          await expect(tab.getByTestId('overview-total')).toHaveText('20')
          await expect(tab.getByTestId('product-type-chart')).toHaveAttribute(
            'data-chart-status',
            'ready',
          )
          await expect(
            tab.locator('[data-product-type] [data-testid="type-count"]'),
          ).toHaveText(['6', '7', '7'])
          await expect(tab.getByTestId('warehouse-map')).toHaveAttribute(
            'data-map-status',
            'ready',
          )
          await expect(tab.locator('.warehouse-pin')).toHaveCount(1)
          assert.equal(posts, 1)
          await exactBaseline(ctx)
        } finally {
          release.resolve()
          await tab.unroute('**/api/demo/reset')
        }
        await navigate(tab, 'products')
        await expect(tab.locator('[data-product-id]')).toHaveCount(20)
        await navigate(tab, 'orders')
        await expect(tab.locator('[data-order-id]')).toHaveCount(6)
      },
    )
    await check(
      'confirmed reset discards held pre-reset GET/lastReady and failed reconciliation never shows an old chart',
      async () => {
        await remove(ctx, 1)
        await visit(tab)
        const started = gate(),
          release = gate(),
          handled = gate()
        let reads = 0
        await tab.route('**/api/products', async (route) => {
          if (++reads > 1)
            return route.fulfill({
              status: 503,
              contentType: 'application/json',
              body: '{}',
            })
          const response = await route.fetch()
          started.resolve()
          await release.promise
          try {
            await route.fulfill({ response })
          } catch {
            /* Reset aborted this old read. */
          } finally {
            handled.resolve()
          }
        })
        try {
          // Keep a preserve read in flight: the visible 16-product snapshot must not
          // become the reset's fallback or be joined by its follow-up read.
          await tab.evaluate(() => {
            void document
              .querySelector('#__nuxt')
              .__vue_app__.config.globalProperties.$inventory.load('products', {
                preserve: true,
              })
          })
          await started.promise
          await open(tab)
          await confirm(tab).click()
          await expect(reset(tab)).toHaveAttribute(
            'data-reset-outcome',
            'restored',
          )
          await expect(reset(tab)).toHaveAttribute(
            'data-reset-refresh',
            'error',
          )
          await expect(tab.getByTestId('overview-summary')).toHaveCount(0)
          await expect(tab.getByTestId('product-type-chart')).toHaveCount(0)
          release.resolve()
          await handled.promise
          await expect(tab.getByTestId('overview-summary')).toHaveCount(0)
          assert.ok(reads >= 2)
        } finally {
          release.resolve()
          await tab.unroute('**/api/products')
        }
        let posts = 0
        const count = (request) => {
          if (request.url().endsWith('/api/demo/reset')) posts++
        }
        tab.on('request', count)
        await tab.getByTestId('reset-refresh').click()
        await expect(reset(tab)).toHaveAttribute('data-reset-refresh', 'ready')
        await expect(tab.getByTestId('overview-total')).toHaveText('20')
        assert.equal(posts, 0)
        tab.off('request', count)
      },
    )
    await check(
      'unknown reset keeps uncertainty through matching-baseline reads and read failures, with no automatic POST',
      async () => {
        await remove(ctx, 1)
        await visit(tab)
        let posts = 0
        await tab.route('**/api/demo/reset', async (route) => {
          posts++
          const response = await route.fetch()
          assert.equal(response.status(), 200)
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: '{}',
          })
        })
        await open(tab)
        await confirm(tab).click()
        await expect(reset(tab)).toHaveAttribute(
          'data-reset-outcome',
          'unknown',
        )
        await expect(confirm(tab)).toBeDisabled()
        await tab.route('**/api/products', (route) =>
          route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: '{}',
          }),
        )
        await tab.getByTestId('reset-check-inventory').click()
        await expect(reset(tab)).toHaveAttribute('data-reset-refresh', 'error')
        await expect(tab.getByTestId('overview-summary')).toHaveCount(0)
        await tab.unroute('**/api/products')
        await tab.getByTestId('reset-check-inventory').click()
        await expect(reset(tab)).toHaveAttribute('data-reset-refresh', 'ready')
        await expect(reset(tab)).toHaveAttribute(
          'data-reset-outcome',
          'unknown',
        )
        for (const [locale, warning] of [
          ['ru', 'может завершиться позже'],
          ['en', 'may still finish later'],
          ['uk', 'може завершитися пізніше'],
        ]) {
          // The native modal makes the background selector inert. Exercise the
          // existing controller without closing/replacing uncertain intent.
          await tab.evaluate((locale) => {
            document
              .querySelector('#__nuxt')
              .__vue_app__.config.globalProperties.$preferences.setLocale(
                locale,
              )
          }, locale)
          await expect(dialog(tab)).toContainText(warning)
        }
        await expect(confirm(tab)).toBeDisabled()
        assert.equal(posts, 1)
        await exactBaseline(ctx)
        await tab.getByTestId('cancel-demo-reset').click()
        await open(tab)
        await expect(confirm(tab)).toBeEnabled() // New explicit confirmation, not automatic mutation.
        await tab.getByTestId('cancel-demo-reset').click()
        await tab.getByTestId('locale-select').selectOption('ru')
        await tab.unroute('**/api/demo/reset')
      },
    )
    await check(
      'timed-out POST may execute after a current GET; UI never infers completion from that snapshot',
      async () => {
        await remove(ctx, 1)
        await visit(tab)
        const started = gate(),
          release = gate(),
          handled = gate()
        let posts = 0
        await tab.route('**/api/demo/reset', async (route) => {
          posts++
          started.resolve()
          await release.promise
          try {
            const response = await route.fetch()
            assert.equal(response.status(), 200)
            await route.fulfill({ response }).catch(() => {})
          } finally {
            handled.resolve()
          }
        })
        try {
          await open(tab)
          await confirm(tab).click()
          await started.promise
          await expect(reset(tab)).toHaveAttribute(
            'data-reset-outcome',
            'unknown',
            { timeout: 12000 },
          )
          await tab.getByTestId('reset-check-inventory').click()
          await expect(reset(tab)).toHaveAttribute(
            'data-reset-refresh',
            'ready',
          )
          await expect(tab.getByTestId('overview-total')).toHaveText('16')
          await expect(dialog(tab)).toContainText('может завершиться позже')
          release.resolve()
          await handled.promise
          await tab.getByTestId('cancel-demo-reset').click()
          await wake(tab)
          await expect(tab.getByTestId('overview-total')).toHaveText('20')
          await expect(reset(tab)).toHaveAttribute(
            'data-reset-outcome',
            'unknown',
          )
          assert.equal(posts, 1)
        } finally {
          release.resolve()
          await tab.unroute('**/api/demo/reset')
        }
      },
    )
    await check(
      'other tabs revalidate surviving details/confirmation and repair a vanished saved filter without session/socket reset',
      async () => {
        await resetDemo(database)
        await database.query(
          "UPDATE products SET title = 'Changed before reset' WHERE id = 1",
        )
        const other = await page(ctx),
          filtered = await page(ctx)
        await visit(other, 'orders')
        await visit(filtered, 'products')
        await visit(tab)
        await filtered
          .getByTestId('product-type-select')
          .selectOption('Keyboards')
        await other.locator('[data-order-id="1"] button').first().click()
        await expect(other.getByTestId('order-details')).toContainText(
          'Changed before reset',
        )
        await other.locator('[data-delete-order-id="1"]').click()
        await expect(other.getByTestId('confirm-order-delete')).toBeEnabled()
        await expect(tab.getByTestId('tab-count')).toBeVisible()
        const count = await tab.getByTestId('tab-count').textContent()
        await restore(tab)
        // No domain broadcast: another tab still has its old detail until wake.
        await expect(other.getByTestId('order-details')).toContainText(
          'Changed before reset',
        )
        await wake(other)
        await expect(other.getByTestId('order-details')).not.toContainText(
          'Changed before reset',
        )
        await expect(other.getByTestId('confirm-order-delete')).toBeEnabled()
        await expect(other.getByTestId('delete-product-count')).toHaveText('4')
        await other
          .getByTestId('order-delete-dialog')
          .locator('[autofocus]')
          .click()
        await wake(filtered)
        await expect(filtered.getByTestId('product-type-select')).toHaveValue(
          'Keyboards',
        )
        await expect(filtered.locator('[data-product-id]')).toHaveCount(6)
        // Preserve a valid filter through reset. A vanished type is repaired only
        // after a successful full read, never from failed/pending inventory.
        await database.query(
          "UPDATE products SET type = 'Laptops' WHERE type = 'Keyboards'",
        )
        await filtered.route('**/api/products', (route) =>
          route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: '{}',
          }),
        )
        await wake(filtered)
        await expect(
          filtered.getByText(
            'Не удалось обновить данные. Показанные данные сохранены и могут быть устаревшими.',
            { exact: true },
          ),
        ).toBeVisible()
        await expect(filtered.getByTestId('product-type-select')).toHaveValue(
          'Keyboards',
        )
        await filtered.unroute('**/api/products')
        await wake(filtered)
        await expect(filtered.getByTestId('product-type-select')).toHaveValue(
          'all',
        )
        await restore(tab)
        await wake(filtered)
        await expect(filtered.getByTestId('product-type-select')).toHaveValue(
          'all',
        )
        await expect(filtered.locator('[data-product-id]')).toHaveCount(20)
        await expect(tab.getByTestId('tab-count')).toHaveText(count)
        assert.equal(
          (await ctx.request.get(`${origin}/api/auth/session`)).status(),
          200,
        )
        // An ID cleared as absent must not reopen when baseline IDs return.
        await other.locator('[data-order-id="2"] button').first().click()
        await other.locator('[data-delete-order-id="2"]').click()
        await expect(other.getByTestId('confirm-order-delete')).toBeEnabled()
        await remove(ctx, 2)
        await wake(other)
        await expect(other.getByTestId('order-details')).toHaveCount(0)
        await expect(other.getByTestId('order-delete-dialog')).not.toBeVisible()
        await restore(tab)
        await wake(other)
        await expect(other.locator('[data-order-id="2"]')).toHaveCount(1)
        await expect(other.getByTestId('order-details')).toHaveCount(0)
        await expect(other.getByTestId('order-delete-dialog')).not.toBeVisible()
        await other.close()
        await filtered.close()
      },
    )
    await check(
      'overlapping delete response and reset reconcile restored IDs without permanent tombstones',
      async () => {
        await resetDemo(database)
        await visit(tab)
        const other = await page(ctx)
        await visit(other, 'orders')
        const started = gate(),
          release = gate(),
          handled = gate()
        await other.route('**/api/orders/1', async (route) => {
          if (route.request().method() !== 'DELETE') return route.continue()
          const response = await route.fetch()
          assert.equal(response.status(), 200)
          started.resolve()
          await release.promise
          try {
            await route.fulfill({ response })
          } finally {
            handled.resolve()
          }
        })
        try {
          await other.locator('[data-delete-order-id="1"]').click()
          await expect(other.getByTestId('confirm-order-delete')).toBeEnabled()
          await other.getByTestId('confirm-order-delete').click()
          await started.promise
          await restore(tab)
          release.resolve()
          await handled.promise
          await expect(other.locator('[data-order-id]')).toHaveCount(6)
          await expect(other.locator('[data-order-id="1"]')).toHaveCount(1)
          await exactBaseline(ctx)
        } finally {
          release.resolve()
          await other.close()
        }
      },
    )
    await check(
      'cancelled navigation unlocks reset and restores Overview read resource',
      async () => {
        await visit(tab)
        const started = gate(),
          release = gate(),
          handled = gate()
        await tab.route('**/api/orders', async (route) => {
          const response = await route.fetch()
          started.resolve()
          await release.promise
          try {
            await route.fulfill({ response })
          } finally {
            handled.resolve()
          }
        })
        await tab.evaluate(() => {
          const router =
            document.querySelector('#__nuxt').__vue_app__.config
              .globalProperties.$router
          window.__stopResetGuard = router.beforeResolve((to) =>
            to.path === '/orders' ? false : undefined,
          )
          void router.push('/orders')
        })
        try {
          await started.promise
          await expect(tab.getByTestId('open-demo-reset')).toBeDisabled()
          await tab
            .getByTestId('open-demo-reset')
            .evaluate((button) => button.click())
          await expect(dialog(tab)).not.toBeVisible()
          release.resolve()
          await handled.promise
          await expect(tab.getByTestId('open-demo-reset')).toBeEnabled()
          await expect(tab).toHaveURL(`${origin}/overview`)
          await expect(tab.getByTestId('overview-total')).toHaveText('20')
          await open(tab)
          await tab.getByTestId('cancel-demo-reset').click()
        } finally {
          release.resolve()
          await tab.evaluate(() => window.__stopResetGuard())
          await tab.unroute('**/api/orders')
        }
      },
    )
    for (const operation of [
      'rejection',
      'service',
      '401',
      'navigate',
      'logout',
    ])
      await check.withSignedOutSession(
        `reset ${operation} does not publish a false or old-session success`,
        async () => {
          const independent = await context(true),
            first = await page(independent, true)
          await visit(first)
          const started = gate(),
            release = gate(),
            handled = gate()
          await first.route('**/api/demo/reset', async (route) => {
            // Model real lost authentication, not an inconsistent 401 alongside
            // a still-valid cookie that Login middleware would correctly accept.
            if (operation === '401') await independent.clearCookies()
            if (['rejection', 'service', '401'].includes(operation))
              return route.fulfill({
                status:
                  operation === '401'
                    ? 401
                    : operation === 'service'
                      ? 503
                      : 400,
                contentType: 'application/json',
                body: '{}',
              })
            const response = await route.fetch()
            started.resolve()
            await release.promise
            try {
              await route.fulfill({ response }).catch(() => {})
            } finally {
              handled.resolve()
            }
          })
          try {
            await open(first)
            await confirm(first).click()
            if (operation === '401') {
              await expect(first).toHaveURL(`${origin}/login`)
              await expect(reset(first)).toHaveCount(0)
            } else if (operation === 'rejection') {
              await expect(dialog(first)).toContainText('Запрос отклонён')
              await expect(reset(first)).toHaveAttribute(
                'data-reset-outcome',
                'none',
              )
              await expect(first.getByTestId('overview-total')).toHaveText('20')
            } else if (operation === 'service') {
              await expect(reset(first)).toHaveAttribute(
                'data-reset-outcome',
                'unknown',
              )
              await expect(confirm(first)).toBeDisabled()
            } else {
              await started.promise
              if (operation === 'logout') {
                // Native modality intentionally blocks user background controls. Invoke
                // the real session action to test programmatic invalidation while pending.
                await first.evaluate(() =>
                  document
                    .querySelector('#__nuxt')
                    .__vue_app__.config.globalProperties.$session.logout(),
                )
                await expect(first).toHaveURL(`${origin}/login`)
              } else {
                const destinationStarted = gate(),
                  destinationRelease = gate(),
                  destinationHandled = gate()
                await first.route('**/api/orders', async (route) => {
                  const response = await route.fetch()
                  destinationStarted.resolve()
                  await destinationRelease.promise
                  try {
                    await route.fulfill({ response })
                  } finally {
                    destinationHandled.resolve()
                  }
                })
                try {
                  await first.evaluate(() => {
                    void document
                      .querySelector('#__nuxt')
                      .__vue_app__.config.globalProperties.$router.push(
                        '/orders',
                      )
                  })
                  await destinationStarted.promise
                  await expect(
                    first.getByTestId('open-demo-reset'),
                  ).toBeDisabled()
                  await first
                    .getByTestId('open-demo-reset')
                    .evaluate((button) => button.click())
                  await expect(dialog(first)).not.toBeVisible()
                  release.resolve()
                  await handled.promise
                  // Middleware is still waiting: route-leave must already have cleared
                  // mutation state so a late POST cannot cancel the Orders GET.
                  await expect(reset(first)).toHaveAttribute(
                    'data-reset-outcome',
                    'none',
                  )
                  await expect(dialog(first)).not.toBeVisible()
                  destinationRelease.resolve()
                  await destinationHandled.promise
                  await expect(first).toHaveURL(`${origin}/orders`)
                  await expect(first.locator('[data-order-id]')).toHaveCount(6)
                } finally {
                  destinationRelease.resolve()
                }
              }
              release.resolve()
              await handled.promise
              await expect(reset(first)).toHaveCount(0)
              if (operation === 'navigate') {
                await navigate(first, 'overview')
                await expect(reset(first)).toHaveAttribute(
                  'data-reset-outcome',
                  'none',
                )
              }
            }
          } finally {
            release.resolve()
            await independent.close()
          }
        },
      )
  } finally {
    await Promise.all(contexts.map((ctx) => ctx.close()))
    await resetDemo(database)
  }
}
