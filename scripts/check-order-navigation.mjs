import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkOrderNavigation({
  browser,
  origin,
  cookie,
  check,
  clientErrors,
}) {
  function observe(page) {
    page.on('pageerror', () => clientErrors.push('order-navigation-pageerror'))
    page.on('console', (message) => {
      if (/hydration/i.test(message.text()))
        clientErrors.push('order-navigation-hydration')
    })
  }
  const context = await browser.newContext()
  await context.addCookies([
    {
      name: 'inventory_session',
      value: cookie.split('=').slice(1).join('='),
      url: origin,
      httpOnly: true,
    },
  ])
  const tab = await context.newPage()
  observe(tab)
  const panel = tab.getByTestId('order-details')
  const row = (id) => tab.locator(`[data-order-id="${id}"] .order-select`)
  const mounted = (page) =>
    page.waitForFunction(() =>
      Boolean(document.querySelector('#__nuxt')?.__vue_app__),
    )
  try {
    const inventory = await (
      await context.request.get(`${origin}/api/orders`)
    ).json()
    const titles = new Map(
      inventory.orders.map((order) => [order.id, order.title]),
    )
    assert.equal(titles.size, 6)
    await check(
      'Products native order links and selected-order SSR/hydration',
      async () => {
        await tab.goto(`${origin}/products`)
        await mounted(tab)
        const link = tab.locator('a[href^="/orders?order="]').first()
        await expect(link).toHaveAttribute('href', '/orders?order=1')
        await expect(link).toHaveText(titles.get(1))
        // A genuine native middle-click opens an independent tab with the same URL.
        const opened = context.waitForEvent('page')
        await link.click({ button: 'middle' })
        const newTab = await opened
        observe(newTab)
        try {
          await expect(
            newTab.getByTestId('order-details').locator('h2'),
          ).toHaveText(titles.get(1))
        } finally {
          await newTab.close()
        }
        await tab.bringToFront()
        await link.focus()
        await tab.keyboard.press('Enter')
        await expect(tab).toHaveURL(`${origin}/orders?order=1`)
        await expect(panel.locator('h2')).toHaveText(titles.get(1))
        const response = await tab.reload()
        const html = await response.text()
        assert.ok(
          html.includes('data-testid="order-details"'),
          'selected details must be SSR-rendered',
        )
        assert.ok(
          html.includes('data-detail-product-id="1"'),
          'selected products must be SSR-rendered',
        )
        await expect(panel.locator('h2')).toHaveText(titles.get(1))
        await mounted(tab)
        const selectedPages = await Promise.all(
          [1, 2].map(async (id) => {
            const response = await context.request.get(
              `${origin}/orders?order=${id}`,
            )
            assert.equal(response.status(), 200)
            const html = await response.text()
            assert.ok(
              html.includes(`>${titles.get(id)}</h2>`),
              'SSR must render the requested selection only',
            )
            assert.ok(
              !html.includes(`>${titles.get(id === 1 ? 2 : 1)}</h2>`),
              'SSR selected detail must be request-local',
            )
          }),
        )
        assert.equal(selectedPages.length, 2)
      },
    )
    await check(
      'SPA opening/switching/closing and Back/Forward preserve query/hash without list reload',
      async () => {
        await tab.goto(`${origin}/orders?keep=yes#details`)
        await mounted(tab)
        // Query-only selection must not depend on or reset the ready list.
        let listReads = 0
        await tab.route('**/api/orders', (route) => {
          listReads++
          return route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: '{}',
          })
        })
        try {
          await row(1).click()
          await expect(panel.locator('h2')).toHaveText(titles.get(1))
          await expect(tab).toHaveURL(
            `${origin}/orders?keep=yes&order=1#details`,
          )
          await row(2).click()
          await expect(panel.locator('h2')).toHaveText(titles.get(2))
          await panel.locator('.close-details').click()
          await expect(panel).toHaveCount(0)
          await expect(tab).toHaveURL(`${origin}/orders?keep=yes#details`)
          await expect(row(2)).toBeFocused()
          await tab.goBack()
          await expect(panel.locator('h2')).toHaveText(titles.get(2))
          await tab.goBack()
          await expect(panel.locator('h2')).toHaveText(titles.get(1))
          await tab.goBack()
          await expect(panel).toHaveCount(0)
          await tab.goForward()
          await expect(panel.locator('h2')).toHaveText(titles.get(1))
          await expect(tab.locator('[data-order-id]')).toHaveCount(6)
          assert.equal(
            listReads,
            0,
            'selection-only history must reuse the ready list',
          )
        } finally {
          await tab.unroute('**/api/orders')
        }
      },
    )
    await check(
      'invalid/repeated/missing order selection cleans only the order query',
      async () => {
        for (const value of [
          '0',
          '01',
          '-1',
          '2147483648',
          'bad',
          '1&order=2',
        ]) {
          await tab.goto(`${origin}/orders?keep=yes&order=${value}#details`)
          await expect(tab).toHaveURL(`${origin}/orders?keep=yes#details`)
          await expect(panel).toHaveCount(0)
        }
        await tab.goto(`${origin}/orders?keep=yes&order=999999#details`)
        await expect(
          tab.getByTestId('protected-orders').getByRole('status'),
        ).toHaveText('Приход больше недоступен.')
        await expect(tab).toHaveURL(`${origin}/orders?keep=yes#details`)
        await expect(panel).toHaveCount(0)
        await row(1).click()
        await expect(panel.locator('h2')).toHaveText(titles.get(1))
        await expect(
          tab.getByTestId('protected-orders').getByRole('status'),
        ).toHaveCount(0)
      },
    )
    await check.withSignedOutSession(
      'anonymous selected-order link returns after login; ordinary/unsafe login stays internal',
      async () => {
        for (const [path, destination] of [
          ['/orders?order=2', '/orders?order=2'],
          ['/login', '/orders'],
          [
            '/login?order=1&redirect=https%3A%2F%2Fevil.example',
            '/orders?order=1',
          ],
          ['/login?order=1&returnTo=%2F%2Fevil.example', '/orders?order=1'],
          ['/login?order=https%3A%2F%2Fevil.example', '/orders'],
          ['/login?order=1&order=2', '/orders'],
        ]) {
          const clean = await browser.newContext()
          try {
            const loginTab = await clean.newPage()
            observe(loginTab)
            await loginTab.goto(`${origin}${path}`)
            await mounted(loginTab)
            if (path.startsWith('/orders'))
              await expect(loginTab).toHaveURL(`${origin}/login?order=2`)
            await loginTab.locator('#username').fill('demo')
            await loginTab.locator('#password').fill('demo-inventory-2026')
            await loginTab.locator('button[type="submit"]').click()
            await expect(loginTab).toHaveURL(`${origin}${destination}`)
            if (destination.includes('?')) {
              const id = Number(
                new URL(loginTab.url()).searchParams.get('order'),
              )
              await expect(
                loginTab.getByTestId('order-details').locator('h2'),
              ).toHaveText(titles.get(id))
            }
          } finally {
            await clean.close()
          }
        }
      },
    )
  } finally {
    await context.close()
  }
}
