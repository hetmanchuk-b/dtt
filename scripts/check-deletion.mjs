import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { resetDemo } from '../server/database/demo.mjs'
import { expectResourceError } from './browser-diagnostics.mjs'

function gate() {
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  return {
    resolve,
    get promise() {
      let timer
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Isolated browser gate timed out')),
          30000,
        )
      })
      return Promise.race([promise, deadline]).finally(() =>
        clearTimeout(timer),
      )
    },
  }
}
export async function checkDeletion({
  browser,
  origin,
  cookie,
  database,
  check,
  clientErrors,
}) {
  // This helper actually destroys/restores data. Refuse a normal/public schema.
  assert.match(
    (await database.query('SELECT current_schema() AS name')).rows[0].name,
    /^session_[a-f0-9]{32}$/,
  )
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
  })
  await context.addCookies([
    {
      name: 'inventory_session',
      value: cookie.split('=').slice(1).join('='),
      url: origin,
      httpOnly: true,
    },
  ])
  const tabs = []
  async function page(ctx = context) {
    const tab = await ctx.newPage()
    tab.on('pageerror', () => clientErrors.push('deletion-pageerror'))
    tab.on('console', (message) => {
      if (/hydration/i.test(message.text()))
        clientErrors.push('deletion-hydration')
    })
    return tab
  }
  const dialog = (tab) => tab.getByTestId('order-delete-dialog')
  const confirm = (tab) => tab.getByTestId('confirm-order-delete')
  const remove = (tab, id) => tab.locator(`[data-delete-order-id="${id}"]`)
  const rows = (tab) => tab.locator('[data-order-id]')
  const wake = (tab) =>
    tab.evaluate(() => {
      window.dispatchEvent(new Event('focus'))
      window.dispatchEvent(new Event('pageshow'))
      document.dispatchEvent(new Event('visibilitychange'))
    })
  async function orders(tab) {
    await tab.goto(`${origin}/orders`)
    await tab.waitForFunction(() =>
      Boolean(document.querySelector('#__nuxt')?.__vue_app__),
    )
    await tab.waitForLoadState('networkidle')
    await expect(rows(tab)).toHaveCount(6)
  }
  async function baseline() {
    await resetDemo(database)
    for (const tab of tabs) await orders(tab)
  }
  async function open(tab, id, count = 4) {
    await remove(tab, id).click()
    await expect(dialog(tab)).toBeVisible()
    await expect(dialog(tab).getByTestId('delete-product-count')).toHaveText(
      String(count),
    )
    await expect(confirm(tab)).toBeEnabled()
  }
  async function cancel(tab) {
    await dialog(tab).locator('.dialog-footer button').first().click()
    await expect(dialog(tab)).not.toBeVisible()
  }
  async function api(path) {
    return (await context.request.get(`${origin}/api/${path}`)).json()
  }
  async function verifyTotals() {
    const { orders } = await api('orders')
    const { products } = await api('products')
    for (const order of orders) {
      const owned = products.filter((product) => product.order === order.id)
      assert.equal(order.productCount, owned.length)
      for (const currency of ['USD', 'UAH']) {
        const minor = owned.reduce(
          (sum, product) =>
            sum +
            BigInt(
              product.price
                .find((price) => price.symbol === currency)
                .value.replace('.', ''),
            ),
          0n,
        )
        assert.equal(
          order.totals[currency],
          `${minor / 100n}.${String(minor % 100n).padStart(2, '0')}`,
        )
      }
    }
  }
  try {
    const tab = await page()
    tabs.push(tab)
    const other = await page()
    tabs.push(other)
    await baseline()
    await check(
      'delete dialog keyboard/cancel, locales, responsive size and screenshot',
      async () => {
        let deletes = 0
        const count = (request) => {
          if (request.method() === 'DELETE') deletes++
        }
        tab.on('request', count)
        try {
          for (const [locale, question] of [
            ['ru', 'Удалить этот приход?'],
            ['en', 'Delete this order?'],
            ['uk', 'Видалити це надходження?'],
          ]) {
            await tab.getByTestId('locale-select').selectOption(locale)
            await open(tab, 1)
            await expect(dialog(tab).locator('h1')).toHaveText(question)
            await expect(dialog(tab).locator('button[autofocus]')).toBeFocused()
            for (let i = 0; i < 7; i++) {
              await tab.keyboard.press('Tab')
              assert.equal(
                await dialog(tab).evaluate(
                  (node) =>
                    node.contains(document.activeElement) ||
                    (document.activeElement === document.body &&
                      !document.hasFocus()),
                ),
                true,
              )
            }
            if (locale === 'ru') {
              // Keyboard focus/wake can revalidate the selected order. Record
              // the ready confirmation, not a transient loading frame.
              await expect(confirm(tab)).toBeEnabled()
              await expect(
                dialog(tab).getByTestId('delete-product-count'),
              ).toHaveText('4')
              const path = join(tmpdir(), 'inventory-order-confirmation.png')
              await tab.screenshot({ path, fullPage: true })
              console.log(`Deletion visual artifact: ${path}`)
            }
            await tab.keyboard.press('Escape')
            await expect(dialog(tab)).not.toBeVisible()
            await expect
              .poll(() =>
                tab.evaluate(() => {
                  const active = document.activeElement
                  return active?.matches(
                    '[data-delete-order-id="1"], .orders-title',
                  )
                }),
              )
              .toBe(true)
          }
          await tab.getByTestId('locale-select').selectOption('ru')
          await tab.setViewportSize({ width: 390, height: 844 })
          await tab.emulateMedia({ reducedMotion: 'reduce' })
          await open(tab, 4)
          const box = await dialog(tab).boundingBox()
          assert.ok(
            box.x >= 0 &&
              box.x + box.width <= 390 &&
              box.y >= 0 &&
              box.y + box.height <= 844,
          )
          assert.equal(
            await dialog(tab).evaluate(
              (node) => node.scrollWidth <= node.clientWidth,
            ),
            true,
          )
          await tab.screenshot({
            path: join(tmpdir(), 'inventory-order-confirmation-narrow.png'),
            fullPage: true,
          })
          await cancel(tab)
          assert.equal(deletes, 0)
          await tab.setViewportSize({ width: 1920, height: 1080 })
        } finally {
          tab.off('request', count)
        }
      },
    )
    await check(
      'delete duplicate submit and pending Escape are blocked; two tabs recover DELETE 404',
      async () => {
        await baseline()
        await open(tab, 1)
        await open(other, 1)
        const committed = gate(),
          release = gate(),
          handled = gate()
        let deletes = 0
        await tab.route('**/api/orders/1', async (route) => {
          if (route.request().method() !== 'DELETE') return route.continue()
          deletes++
          assert.equal(route.request().headers()['x-inventory-request'], '1')
          const response = await route.fetch()
          assert.equal(response.status(), 200)
          committed.resolve()
          await release.promise
          try {
            await route.fulfill({ response })
          } catch {
            /* Aborted on navigation/cleanup. */
          } finally {
            handled.resolve()
          }
        })
        try {
          await confirm(tab).click()
          await committed.promise
          await expect(dialog(tab)).toHaveAttribute('closedby', 'none')
          await expect(
            dialog(tab).locator('button:not(:disabled)'),
          ).toHaveCount(0)
          await expect(dialog(tab).locator('.dialog-status')).toBeFocused()
          for (let i = 0; i < 3; i++) await tab.keyboard.press('Escape')
          await expect(dialog(tab)).toBeVisible()
          await confirm(tab).evaluate((button) => {
            button.click()
            button.click()
          })
          assert.equal(deletes, 1)
          expectResourceError(other, `${origin}/api/orders/1`, 404)
          await confirm(other).evaluate((button) => button.click())
          await expect(dialog(other)).not.toBeVisible()
          await expect(
            other
              .getByTestId('protected-orders')
              .getByRole('status')
              .filter({ hasText: 'Приход больше недоступен.' }),
          ).toBeVisible()
        } finally {
          release.resolve()
          await handled.promise
          await tab.unroute('**/api/orders/1')
        }
        await expect(dialog(tab)).not.toBeVisible()
        await expect(remove(tab, 1)).toHaveCount(0)
        await expect(rows(tab)).toHaveCount(5)
        assert.equal(
          (
            await database.query(
              'SELECT count(*)::int AS n FROM products WHERE order_id = 1',
            )
          ).rows[0].n,
          0,
        )
        assert.equal((await api('products')).products.length, 16)
        await verifyTotals()
      },
    )
    await check(
      'delete service failure preserves list, revalidates before retry and repairs Retry focus',
      async () => {
        await baseline()
        await open(tab, 1)
        await tab.route('**/api/orders/1', (route) =>
          route.request().method() === 'DELETE'
            ? route.fulfill({
                status: 503,
                contentType: 'application/json',
                body: '{}',
              })
            : route.continue(),
        )
        await confirm(tab).click()
        await expect(dialog(tab).getByRole('alert')).toContainText(
          'Не удалось удалить приход',
        )
        await expect(rows(tab)).toHaveCount(6)
        await expect(confirm(tab)).toBeDisabled()
        const retry = dialog(tab).locator('.dialog-content button')
        await retry.focus()
        await tab.keyboard.press('Enter')
        await expect(confirm(tab)).toBeEnabled()
        await expect(dialog(tab).locator('.dialog-status')).toBeFocused()
        await cancel(tab)
        await tab.unroute('**/api/orders/1')
        assert.equal((await api('orders')).orders.length, 6)
        await open(tab, 1)
        await tab.route('**/api/orders', (route) =>
          route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: '{}',
          }),
        )
        await wake(tab)
        await expect(dialog(tab).getByRole('alert')).toContainText(
          'Не удалось загрузить состав',
        )
        await dialog(tab).locator('.dialog-content button').click()
        await expect(confirm(tab)).toBeEnabled()
        await cancel(tab)
        await tab.unroute('**/api/orders')
      },
    )
    for (const committed of [false, true])
      await check(
        `uncertain deletion requires an explicit GET/reconciliation (${committed ? 'committed' : 'not sent'})`,
        async () => {
          await baseline()
          await open(tab, 1)
          let deletes = 0
          await tab.route('**/api/orders/1', async (route) => {
            if (route.request().method() !== 'DELETE') return route.continue()
            deletes++
            if (committed) await route.fetch()
            await route.abort('failed')
          })
          await confirm(tab).click()
          await expect(dialog(tab).getByRole('alert')).toContainText(
            'Результат удаления неизвестен',
          )
          await expect(confirm(tab)).toBeDisabled()
          await expect(rows(tab)).toHaveCount(6)
          const checkResult = dialog(tab).getByRole('button', {
            name: 'Проверить результат',
          })
          await checkResult.focus()
          if (committed) expectResourceError(tab, `${origin}/api/orders/1`, 404)
          await tab.keyboard.press('Enter')
          if (committed) {
            await expect(dialog(tab)).not.toBeVisible()
            await expect(rows(tab)).toHaveCount(5)
          } else {
            await expect(confirm(tab)).toBeEnabled()
            await expect(dialog(tab).locator('.dialog-status')).toBeFocused()
            await cancel(tab)
          }
          assert.equal(deletes, 1)
          await tab.unroute('**/api/orders/1')
        },
      )
    await check(
      'confirmed local deletion survives failed reconciliation and a late pre-delete GET',
      async () => {
        await baseline()
        await open(tab, 1)
        const deleteStarted = gate(),
          deleteRelease = gate(),
          oldStarted = gate(),
          oldRelease = gate(),
          oldHandled = gate()
        let reads = 0
        await tab.route('**/api/orders/1', async (route) => {
          if (route.request().method() !== 'DELETE') return route.continue()
          deleteStarted.resolve()
          await deleteRelease.promise
          await route.continue()
        })
        await tab.route('**/api/orders', async (route) => {
          if (++reads > 1)
            return route.fulfill({
              status: 503,
              contentType: 'application/json',
              body: '{}',
            })
          const response = await route.fetch()
          oldStarted.resolve()
          await oldRelease.promise
          try {
            await route.fulfill({ response })
          } catch {
            /* Old GET must be aborted. */
          } finally {
            oldHandled.resolve()
          }
        })
        try {
          await confirm(tab).click()
          await deleteStarted.promise
          await wake(tab)
          await oldStarted.promise
          deleteRelease.resolve()
          await expect(dialog(tab)).not.toBeVisible()
          await expect(tab.getByRole('alert')).toContainText(
            'Подтверждённые удаления сохранены',
          )
          oldRelease.resolve()
          await oldHandled.promise
          await expect(remove(tab, 1)).toHaveCount(0)
          await expect(rows(tab)).toHaveCount(5)
          await expect(tab.locator('.orders-title')).toBeFocused()
        } finally {
          deleteRelease.resolve()
          oldRelease.resolve()
          await tab.unroute('**/api/orders/1')
          await tab.unroute('**/api/orders')
        }
        await tab.locator('.alert-warning button').click()
        await expect(tab.getByRole('alert')).toHaveCount(0)
        await expect(rows(tab)).toHaveCount(5)
      },
    )
    await check(
      'a new hidden-visible cycle invalidates an older in-flight wake snapshot',
      async () => {
        await baseline()
        const started = gate(),
          release = gate(),
          handled = gate()
        let reads = 0
        await tab.route('**/api/orders', async (route) => {
          if (++reads > 1) return route.continue()
          const response = await route.fetch()
          started.resolve()
          await release.promise
          try {
            await route.fulfill({ response })
          } catch {
            /* Invalidated pre-hide GET. */
          } finally {
            handled.resolve()
          }
        })
        try {
          await wake(tab)
          await started.promise
          await tab.evaluate(() => {
            Object.defineProperty(document, 'visibilityState', {
              configurable: true,
              value: 'hidden',
            })
            document.dispatchEvent(new Event('visibilitychange'))
          })
          assert.equal(
            (
              await context.request.delete(`${origin}/api/orders/1`, {
                headers: { Origin: origin, 'X-Inventory-Request': '1' },
              })
            ).status(),
            200,
          )
          await tab.evaluate(() => {
            Object.defineProperty(document, 'visibilityState', {
              configurable: true,
              value: 'visible',
            })
            document.dispatchEvent(new Event('visibilitychange'))
            window.dispatchEvent(new Event('focus'))
          })
          await expect(rows(tab)).toHaveCount(5)
          release.resolve()
          await handled.promise
          await expect(remove(tab, 1)).toHaveCount(0)
          assert.equal(reads, 2)
        } finally {
          release.resolve()
          await tab.unroute('**/api/orders')
        }
      },
    )
    await check(
      'deleting empty/populated orders updates Products filter and Overview count on navigation/wake',
      async () => {
        await baseline()
        await open(tab, 6, 0)
        await confirm(tab).click()
        await expect(rows(tab)).toHaveCount(5)
        assert.equal((await api('products')).products.length, 20)
        await other.goto(`${origin}/products`)
        await other.waitForLoadState('networkidle')
        await other.getByTestId('product-type-select').selectOption('Monitors')
        for (let id = 1; id <= 5; id++) {
          await open(tab, id)
          await confirm(tab).click()
          await expect(remove(tab, id)).toHaveCount(0)
        }
        await wake(other)
        await expect(other.getByTestId('product-type-select')).toHaveValue(
          'all',
        )
        await expect(other.locator('[data-product-id]')).toHaveCount(0)
        assert.equal(
          await other.evaluate(() =>
            localStorage.getItem('inventory:product-type'),
          ),
          'all',
        )
        await tab
          .getByRole('navigation')
          .getByRole('link', { name: 'Обзор', exact: true })
          .click()
        await expect(tab.getByTestId('protected-overview')).toContainText('0')
        assert.equal((await api('orders')).orders.length, 0)
        assert.equal((await api('products')).products.length, 0)
      },
    )
    for (const operation of ['navigate', 'logout'])
      await check.withSignedOutSession(
        `late DELETE result cannot update a new route/session after ${operation}`,
        async () => {
          await resetDemo(database)
          const independent = await browser.newContext()
          const release = gate(),
            started = gate(),
            handled = gate()
          try {
            const first = await page(independent)
            await first.goto(`${origin}/login`)
            await first.waitForLoadState('networkidle')
            await first.locator('#username').fill('demo')
            await first.locator('#password').fill('demo-inventory-2026')
            await first.locator('button[type="submit"]').click()
            await expect(first).toHaveURL(`${origin}/orders`)
            await open(first, 1)
            await first.route('**/api/orders/1', async (route) => {
              if (route.request().method() !== 'DELETE') return route.continue()
              const response = await route.fetch()
              started.resolve()
              await release.promise
              try {
                await route.fulfill({ response })
              } catch {
                /* Invalidated mutation. */
              } finally {
                handled.resolve()
              }
            })
            await confirm(first).click()
            await started.promise
            if (operation === 'navigate') {
              await first.evaluate(() =>
                document
                  .querySelector('#__nuxt')
                  .__vue_app__.config.globalProperties.$router.push(
                    '/products',
                  ),
              )
              await expect(
                first.getByTestId('protected-products'),
              ).toBeVisible()
            } else {
              const second = await page(independent)
              await second.goto(`${origin}/orders`)
              await second.waitForLoadState('networkidle')
              await second
                .getByRole('button', { name: 'Выйти', exact: true })
                .click()
              await expect(first).toHaveURL(`${origin}/login`)
            }
            release.resolve()
            await handled.promise
            await expect(dialog(first)).not.toBeVisible()
            await expect(first.getByTestId('order-details')).toHaveCount(0)
            assert.ok(
              !(await first.locator('body').textContent()).includes(
                'Приход и его продукты удалены.',
              ),
            )
          } finally {
            release.resolve()
            await independent.close()
          }
        },
      )
  } finally {
    await context.close()
    await resetDemo(database)
  }
}
