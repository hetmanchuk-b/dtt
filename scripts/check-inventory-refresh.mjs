import assert from 'node:assert/strict'
import { expect } from '@playwright/test'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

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
            () => reject(new Error('Refresh test gate timed out')),
            30000,
          )
        }),
      ]).finally(() => clearTimeout(timer))
    },
  }
}
export async function checkInventoryRefresh({ browser, origin, check }) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce',
  })
  const tab = await context.newPage()
  const releases = []
  const nav = (path) =>
    tab.getByRole('navigation').locator(`a[href="/${path}"]`)
  const inventory = () =>
    tab.evaluate(
      () =>
        document.querySelector('#__nuxt').__vue_app__.config.globalProperties
          .$store.state.inventory,
    )
  async function wake() {
    await tab.evaluate(() => {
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
  }
  function hold(path, response) {
    const started = gate(),
      release = gate(),
      handled = gate()
    releases.push(release.resolve)
    const handler = async (route) => {
      const snapshot = response ? await route.fetch() : undefined
      started.resolve()
      await release.promise
      try {
        if (snapshot) await route.fulfill({ response: snapshot })
        else await route.continue()
      } catch {
        /* Superseded navigation may abort the browser request. */
      } finally {
        handled.resolve()
      }
    }
    return {
      started,
      release,
      handled,
      install: () => tab.route(`**/api/${path}`, handler),
      remove: () => tab.unroute(`**/api/${path}`, handler),
    }
  }
  async function observeBlockingLoader() {
    await tab.evaluate(() => {
      window.__blockingLoaders = 0
      const inspect = () => {
        for (const node of document.querySelectorAll(
          '.inventory-content > p[role="status"]',
        ))
          if (node.textContent === 'Загрузка данных…')
            window.__blockingLoaders++
      }
      window.__loaderObserver?.disconnect()
      window.__loaderObserver = new MutationObserver(inspect)
      window.__loaderObserver.observe(document.body, {
        childList: true,
        subtree: true,
      })
    })
  }
  try {
    await check.withSignedOutSession(
      'smooth refresh independent login and held destination preserve outgoing Orders',
      async () => {
        await tab.goto(`${origin}/login`)
        await tab.waitForFunction(() =>
          Boolean(document.querySelector('#__nuxt')?.__vue_app__),
        )
        await tab.locator('#username').fill('demo')
        await tab.locator('#password').fill('demo-inventory-2026')
        await tab.locator('button[type="submit"]').click()
        await expect(tab).toHaveURL(`${origin}/orders`)
        await expect(tab.locator('[data-order-id]')).toHaveCount(6)
        await tab.locator('[data-order-id="1"] .order-select').click()
        await expect(tab.locator('[data-detail-product-id]')).toHaveCount(4)
        const row = await tab.locator('[data-order-id="1"]').elementHandle()
        const detail = await tab.getByTestId('order-details').elementHandle()
        const held = hold('products')
        await held.install()
        await observeBlockingLoader()
        try {
          await nav('products').evaluate((link) => link.click())
          await held.started.promise
          await expect(tab.getByTestId('protected-orders')).toBeVisible()
          await expect(tab.locator('[data-order-id]')).toHaveCount(6)
          await expect(tab.locator('[data-detail-product-id]')).toHaveCount(4)
          await expect(tab.locator('.order-delete').first()).toBeDisabled()
          await expect(tab.locator('.close-details')).toBeDisabled()
          await tab
            .getByTestId('order-details')
            .dispatchEvent('keydown', { key: 'Escape' })
          await expect(tab.locator('[data-detail-product-id]')).toHaveCount(4)
          await expect(tab.locator('.inventory-update-status')).toHaveText(
            'Загрузка следующей страницы…',
          )
          assert.equal(await row.evaluate((node) => node.isConnected), true)
          assert.equal(await detail.evaluate((node) => node.isConnected), true)
          const artifact = join(tmpdir(), 'inventory-refresh-navigation.png')
          await tab.screenshot({ path: artifact })
          console.log('Smooth navigation artifact:', artifact)
          held.release.resolve()
          await held.handled.promise
          await expect(tab).toHaveURL(`${origin}/products`)
          await expect(tab.locator('[data-product-id]')).toHaveCount(20)
          assert.equal(await tab.evaluate(() => window.__blockingLoaders), 0)
        } finally {
          held.release.resolve()
          await held.remove()
        }
      },
    )
    await check(
      'smooth background refresh keeps table/focus/scroll and exposes translated stale warning plus Retry',
      async () => {
        await tab.waitForLoadState('networkidle')
        await tab.bringToFront()
        await tab.setViewportSize({ width: 390, height: 844 })
        const table = tab.getByTestId('product-table-scroll')
        await table.focus()
        await table.evaluate((node) => {
          node.scrollLeft = 120
        })
        const node = await table.elementHandle()
        const scroll = await table.evaluate((element) => element.scrollLeft)
        const started = gate(),
          release = gate(),
          handled = gate()
        releases.push(release.resolve)
        await tab.route('**/api/products', async (route) => {
          started.resolve()
          await release.promise
          try {
            await route.fulfill({
              status: 503,
              contentType: 'application/json',
              body: '{}',
            })
          } catch {
            /* A failed assertion may dispose this test's page. */
          } finally {
            handled.resolve()
          }
        })
        try {
          await observeBlockingLoader()
          await wake()
          await started.promise
          await expect(tab.locator('.inventory-content')).toHaveAttribute(
            'aria-busy',
            'true',
          )
          await expect(tab.locator('[data-product-id]')).toHaveCount(20)
          await expect(tab.locator('.inventory-update-status')).toHaveText(
            'Обновление данных…',
          )
          assert.equal(
            await table.evaluate((element, old) => element === old, node),
            true,
          )
          assert.equal(
            await table.evaluate((element) => element.scrollLeft),
            scroll,
          )
          await expect(table).toBeFocused()
          release.resolve()
          await handled.promise
          for (const [locale, warning] of [
            ['ru', 'могут быть устаревшими'],
            ['en', 'may be outdated'],
            ['uk', 'можуть бути застарілими'],
          ]) {
            await tab.getByTestId('locale-select').selectOption(locale)
            await expect(
              tab.locator('.inventory-content .alert-warning'),
            ).toContainText(warning)
          }
          await tab.getByTestId('locale-select').selectOption('ru')
          const artifact = join(tmpdir(), 'inventory-refresh-stale-narrow.png')
          await tab
            .locator('.inventory-content .alert-warning')
            .scrollIntoViewIfNeeded()
          await tab.screenshot({ path: artifact })
          console.log('Retained stale-data artifact:', artifact)
          await expect(tab.locator('[data-product-id]')).toHaveCount(20)
          assert.equal(
            await table.evaluate((element, old) => element === old, node),
            true,
          )
          await tab.unroute('**/api/products')
          const retry = tab.locator('.inventory-content .alert-warning button')
          await retry.focus()
          await tab.keyboard.press('Enter')
          await expect(tab.locator('.inventory-content')).toHaveAttribute(
            'aria-busy',
            'false',
          )
          await expect(
            tab.locator('.inventory-content .alert-warning'),
          ).toHaveCount(0)
          await expect(tab.locator('.inventory-content')).toBeFocused()
          assert.equal(
            await table.evaluate((element, old) => element === old, node),
            true,
          )
          assert.equal(
            await table.evaluate((element) => element.scrollLeft),
            scroll,
          )
          assert.equal(await tab.evaluate(() => window.__blockingLoaders), 0)
        } finally {
          release.resolve()
          await tab.unroute('**/api/products')
        }
        await tab.setViewportSize({ width: 1280, height: 900 })
      },
    )
    await check(
      'smooth unknown session validates before preparing a cross-resource destination',
      async () => {
        await tab.evaluate(() => {
          const app =
            document.querySelector('#__nuxt').__vue_app__.config
              .globalProperties
          app.$inventory.clear()
          app.$store.commit('patchSession', { status: 'unknown' })
          // Unknown-session layouts intentionally hide navigation links. Model
          // history/programmatic navigation rather than clicking a hidden link.
          void app.$router.push('/orders')
        })
        await expect(tab).toHaveURL(`${origin}/orders`)
        await expect(tab.locator('[data-order-id]')).toHaveCount(6)
        assert.equal((await inventory()).resource, 'orders')
        await nav('products').click()
        await expect(tab.locator('[data-product-id]')).toHaveCount(20)
        await tab.waitForLoadState('networkidle')
      },
    )
    await check(
      'smooth cancelled destination discards staging without clearing the current Products view',
      async () => {
        await tab.evaluate(() => {
          const router =
            document.querySelector('#__nuxt').__vue_app__.config
              .globalProperties.$router
          window.__cancelInventoryNavigation = router.beforeResolve((to) =>
            to.path === '/orders' ? false : undefined,
          )
        })
        const held = hold('orders')
        await held.install()
        const node = await tab
          .getByTestId('product-table-scroll')
          .elementHandle()
        try {
          await nav('orders').evaluate((link) => link.click())
          await held.started.promise
          await expect(tab.getByTestId('product-type-select')).toBeDisabled()
          held.release.resolve()
          await held.handled.promise
          await expect(tab.getByTestId('product-type-select')).toBeEnabled()
          await expect(tab).toHaveURL(`${origin}/products`)
          assert.equal((await inventory()).resource, 'products')
          assert.equal((await inventory()).activity, undefined)
          assert.equal(
            await tab
              .getByTestId('product-table-scroll')
              .evaluate((element, old) => element === old, node),
            true,
          )
        } finally {
          held.release.resolve()
          await held.remove()
          await tab.evaluate(() => window.__cancelInventoryNavigation())
        }
      },
    )
    await check(
      'smooth newer same-resource destination remains locked when older Orders navigation is cancelled',
      async () => {
        const orders = hold('orders'),
          products = hold('products')
        await orders.install()
        await products.install()
        try {
          await nav('orders').evaluate((link) => link.click())
          await orders.started.promise
          await nav('overview').evaluate((link) => link.click())
          await products.started.promise
          orders.release.resolve()
          await orders.handled.promise
          await expect(tab.getByTestId('product-type-select')).toBeDisabled()
          assert.equal((await inventory()).resource, 'products')
          assert.equal((await inventory()).activity?.navigation, true)
          products.release.resolve()
          await products.handled.promise
          await expect(tab).toHaveURL(`${origin}/overview`)
          await expect(tab.getByTestId('overview-total')).toHaveText('20')
          await expect(tab.getByTestId('product-type-chart')).toHaveAttribute(
            'data-chart-status',
            'ready',
          )
        } finally {
          orders.release.resolve()
          products.release.resolve()
          await orders.remove()
          await products.remove()
        }
      },
    )
    await check.withSignedOutSession(
      'smooth logout discards a held background response and all retained views',
      async () => {
        const held = hold('products', true)
        await held.install()
        try {
          await wake()
          await held.started.promise
          await expect(tab.getByTestId('overview-summary')).toBeVisible()
          await tab.getByRole('button', { name: 'Выйти', exact: true }).click()
          await expect(tab).toHaveURL(`${origin}/login`)
          held.release.resolve()
          await held.handled.promise
          await expect(tab.getByTestId('overview-summary')).toHaveCount(0)
          assert.deepEqual((await inventory()).products, [])
        } finally {
          held.release.resolve()
          await held.remove()
        }
      },
    )
  } finally {
    releases.forEach((release) => release())
    await context.close()
  }
}
