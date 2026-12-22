import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect } from '@playwright/test'

const filterKey = 'inventory:product-type'
export async function checkProducts({
  browser,
  origin,
  cookie,
  check,
  clientErrors,
}) {
  async function contextWithCookie(options = {}) {
    const context = await browser.newContext(options)
    await context.addCookies([
      {
        name: 'inventory_session',
        value: cookie.split('=').slice(1).join('='),
        url: origin,
        httpOnly: true,
      },
    ])
    return context
  }
  async function page(context) {
    const tab = await context.newPage()
    tab.on('pageerror', () => clientErrors.push('products-pageerror'))
    tab.on('console', (message) => {
      if (/hydration/i.test(message.text()))
        clientErrors.push('products-hydration')
    })
    return tab
  }
  const context = await contextWithCookie({
    viewport: { width: 1920, height: 1080 },
    timezoneId: 'America/Los_Angeles',
  })
  let all
  try {
    const tab = await page(context)
    await tab.addInitScript((key) => {
      if (!localStorage.getItem(key)) localStorage.setItem(key, 'Monitors')
    }, filterKey)
    all = (await (await context.request.get(`${origin}/api/products`)).json())
      .products
    const rows = tab.locator('[data-product-id]')
    const select = tab.getByTestId('product-type-select')
    const scroll = tab.getByTestId('product-table-scroll')
    const saved = () =>
      tab.evaluate((key) => localStorage.getItem(key), filterKey)
    const wake = () =>
      tab.evaluate(() => window.dispatchEvent(new Event('focus')))
    await check(
      'Products SSR defaults to all and saved filter reconciles after hydration',
      async () => {
        const response = await tab.goto(`${origin}/products`)
        const html = await response.text()
        assert.equal((html.match(/data-product-id=/g) ?? []).length, all.length)
        await expect(select).toHaveValue('Monitors')
        await expect(rows).toHaveCount(
          all.filter((product) => product.type === 'Monitors').length,
        )
        await expect(tab.locator('h1')).toContainText(`/ ${all.length}`)
        await expect(select).toHaveAccessibleName('Тип')
        await expect(scroll).toHaveAccessibleName('Список продуктов')
        assert.ok(!html.includes('Таблицу можно прокручивать'))
        await expect(tab.locator('.scroll-hint')).toHaveCount(0)
        assert.equal(
          await tab
            .locator('.products-header')
            .evaluate((element) => getComputedStyle(element).marginBlockEnd),
          '24px',
        )
      },
    )
    await check(
      'Products local filtering, exact prices, related orders, counts and desktop screenshot',
      async () => {
        await tab.waitForLoadState('networkidle')
        const snapshot = await tab.evaluate(() =>
          JSON.stringify(
            document.querySelector('#__nuxt').__vue_app__.config
              .globalProperties.$store.state.inventory,
          ),
        )
        let reads = 0
        const count = (request) => {
          if (new URL(request.url()).pathname === '/api/products') reads++
        }
        tab.on('request', count)
        try {
          for (const type of ['Laptops', 'Keyboards', 'Monitors', 'all']) {
            await select.selectOption(type)
            const expected = all.filter(
              (product) => type === 'all' || product.type === type,
            )
            await expect(rows).toHaveCount(expected.length)
            await expect(tab.getByTestId('product-result-count')).toHaveText(
              `Показано: ${expected.length} / Всего: ${all.length}`,
            )
            assert.equal(await saved(), type)
            assert.deepEqual(
              await rows.evaluateAll((elements) =>
                elements.map((element) => Number(element.dataset.productId)),
              ),
              expected.map((product) => product.id),
            )
          }
          assert.equal(reads, 0, 'Filter-only changes must not fetch inventory')
          assert.equal(
            await tab.evaluate(() =>
              JSON.stringify(
                document.querySelector('#__nuxt').__vue_app__.config
                  .globalProperties.$store.state.inventory,
              ),
            ),
            snapshot,
          )
        } finally {
          tab.off('request', count)
        }
        for (const product of all) {
          await expect(
            tab
              .locator(`[data-product-id="${product.id}"]`)
              .getByTestId('product-condition'),
          ).toHaveText(product.isNew === 1 ? 'Новый' : 'Б/У')
        }
        const first = rows.first()
        await expect(first.getByTestId('product-title')).toHaveText(
          all[0].title,
        )
        await expect(first).toContainText(all[0].orderTitle)
        for (const price of all[0].price)
          await expect(first).toContainText(`${price.value} ${price.symbol}`)
        await expect(tab.locator('thead th[scope="col"]')).toHaveCount(7)
        await expect(tab.locator('thead th').nth(2)).toHaveText('Состояние')
        await expect(first.getByTestId('product-condition-cell')).toHaveText(
          all[0].isNew === 1 ? 'Новый' : 'Б/У',
        )
        await expect(
          first.locator('th [data-testid="product-condition"]'),
        ).toHaveCount(0)
        await expect(tab.locator('tbody th[scope="row"]')).toHaveCount(
          all.length,
        )
        const path = join(tmpdir(), 'inventory-products-desktop.png')
        await tab.screenshot({ path, fullPage: true })
        console.log(`Products visual artifact: ${path}`)
      },
    )
    await check(
      'Products all-language labels and west-of-UTC warranty dates, keyboard scrolling',
      async () => {
        const titles = await tab.getByTestId('product-title').allTextContents()
        for (const [locale, label, condition] of [
          ['ru', 'Название продукта', 'Состояние'],
          ['en', 'Product title', 'Condition'],
          ['uk', 'Назва продукту', 'Стан'],
        ]) {
          await tab.getByTestId('locale-select').selectOption(locale)
          await expect(tab.locator('thead th').first()).toHaveText(label)
          await expect(tab.locator('thead th').nth(2)).toHaveText(condition)
          assert.deepEqual(
            await tab.getByTestId('product-title').allTextContents(),
            titles,
          )
          const labels = {
            ru: ['Б/У', 'Новый'],
            en: ['Used', 'New'],
            uk: ['Вживаний', 'Новий'],
          }[locale]
          for (const product of all) {
            await expect(
              tab
                .locator(`[data-product-id="${product.id}"]`)
                .getByTestId('product-condition'),
            ).toHaveText(labels[product.isNew])
          }
          const warranty = rows.first().locator('time').first()
          assert.equal(
            await warranty.getAttribute('datetime'),
            all[0].guarantee.start,
          )
          await expect(warranty).toHaveText(
            new Intl.DateTimeFormat(
              { ru: 'ru-RU', en: 'en-GB', uk: 'uk-UA' }[locale],
              {
                timeZone: 'UTC',
                year: 'numeric',
                month: 'short',
                day: '2-digit',
              },
            ).format(new Date(all[0].guarantee.start)),
          )
        }
        await tab.getByTestId('locale-select').selectOption('ru')
        await tab.setViewportSize({ width: 390, height: 844 })
        await tab.emulateMedia({ reducedMotion: 'reduce' })
        assert.equal(
          await tab.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        )
        assert.equal(
          await scroll.evaluate(
            (element) => element.scrollWidth > element.clientWidth,
          ),
          true,
        )
        assert.equal(
          await tab
            .locator('.products-header')
            .evaluate((element) => getComputedStyle(element).marginBlockEnd),
          '24px',
        )
        await select.focus()
        await tab.keyboard.press('Tab')
        await expect(scroll).toBeFocused()
        await tab.keyboard.press('ArrowRight')
        await expect
          .poll(() => scroll.evaluate((element) => element.scrollLeft))
          .toBeGreaterThan(0)
        const path = join(tmpdir(), 'inventory-products-narrow.png')
        await tab.screenshot({ path, fullPage: true })
        console.log(`Products visual artifact: ${path}`)
        await tab.setViewportSize({ width: 1920, height: 1080 })
      },
    )
    await check(
      'Products pending/error does not reset preference; retry restores data and focus',
      async () => {
        await select.selectOption('Monitors')
        await tab.route('**/api/products', (route) =>
          route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: '{}',
          }),
        )
        await scroll.focus()
        await wake()
        await expect(
          tab.locator('.inventory-content .alert-warning'),
        ).toContainText('Не удалось обновить данные')
        await expect(scroll).toBeFocused()
        await expect(rows).toHaveCount(
          all.filter((product) => product.type === 'Monitors').length,
        )
        await expect(select).toHaveValue('Monitors')
        assert.equal(await saved(), 'Monitors')
        await tab.unroute('**/api/products')
        let release
        const held = new Promise((resolve) => {
          release = resolve
        })
        await tab.route('**/api/products', async (route) => {
          await held
          try {
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({ products: all }),
            })
          } catch {
            /* Superseded read. */
          }
        })
        try {
          await tab.locator('.inventory-content .alert-warning button').click()
          await expect(tab.locator('.inventory-content')).toHaveAttribute(
            'aria-busy',
            'true',
          )
          await expect(select).toHaveValue('Monitors')
          assert.equal(await saved(), 'Monitors')
        } finally {
          release()
        }
        await expect(rows).toHaveCount(
          all.filter((product) => product.type === 'Monitors').length,
        )
        await tab.unroute('**/api/products')
      },
    )
    await check(
      'Products missing-type and empty-data repair only after successful refresh; reset restores options',
      async () => {
        const remaining = all.filter((product) => product.type !== 'Monitors')
        await tab.route('**/api/products', (route) =>
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ products: remaining }),
          }),
        )
        await wake()
        await expect(rows).toHaveCount(remaining.length)
        await expect(select).toHaveValue('all')
        assert.equal(await saved(), 'all')
        await expect(select.locator('option[value="Monitors"]')).toHaveCount(0)
        await tab.unroute('**/api/products')
        await wake()
        await expect(rows).toHaveCount(all.length)
        await expect(select.locator('option')).toHaveCount(4)
        await select.selectOption('Laptops')
        await tab.route('**/api/products', (route) =>
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: '{"products":[]}',
          }),
        )
        await wake()
        await expect(
          tab
            .getByTestId('protected-products')
            .getByRole('status')
            .filter({ hasText: 'Продуктов пока нет.' }),
        ).toBeVisible()
        await expect(select).toHaveValue('all')
        assert.equal(await saved(), 'all')
        await expect(rows).toHaveCount(0)
        await tab.unroute('**/api/products')
        await wake()
        await expect(rows).toHaveCount(all.length)
        await select.selectOption('Keyboards')
        const response = await tab.reload()
        assert.equal(
          ((await response.text()).match(/data-product-id=/g) ?? []).length,
          all.length,
        )
        await expect(select).toHaveValue('Keyboards')
        await expect(rows).toHaveCount(
          all.filter((product) => product.type === 'Keyboards').length,
        )
      },
    )
  } finally {
    await context.close()
  }

  await check(
    'Products invalid/missing/denied storage stays usable without hydration warnings',
    async () => {
      for (const mode of ['invalid', 'missing', 'denied']) {
        const context = await contextWithCookie()
        try {
          await context.addInitScript(
            ({ key, mode }) => {
              if (location.origin === 'null') return
              if (mode === 'invalid') localStorage.setItem(key, 'Cameras')
              if (mode === 'missing')
                Object.defineProperty(window, 'localStorage', {
                  value: undefined,
                })
              if (mode === 'denied')
                Object.defineProperty(window, 'localStorage', {
                  get() {
                    throw new DOMException('denied', 'SecurityError')
                  },
                })
            },
            { key: filterKey, mode },
          )
          const tab = await page(context)
          await tab.goto(`${origin}/products`)
          await tab.waitForFunction(() =>
            Boolean(document.querySelector('#__nuxt')?.__vue_app__),
          )
          const select = tab.getByTestId('product-type-select')
          await expect(select).toHaveValue('all')
          await select.selectOption('Laptops')
          await expect(select).toHaveValue('Laptops')
          await expect(tab.locator('[data-product-id]')).toHaveCount(
            all.filter((product) => product.type === 'Laptops').length,
          )
        } finally {
          await context.close()
        }
      }
    },
  )
  await check.withSignedOutSession(
    'Products filter survives real logout/login in an independent session',
    async () => {
      const context = await browser.newContext()
      try {
        const tab = await page(context)
        async function login() {
          await tab.locator('#username').fill('demo')
          await tab.locator('#password').fill('demo-inventory-2026')
          await tab.locator('button[type="submit"]').click()
          await expect(tab).toHaveURL(`${origin}/orders`)
        }
        async function products() {
          await tab
            .getByRole('navigation')
            .getByRole('link', { name: 'Продукты', exact: true })
            .click()
          await expect(tab.getByTestId('product-type-select')).toBeVisible()
        }
        await tab.goto(`${origin}/login`)
        await tab.waitForFunction(() =>
          Boolean(document.querySelector('#__nuxt')?.__vue_app__),
        )
        await login()
        await products()
        await tab.getByTestId('product-type-select').selectOption('Keyboards')
        await tab.getByRole('button', { name: 'Выйти', exact: true }).click()
        await expect(tab).toHaveURL(`${origin}/login`)
        assert.equal(
          await tab.evaluate((key) => localStorage.getItem(key), filterKey),
          'Keyboards',
        )
        await login()
        await products()
        await expect(tab.getByTestId('product-type-select')).toHaveValue(
          'Keyboards',
        )
        await expect(tab.locator('[data-product-id]')).toHaveCount(
          all.filter((product) => product.type === 'Keyboards').length,
        )
      } finally {
        await context.close()
      }
    },
  )
}
