import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect } from '@playwright/test'

export async function checkOrders({
  browser,
  origin,
  cookie,
  check,
  clientErrors,
}) {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    timezoneId: 'America/Los_Angeles',
  })
  await context.addCookies([
    {
      name: 'inventory_session',
      value: cookie.split('=').slice(1).join('='),
      url: origin,
      httpOnly: true,
    },
  ])
  const tab = await context.newPage()
  tab.on('pageerror', () => clientErrors.push('orders-pageerror'))
  tab.on('console', (message) => {
    if (/hydration/i.test(message.text())) clientErrors.push('orders-hydration')
  })
  const row = (id) => tab.locator(`[data-order-id="${id}"]`)
  const select = (id) => row(id).locator('.order-select')
  const panel = tab.getByTestId('order-details')
  const navigate = (label) =>
    tab
      .getByRole('navigation')
      .getByRole('link', { name: label, exact: true })
      .click()
  async function ready() {
    await expect(tab.locator('[data-order-id]')).toHaveCount(6)
    await tab.waitForFunction(() =>
      Boolean(document.querySelector('#__nuxt')?.__vue_app__),
    )
  }
  async function close() {
    await panel.getByRole('button', { name: /Закрыть|Close|Закрити/ }).click()
    await expect(panel).toHaveCount(0)
  }
  try {
    await tab.goto(`${origin}/orders`)
    await ready()
    const expected = (
      await (await context.request.get(`${origin}/api/orders/1`)).json()
    ).order
    await check(
      'Orders desktop layout, ownership, exact totals and keyboard focus',
      async () => {
        await expect(row(6)).toContainText('0.00 USD')
        await expect(row(6)).toContainText('0.00 UAH')
        await expect(row(1).locator('time')).toHaveCount(2)
        await expect(row(1)).toContainText(expected.totals.USD)
        await expect(row(1)).toContainText(expected.totals.UAH)
        assert.equal(
          await tab
            .locator('.orders-heading')
            .evaluate((element) => getComputedStyle(element).marginBlockEnd),
          '24px',
        )
        const closedShot = join(tmpdir(), 'inventory-orders-closed.png')
        await tab.screenshot({ path: closedShot, fullPage: true })
        await select(1).focus()
        await tab.keyboard.press('Enter')
        await expect(panel.locator('[data-detail-product-id]')).toHaveCount(
          expected.productCount,
        )
        await expect(panel.locator('h2')).toBeFocused()
        assert.deepEqual(
          await panel
            .locator('[data-detail-product-id]')
            .evaluateAll((elements) =>
              elements.map((element) =>
                Number(element.dataset.detailProductId),
              ),
            ),
          expected.products.map((product) => product.id),
        )
        const listBox = await tab.locator('.order-list').boundingBox()
        const panelBox = await panel.boundingBox()
        assert.ok(panelBox.x > listBox.x + listBox.width)
        const openShot = join(tmpdir(), 'inventory-orders-open.png')
        await tab.screenshot({ path: openShot, fullPage: true })
        console.log(`Orders visual artifacts: ${closedShot}; ${openShot}`)
        await tab.keyboard.press('Escape')
        await expect(panel).toHaveCount(0)
        await expect(select(1)).toBeFocused()
        await tab.keyboard.press('Space')
        await expect(panel.locator('h2')).toBeFocused()
        await close()
        await expect(select(1)).toBeFocused()
        await select(6).click()
        await expect(panel).toContainText('В этом приходе нет продуктов.')
        await close()
      },
    )
    await check(
      'Orders RU/EN/UK dates, narrow layout and reduced motion',
      async () => {
        for (const [locale, title] of [
          ['ru', 'Приходы'],
          ['en', 'Orders'],
          ['uk', 'Надходження'],
        ]) {
          await tab.locator('.shell-header select').selectOption(locale)
          await expect(tab.locator('h1')).toContainText(title)
          const times = await row(1).locator('time').allTextContents()
          assert.equal(times.length, 2)
          assert.notEqual(times[0], times[1])
          assert.match(times[1], /UTC/)
          await select(1).click()
          await expect(panel.locator('h2')).toHaveText(expected.title)
          await expect(panel.locator('[data-detail-product-id]')).toHaveCount(
            expected.productCount,
          )
          const labels = {
            ru: ['Б/У', 'Новый'],
            en: ['Used', 'New'],
            uk: ['Вживаний', 'Новий'],
          }[locale]
          for (const product of expected.products) {
            await expect(
              panel
                .locator(`[data-detail-product-id="${product.id}"]`)
                .getByTestId('product-condition'),
            ).toHaveText(labels[product.isNew])
          }
          await close()
        }
        await tab.locator('.shell-header select').selectOption('ru')
        await tab.emulateMedia({ reducedMotion: 'reduce' })
        await tab.setViewportSize({ width: 390, height: 844 })
        await select(1).click()
        await expect(panel.locator('[data-detail-product-id]')).toHaveCount(
          expected.productCount,
        )
        const listBox = await tab.locator('.order-list').boundingBox()
        const panelBox = await panel.boundingBox()
        assert.ok(panelBox.y >= listBox.y + listBox.height)
        assert.equal(
          await tab.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        )
        await expect(panel.locator('h2')).toBeInViewport()
        assert.equal(
          await tab
            .locator('.orders-heading')
            .evaluate((element) => getComputedStyle(element).marginBlockEnd),
          '24px',
        )
        const narrowShot = join(tmpdir(), 'inventory-orders-narrow.png')
        await tab.screenshot({ path: narrowShot, fullPage: true })
        console.log(`Orders visual artifact: ${narrowShot}`)
        await close()
        await expect(select(1)).toBeInViewport()
        await tab.setViewportSize({ width: 1920, height: 1080 })
        await tab.emulateMedia({ reducedMotion: 'no-preference' })
      },
    )
    await check(
      'detail service failure retains Orders and retry repairs it; 404 recovers',
      async () => {
        await tab.route('**/api/orders/1', (route) =>
          route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: '{}',
          }),
        )
        await select(1).click()
        await expect(panel.getByRole('alert')).toContainText(
          'Не удалось загрузить состав',
        )
        await expect(tab.locator('[data-order-id]')).toHaveCount(6)
        await tab.unroute('**/api/orders/1')
        await panel.getByRole('button', { name: 'Повторить загрузку' }).click()
        await expect(panel.locator('h2')).toBeFocused()
        await expect(panel.locator('[data-detail-product-id]')).toHaveCount(
          expected.productCount,
        )
        await close()
        await tab.route('**/api/orders/1', (route) =>
          route.fulfill({
            status: 404,
            contentType: 'application/json',
            body: '{}',
          }),
        )
        await select(1).click()
        await expect(panel).toHaveCount(0)
        await expect(
          tab
            .getByTestId('protected-orders')
            .getByRole('status')
            .filter({ hasText: 'Приход больше недоступен.' }),
        ).toBeVisible()
        await ready()
        await tab.unroute('**/api/orders/1')
      },
    )
    await check(
      'Orders selection revalidates on wake and closes if absent from refreshed list',
      async () => {
        await select(1).click()
        await expect(panel.locator('[data-detail-product-id]')).toHaveCount(
          expected.productCount,
        )
        let detailReads = 0
        const count = (request) => {
          if (request.url() === `${origin}/api/orders/1`) detailReads++
        }
        tab.on('request', count)
        try {
          await tab.evaluate(() => window.dispatchEvent(new Event('focus')))
          await expect.poll(() => detailReads).toBeGreaterThan(0)
          await expect(panel.locator('[data-detail-product-id]')).toHaveCount(
            expected.productCount,
          )
          const inventory = await (
            await context.request.get(`${origin}/api/orders`)
          ).json()
          await tab.route('**/api/orders', (route) =>
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                orders: inventory.orders.filter((order) => order.id !== 1),
              }),
            }),
          )
          await tab.evaluate(() => window.dispatchEvent(new Event('focus')))
          await expect(panel).toHaveCount(0)
          await expect(tab.locator('[data-order-id]')).toHaveCount(5)
          await expect(tab.locator('h1')).toBeFocused()
        } finally {
          tab.off('request', count)
          await tab.unroute('**/api/orders')
        }
        await tab.evaluate(() => window.dispatchEvent(new Event('focus')))
        await ready()
      },
    )
    for (const operation of ['switch', 'close', 'navigate', 'logout']) {
      await check.withSignedOutSession(
        `detail delayed response cannot survive ${operation}`,
        async () => {
          let release
          const gate = new Promise((resolve) => {
            release = resolve
          })
          let arrived
          const started = new Promise((resolve) => {
            arrived = resolve
          })
          let finished
          const handled = new Promise((resolve) => {
            finished = resolve
          })
          const handler = async (route) => {
            const response = await route.fetch()
            arrived()
            await gate
            try {
              await route.fulfill({ response })
            } catch {
              /* Request was cancelled. */
            } finally {
              finished()
            }
          }
          await tab.route('**/api/orders/1', handler)
          try {
            await select(1).click()
            await started
            await expect(panel.locator('[data-detail-product-id]')).toHaveCount(
              0,
            )
            if (operation === 'switch') {
              await select(6).click()
              await expect(panel).toContainText('В этом приходе нет продуктов.')
            } else if (operation === 'close') {
              await close()
            } else if (operation === 'navigate') {
              await navigate('Продукты')
              await expect(tab.getByTestId('protected-products')).toBeVisible()
            } else {
              // Do not revoke the shared caller cookie: detach our cookie first,
              // then exercise the real UI invalidation/route cleanup on logout.
              await context.clearCookies({ name: 'inventory_session' })
              await tab
                .getByRole('button', { name: 'Выйти', exact: true })
                .click()
              await expect(tab).toHaveURL(`${origin}/login`)
            }
            release()
            if (operation === 'switch') {
              await expect(
                panel.locator('[data-detail-product-id]'),
              ).toHaveCount(0)
              await close()
            } else await expect(panel).toHaveCount(0)
          } finally {
            release()
            await handled
            await tab.unroute('**/api/orders/1', handler)
          }
          if (operation === 'navigate') {
            await navigate('Приходы')
            await ready()
          }
        },
      )
    }
  } finally {
    await context.close()
  }
}
