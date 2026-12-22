import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { resetDemo } from '../server/database/demo.mjs'
import {
  observeBrowserContext,
  expectResourceError,
} from './browser-diagnostics.mjs'

function gate() {
  let resolve
  const ready = new Promise((done) => {
    resolve = done
  })
  return {
    resolve,
    get promise() {
      let timer
      return Promise.race([
        ready,
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error('Product deletion gate timed out')),
            30000,
          )
        }),
      ]).finally(() => clearTimeout(timer))
    },
  }
}

export async function checkProductDeletion({
  browser,
  origin,
  cookie,
  database,
  check,
  clientErrors,
}) {
  // Destructive scenarios must never run against normal or public demo data.
  assert.match(
    (await database.query('SELECT current_schema() AS name')).rows[0].name,
    /^session_[a-f0-9]{32}$/,
  )
  assert.ok(
    ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname),
  )
  const dialog = (tab) => tab.getByTestId('product-delete-dialog')
  const confirm = (tab) => tab.getByTestId('confirm-product-delete')
  const remove = (tab, id) => tab.locator(`[data-delete-product-id="${id}"]`)
  const headers = { Origin: origin, 'X-Inventory-Request': '1' }
  async function visit(tab, path = 'products') {
    await tab.goto(`${origin}/${path}`)
    await tab.waitForFunction(() =>
      Boolean(document.querySelector('#__nuxt')?.__vue_app__),
    )
    await tab.waitForLoadState('networkidle')
    await expect(
      tab.getByTestId(
        path.startsWith('orders')
          ? 'protected-orders'
          : path === 'overview'
            ? 'protected-overview'
            : 'protected-products',
      ),
    ).toBeVisible()
  }
  async function open(tab, id) {
    await remove(tab, id).click()
    await expect(dialog(tab)).toBeVisible()
    await expect(confirm(tab)).toBeEnabled()
  }
  async function cancel(tab) {
    await dialog(tab).locator('button[autofocus]').click()
    await expect(dialog(tab)).not.toBeVisible()
  }
  const wake = (tab) =>
    tab.evaluate(() => {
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
  async function api(context, path) {
    const response = await context.request.get(`${origin}/api/${path}`)
    assert.equal(response.status(), 200)
    return response.json()
  }
  async function snapshot(context) {
    return {
      ...(await api(context, 'orders')),
      ...(await api(context, 'products')),
    }
  }
  function expectedOrder(order, products) {
    const owned = products.filter((product) => product.order === order.id)
    const totals = {}
    for (const symbol of ['USD', 'UAH']) {
      const minor = owned.reduce(
        (sum, product) =>
          sum +
          BigInt(
            product.price
              .find((price) => price.symbol === symbol)
              .value.replace('.', ''),
          ),
        0n,
      )
      totals[symbol] =
        `${minor / 100n}.${String(minor % 100n).padStart(2, '0')}`
    }
    return { ...order, productCount: owned.length, totals }
  }
  async function verifyRemoval(context, before, ids) {
    const after = await snapshot(context)
    const products = before.products.filter(
      (product) => !ids.includes(product.id),
    )
    assert.deepEqual(
      after.products,
      products,
      'Only selected products may disappear',
    )
    assert.deepEqual(
      after.orders,
      before.orders.map((order) => expectedOrder(order, products)),
      'Every parent survives with exact independent totals',
    )
    const types = [...new Set(products.map((product) => product.type))].sort()
    assert.deepEqual(after.types, types)
    assert.deepEqual(
      after.countsByType,
      types.map((type) => ({
        type,
        count: products.filter((product) => product.type === type).length,
      })),
    )
    assert.equal(
      (await database.query('SELECT count(*)::int AS n FROM products')).rows[0]
        .n,
      products.length,
    )
    assert.equal(
      (await database.query('SELECT count(*)::int AS n FROM orders')).rows[0].n,
      before.orders.length,
    )
    return after
  }
  async function scenario(name, operation, signedOut = false) {
    const run = signedOut ? check.withSignedOutSession.bind(check) : check
    await run(name, async () => {
      await resetDemo(database)
      let context
      try {
        context = await browser.newContext({
          viewport: { width: 1280, height: 900 },
        })
        observeBrowserContext(context, {
          errors: clientErrors,
          phase: () => name,
        })
        await context.addCookies([
          {
            name: 'inventory_session',
            value: cookie.split('=').slice(1).join('='),
            url: origin,
            httpOnly: true,
          },
        ])
        await operation(context, await context.newPage())
      } finally {
        try {
          await context?.close()
        } finally {
          await resetDemo(database)
        }
      }
    })
  }
  try {
    await scenario(
      'product delete keyboard/cancel, RU EN UK labels and narrow dialog preserve data',
      async (context, tab) => {
        const before = await snapshot(context)
        await visit(tab)
        let deletes = 0
        tab.on('request', (request) => {
          if (request.method() === 'DELETE') deletes++
        })
        for (const [locale, heading, action, warning] of [
          [
            'ru',
            'Удалить этот продукт?',
            'Удалить продукт',
            'Приход сохранится',
          ],
          [
            'en',
            'Delete this product?',
            'Delete product',
            'Its order will remain',
          ],
          [
            'uk',
            'Видалити цей продукт?',
            'Видалити продукт',
            'Надходження залишиться',
          ],
        ]) {
          await tab.getByTestId('locale-select').selectOption(locale)
          await remove(tab, 1).focus()
          await tab.keyboard.press('Enter')
          await expect(confirm(tab)).toBeEnabled()
          await expect(dialog(tab).locator('h1')).toHaveText(heading)
          await expect(confirm(tab)).toHaveText(action)
          await expect(dialog(tab)).toContainText(warning)
          await expect(dialog(tab).locator('button[autofocus]')).toBeFocused()
          // Enter on the safe initial action cancels rather than deletes.
          await tab.keyboard.press('Enter')
          await expect(dialog(tab)).not.toBeVisible()
          await expect(remove(tab, 1)).toBeFocused()
          await open(tab, 1)
          for (let index = 0; index < 5; index++) {
            await tab.keyboard.press('Tab')
            assert.ok(
              await dialog(tab).evaluate(
                (node) =>
                  node.contains(document.activeElement) ||
                  (document.activeElement === document.body &&
                    !document.hasFocus()),
              ),
            )
          }
          await tab.keyboard.press('Escape')
          await expect(dialog(tab)).not.toBeVisible()
        }
        await tab.setViewportSize({ width: 390, height: 844 })
        await open(tab, 1)
        const box = await dialog(tab).boundingBox()
        assert.ok(
          box &&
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
        const screenshot = join(
          tmpdir(),
          'inventory-product-confirmation-narrow.png',
        )
        await tab.screenshot({ path: screenshot, fullPage: true })
        console.log(`Product deletion visual artifact: ${screenshot}`)
        await cancel(tab)
        assert.equal(deletes, 0)
        assert.deepEqual(await snapshot(context), before)
      },
    )
    await scenario(
      'Products single deletion returns exact parent summary and updates another tab/Overview on wake',
      async (context, tab) => {
        const before = await snapshot(context)
        const product = before.products.find((item) => item.id === 1)
        assert.deepEqual(await api(context, 'products/1'), { product })
        const other = await context.newPage()
        const overview = await context.newPage()
        await visit(other)
        await visit(overview, 'overview')
        await expect(overview.getByTestId('overview-total')).toHaveText('20')
        await visit(tab)
        await open(tab, 1)
        const response = tab.waitForResponse(
          (item) =>
            item.url() === `${origin}/api/products/1` &&
            item.request().method() === 'DELETE',
        )
        await confirm(tab).click()
        const result = await response
        assert.equal(result.status(), 200)
        assert.equal(result.request().headers()['x-inventory-request'], '1')
        await expect(dialog(tab)).not.toBeVisible()
        await expect(tab.locator('[data-product-id]')).toHaveCount(19)
        const after = await verifyRemoval(context, before, [1])
        assert.deepEqual(await result.json(), {
          deleted: true,
          order: after.orders.find((order) => order.id === product.order),
        })
        await wake(other)
        await expect(other.locator('[data-product-id]')).toHaveCount(19)
        await expect(remove(other, 1)).toHaveCount(0)
        await wake(overview)
        await expect(overview.getByTestId('overview-total')).toHaveText('19')
        await expect(
          overview.getByTestId('product-type-chart'),
        ).toHaveAttribute('data-chart-status', 'ready')
        for (const type of after.types) {
          await expect(
            overview
              .locator(`[data-product-type="${type}"]`)
              .getByTestId('type-count'),
          ).toHaveText(
            String(after.products.filter((item) => item.type === type).length),
          )
        }
      },
    )
    await scenario(
      'opened order deletes all four products but retains empty parent, selection and exact totals',
      async (context, tab) => {
        const before = await snapshot(context)
        const owned = before.products.filter((product) => product.order === 1)
        assert.equal(owned.length, 4)
        await visit(tab, 'orders?order=1')
        for (const [index, product] of owned.entries()) {
          await open(tab, product.id)
          await confirm(tab).click()
          await expect(dialog(tab)).not.toBeVisible()
          await expect(tab.locator('[data-detail-product-id]')).toHaveCount(
            owned.length - index - 1,
          )
          await expect(tab).toHaveURL(`${origin}/orders?order=1`)
        }
        const after = await verifyRemoval(
          context,
          before,
          owned.map((product) => product.id),
        )
        assert.deepEqual(after.orders.find((order) => order.id === 1).totals, {
          USD: '0.00',
          UAH: '0.00',
        })
        await expect(tab.locator('[data-order-id="1"]')).toHaveCount(1)
        await expect(
          tab.getByTestId('order-details').locator('.detail-summary'),
        ).toContainText('0.00 USD · 0.00 UAH')
        await expect(
          tab.getByTestId('order-details').getByRole('status'),
        ).toBeVisible()
        await tab.reload()
        await tab.waitForLoadState('networkidle')
        await expect(tab).toHaveURL(`${origin}/orders?order=1`)
        await expect(tab.getByTestId('order-details')).toBeVisible()
        await expect(tab.locator('[data-detail-product-id]')).toHaveCount(0)
      },
    )
    await scenario(
      'stale externally removed product GET404 reconciles without another DELETE',
      async (context, tab) => {
        const before = await snapshot(context)
        await visit(tab)
        const deleted = await context.request.delete(
          `${origin}/api/products/1`,
          { headers },
        )
        assert.equal(deleted.status(), 200)
        let deletes = 0
        tab.on('request', (request) => {
          if (request.method() === 'DELETE') deletes++
        })
        expectResourceError(tab, `${origin}/api/products/1`, 404)
        await remove(tab, 1).click()
        await expect(dialog(tab)).not.toBeVisible()
        await expect(remove(tab, 1)).toHaveCount(0)
        await expect(tab.getByTestId('product-delete-notice')).toContainText(
          'Продукт больше недоступен',
        )
        assert.equal(deletes, 0)
        await verifyRemoval(context, before, [1])
      },
    )
    for (const committed of [false, true]) {
      await scenario(
        `product uncertain ${committed ? 'lost committed response' : '503'} permits only GET checks and no retry`,
        async (context, tab) => {
          const before = await snapshot(context)
          await visit(tab)
          await open(tab, 1)
          let deletes = 0
          let reads = 0
          await tab.route('**/api/products/1', async (route) => {
            if (route.request().method() === 'GET') {
              reads++
              return route.continue()
            }
            deletes++
            if (committed) {
              assert.equal((await route.fetch()).status(), 200)
              return route.abort('failed')
            }
            return route.fulfill({
              status: 503,
              contentType: 'application/json',
              body: '{}',
            })
          })
          await confirm(tab).click()
          await expect(dialog(tab).getByRole('alert')).toContainText(
            'Результат удаления неизвестен',
          )
          await expect(confirm(tab)).toBeDisabled()
          assert.equal(deletes, 1)
          assert.equal(reads, 0, 'No automatic read/retry on unknown outcome')
          if (committed)
            expectResourceError(tab, `${origin}/api/products/1`, 404)
          await dialog(tab)
            .getByRole('button', { name: 'Проверить результат', exact: true })
            .click()
          if (committed) {
            await expect(dialog(tab)).not.toBeVisible()
            await expect(remove(tab, 1)).toHaveCount(0)
            await verifyRemoval(context, before, [1])
          } else {
            await expect(dialog(tab).getByRole('alert')).toContainText(
              'Продукт пока существует',
            )
            await expect(confirm(tab)).toBeDisabled()
            await confirm(tab).evaluate((button) => button.click())
            await dialog(tab)
              .getByRole('button', { name: 'Проверить результат', exact: true })
              .click()
            await expect(dialog(tab).getByRole('alert')).toContainText(
              'Продукт пока существует',
            )
            assert.equal(reads, 2)
            assert.deepEqual(await snapshot(context), before)
            await cancel(tab)
            await tab.unroute('**/api/products/1')
            await open(tab, 1)
            await expect(confirm(tab)).toBeEnabled()
            await cancel(tab)
          }
          assert.equal(deletes, 1)
        },
      )
    }
    for (const method of ['GET', 'DELETE']) {
      for (const operation of ['navigate', 'logout']) {
        await scenario(
          `late product ${method} cannot affect new route/session after ${operation}`,
          async (context, tab) => {
            const before = await snapshot(context)
            await visit(tab)
            if (method === 'DELETE') await open(tab, 1)
            const second =
              operation === 'logout' ? await context.newPage() : null
            if (second) await visit(second, 'orders')
            const started = gate(),
              release = gate(),
              handled = gate()
            await tab.route('**/api/products/1', async (route) => {
              if (route.request().method() !== method) return route.continue()
              const response = await route.fetch()
              assert.equal(response.status(), 200)
              started.resolve()
              await release.promise
              try {
                await route.fulfill({ response }).catch(() => {})
              } finally {
                handled.resolve()
              }
            })
            try {
              if (method === 'GET') await remove(tab, 1).click()
              else await confirm(tab).click()
              await started.promise
              if (operation === 'navigate') {
                await tab.evaluate(() => {
                  void document
                    .querySelector('#__nuxt')
                    .__vue_app__.config.globalProperties.$router.push(
                      '/orders?order=2',
                    )
                })
                await expect(tab).toHaveURL(`${origin}/orders?order=2`)
                await expect(tab.getByTestId('order-details')).toBeVisible()
              } else {
                // The cookie is owned by the harness; never revoke its server session.
                await context.clearCookies()
                await second
                  .getByRole('button', { name: 'Выйти', exact: true })
                  .click()
                await expect(tab).toHaveURL(`${origin}/login`)
              }
              release.resolve()
              await handled.promise
              await expect(dialog(tab)).not.toBeVisible()
              await expect(
                tab.getByTestId('product-delete-notice'),
              ).toHaveCount(0)
              if (operation === 'navigate') {
                await expect(tab).toHaveURL(`${origin}/orders?order=2`)
                await expect(
                  tab.locator('[data-detail-product-id]'),
                ).toHaveCount(
                  before.products.filter((product) => product.order === 2)
                    .length,
                )
                await expect(tab.getByTestId('order-details')).toContainText(
                  before.orders.find((order) => order.id === 2).title,
                )
              } else {
                await expect(tab).toHaveURL(`${origin}/login`)
                await expect(tab.getByTestId('order-details')).toHaveCount(0)
              }
            } finally {
              release.resolve()
              await tab.unroute('**/api/products/1')
            }
          },
          operation === 'logout',
        )
      }
    }
  } finally {
    // Later session-harness checks must see the original demonstration baseline.
    await resetDemo(database)
  }
}
