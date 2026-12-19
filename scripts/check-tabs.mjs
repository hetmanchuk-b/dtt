import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

export async function checkTabs({
  browser,
  origin,
  a1,
  a2,
  b1,
  check,
  clientErrors,
}) {
  const tabs = [a1, a2, b1]
  const viewport = a1.viewportSize()
  const sockets = []
  const observeSocket = (socket) => {
    if (new URL(socket.url()).pathname === '/socket.io/') sockets.push(socket)
  }
  const live = async (tab, count) => {
    await expect(tab.getByTestId('tab-counter')).toHaveAttribute(
      'data-state',
      'live',
      { timeout: 12000 },
    )
    await expect(tab.getByTestId('tab-count')).toHaveText(String(count), {
      timeout: 12000,
    })
  }
  const allLive = (count) => Promise.all(tabs.map((tab) => live(tab, count)))
  let anonymous
  a1.on('websocket', observeSocket)
  try {
    await check(
      'tab counter authenticated SSR placeholder and three live tabs',
      async () => {
        const response = await a1.context().request.get(`${origin}/orders`)
        assert.equal(response.status(), 200)
        const html = await response.text()
        assert.ok(
          /<[^>]*data-testid="tab-counter"[^>]*data-state="idle"|<[^>]*data-state="idle"[^>]*data-testid="tab-counter"/.test(
            html,
          ),
          'Authenticated SSR must render an idle tab-counter placeholder',
        )
        assert.ok(!html.includes('data-testid="tab-count"'))
        await allLive(3)
        // Observe a complete connection from hydration, then retain that socket
        // across client-side navigation, visibility changes and locale updates.
        await a1.reload()
        await allLive(3)
        await expect.poll(() => sockets.length).toBe(1)
      },
    )
    const socket = sockets[0]
    await check(
      'protected client navigation keeps the same WebSocket',
      async () => {
        for (const [path, label] of [
          ['products', 'Продукты'],
          ['overview', 'Обзор'],
          ['orders', 'Приходы'],
        ]) {
          await a1
            .getByRole('navigation')
            .getByRole('link', { name: label, exact: true })
            .click()
          await expect(a1).toHaveURL(`${origin}/${path}`)
          await expect(a1.getByTestId(`protected-${path}`)).toBeVisible()
          await allLive(3)
          assert.equal(sockets.length, 1)
          assert.equal(socket.isClosed(), false)
        }
      },
    )
    await check.withSignedOutSession(
      'anonymous login creates no WebSocket and does not count',
      async () => {
        anonymous = await browser.newContext()
        const tab = await anonymous.newPage()
        let connections = 0
        tab.on('websocket', () => connections++)
        tab.on('pageerror', () => clientErrors.push('tabs-pageerror'))
        tab.on('console', (message) => {
          if (/hydration/i.test(message.text()))
            clientErrors.push('tabs-hydration')
        })
        const response = await tab.goto(`${origin}/login`)
        assert.ok(
          !(await response.text()).includes('data-testid="tab-counter"'),
        )
        await expect(tab.locator('#username')).toBeVisible()
        await tab.waitForFunction(() =>
          Boolean(document.querySelector('#__nuxt')?.__vue_app__),
        )
        await tab.evaluate(() => window.dispatchEvent(new Event('focus')))
        await tab.waitForTimeout(500)
        await expect(tab.getByTestId('tab-counter')).toHaveCount(0)
        assert.equal(connections, 0)
        await allLive(3)
        await anonymous.close()
        anonymous = undefined
      },
    )
    await check(
      'hidden-tab lifecycle and wake retain the counted connection',
      async () => {
        await b1.bringToFront()
        // Headless Chromium does not consistently hide background pages. Exercise
        // the actual visibility listeners with an explicit hidden/visible cycle.
        await a1.evaluate(() => {
          Object.defineProperty(document, 'visibilityState', {
            configurable: true,
            value: 'hidden',
          })
          Object.defineProperty(document, 'hidden', {
            configurable: true,
            value: true,
          })
          document.dispatchEvent(new Event('visibilitychange'))
        })
        try {
          await a1.waitForTimeout(500)
          await allLive(3)
          assert.equal(socket.isClosed(), false)
        } finally {
          await a1.evaluate(() => {
            delete document.visibilityState
            delete document.hidden
            document.dispatchEvent(new Event('visibilitychange'))
            window.dispatchEvent(new Event('focus'))
          })
        }
        await a1.bringToFront()
        await a1.waitForTimeout(500)
        await allLive(3)
        assert.equal(sockets.length, 1)
        assert.equal(socket.isClosed(), false)
      },
    )
    await check('tab counter RU EN UK text and narrow layout', async () => {
      await a1.setViewportSize({ width: 390, height: 844 })
      for (const [locale, label] of [
        ['ru', 'Активные вкладки'],
        ['en', 'Active tabs'],
        ['uk', 'Активні вкладки'],
      ]) {
        await a1.getByTestId('locale-select').selectOption(locale)
        await expect(a1.getByTestId('tab-counter')).toContainText(label)
        await live(a1, 3)
        await expect(a1.getByTestId('tab-counter')).toBeInViewport()
        await expect
          .poll(() =>
            a1.evaluate(
              () =>
                document.documentElement.scrollWidth <=
                document.documentElement.clientWidth + 1,
            ),
          )
          .toBe(true)
      }
      await a1.getByTestId('locale-select').selectOption('ru')
      if (viewport) await a1.setViewportSize(viewport)
      assert.equal(sockets.length, 1)
      assert.equal(socket.isClosed(), false)
    })
    await check.withSignedOutSession(
      'shared-cookie logout removes both counters but preserves browser B',
      async () => {
        await a1.getByRole('button', { name: 'Выйти', exact: true }).click()
        for (const tab of [a1, a2]) {
          await expect(tab).toHaveURL(`${origin}/login`, { timeout: 12000 })
          await expect(tab.getByTestId('tab-counter')).toHaveCount(0)
          await expect(tab.getByTestId('tab-count')).toHaveCount(0)
          await expect(tab.getByTestId('session-user')).toHaveCount(0)
        }
        await expect.poll(() => socket.isClosed()).toBe(true)
        await expect(b1).toHaveURL(`${origin}/orders`)
        await live(b1, 1)
      },
    )
    await check.withSignedOutSession(
      'login restores both browser A tabs and global count three',
      async () => {
        await a1.locator('#username').fill('demo')
        await a1.locator('#password').fill('demo-inventory-2026')
        await a1.locator('button[type="submit"]').click()
        for (const tab of [a1, a2])
          await expect(tab).toHaveURL(`${origin}/orders`, { timeout: 12000 })
        await allLive(3)
        await expect.poll(() => sockets.length).toBe(2)
      },
    )
  } finally {
    a1.off('websocket', observeSocket)
    if (anonymous) await anonymous.close()
    if (!a1.isClosed()) {
      await a1.getByTestId('locale-select').selectOption('ru')
      if (viewport) await a1.setViewportSize(viewport)
    }
  }
}
