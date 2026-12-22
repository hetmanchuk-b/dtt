import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { resetDemo } from '../server/database/demo.mjs'
import { observeBrowserContext } from './browser-diagnostics.mjs'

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
            () => reject(new Error('Order creation gate timed out')),
            30000,
          )
        }),
      ]).finally(() => clearTimeout(timer))
    },
  }
}

export async function checkOrderCreation({
  browser,
  origin,
  cookie,
  database,
  check,
  clientErrors,
}) {
  // Only check-session's random, disposable database schema may be mutated.
  assert.match(
    (await database.query('SELECT current_schema() AS name')).rows[0].name,
    /^session_[a-f0-9]{32}$/,
  )
  assert.ok(
    ['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname),
  )
  const endpoint = `${origin}/api/orders`
  const dialog = (tab) => tab.getByTestId('order-create-dialog')
  const add = (tab) => tab.getByTestId('add-order')
  const confirm = (tab) => tab.getByTestId('confirm-order-create')
  const refresh = (tab) => tab.getByTestId('check-order-create')
  const input = (tab, name) => dialog(tab).locator(`[name="${name}"]`)
  const panel = (tab) => tab.getByTestId('order-details')
  const row = (tab, id) => tab.locator(`[data-order-id="${id}"]`)
  const mounted = (tab) =>
    tab.waitForFunction(() =>
      Boolean(document.querySelector('#__nuxt')?.__vue_app__),
    )
  async function visit(tab, path = '/orders') {
    await tab.goto(`${origin}${path}`)
    await mounted(tab)
    await tab.waitForLoadState('networkidle')
    await expect(tab.getByTestId('protected-orders')).toBeVisible()
  }
  async function open(tab) {
    await add(tab).click()
    await expect(dialog(tab)).toBeVisible()
    await expect(confirm(tab)).toBeEnabled()
  }
  async function cancel(tab) {
    await tab.getByTestId('cancel-order-create').click()
    await expect(dialog(tab)).not.toBeVisible()
    // Native close hides the element before its queued close event clears Vue
    // state. Reopening sooner can still target the previous open intent.
    await expect(dialog(tab).locator('form')).toHaveCount(0)
  }
  async function fill(
    tab,
    title = 'Browser-created order',
    date = '2024-02-29',
  ) {
    await input(tab, 'title').fill(title)
    await input(tab, 'date').fill(date)
  }
  async function orders(context) {
    const response = await context.request.get(endpoint)
    assert.equal(response.status(), 200)
    return (await response.json()).orders
  }
  async function snapshot(context) {
    const response = await context.request.get(`${origin}/api/products`)
    assert.equal(response.status(), 200)
    return { orders: await orders(context), products: await response.json() }
  }
  async function push(tab, path) {
    await tab.evaluate((destination) => {
      void document
        .querySelector('#__nuxt')
        .__vue_app__.config.globalProperties.$router.push(destination)
    }, path)
    await expect(tab).toHaveURL(`${origin}${path}`)
  }
  async function wake(tab) {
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
  async function scenario(name, operation, signedOut = false) {
    const run = signedOut ? check.withSignedOutSession.bind(check) : check
    await run(name, async () => {
      await resetDemo(database)
      let context
      try {
        context = await browser.newContext({
          viewport: { width: 1280, height: 900 },
          timezoneId: 'America/Los_Angeles',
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
  async function verifyCreated(
    context,
    before,
    order,
    title,
    date,
    description,
  ) {
    assert.deepEqual(order, {
      id: order.id,
      title,
      description,
      date: `${date}T00:00:00.000Z`,
      productCount: 0,
      totals: { USD: '0.00', UAH: '0.00' },
    })
    assert.ok(Number.isInteger(order.id) && order.id > 0)
    const after = await snapshot(context)
    assert.equal(after.orders.length, before.orders.length + 1)
    assert.deepEqual(
      after.orders.find((item) => item.id === order.id),
      order,
    )
    assert.deepEqual(
      after.orders.filter((item) => item.id !== order.id),
      before.orders,
      'Existing orders must remain unchanged',
    )
    assert.deepEqual(after.products, before.products)
    const persisted = await database.query(
      `SELECT title, description, to_char(date AT TIME ZONE 'UTC',
       'YYYY-MM-DD HH24:MI:SS') AS date FROM orders WHERE id = $1`,
      [order.id],
    )
    assert.deepEqual(persisted.rows, [
      { title, description, date: `${date} 00:00:00` },
    ])
  }
  try {
    await scenario(
      'order create keyboard/cancel, RU EN UK, local date default and narrow form without writes',
      async (context, tab) => {
        const before = await snapshot(context)
        // Keep the mock within one day of the real session clock: far-away dates
        // would overflow authentication expiry timers rather than test this form.
        const fixed = new Date()
        fixed.setUTCHours(0, 30, 0, 0)
        const localDay = new Date(fixed.getTime() - 86400000)
          .toISOString()
          .slice(0, 10)
        await tab.clock.setFixedTime(fixed)
        await visit(tab)
        let posts = 0
        tab.on('request', (request) => {
          if (request.url() === endpoint && request.method() === 'POST') posts++
        })
        for (const [locale, label, cancelLabel] of [
          ['ru', 'Добавить приход', 'Отменить'],
          ['en', 'Add order', 'Cancel'],
          ['uk', 'Додати надходження', 'Скасувати'],
        ]) {
          await tab.getByTestId('locale-select').selectOption(locale)
          await expect(add(tab)).toHaveAccessibleName(label)
          // Native Tab cycling may visit browser chrome; direct Enter to this tab.
          await tab.bringToFront()
          await add(tab).focus()
          await tab.keyboard.press('Enter')
          await expect(dialog(tab)).toBeVisible()
          await expect(dialog(tab)).toHaveAccessibleName(label)
          await expect(input(tab, 'title')).toBeFocused()
          await expect(input(tab, 'title')).toHaveAttribute('required', '')
          await expect(input(tab, 'title')).toHaveAttribute('maxlength', '255')
          await expect(input(tab, 'description')).toHaveAttribute(
            'maxlength',
            '2000',
          )
          assert.equal(
            await input(tab, 'description').getAttribute('required'),
            null,
          )
          await expect(input(tab, 'date')).toHaveAttribute('type', 'date')
          await expect(input(tab, 'date')).toHaveAttribute('min', '0001-01-01')
          await expect(input(tab, 'date')).toHaveAttribute('max', '9999-12-31')
          await expect(input(tab, 'date')).toHaveValue(localDay)
          await expect(tab.getByTestId('cancel-order-create')).toHaveText(
            cancelLabel,
          )
          if (locale === 'ru') {
            const screenshot = join(
              tmpdir(),
              'inventory-order-creation-desktop.png',
            )
            await tab.screenshot({ path: screenshot, fullPage: true })
            console.log(`Order creation visual artifact: ${screenshot}`)
          }
          // Native required validation must not send an empty-title request.
          await confirm(tab).click()
          await expect(input(tab, 'title')).toBeFocused()
          await expect(dialog(tab)).toBeVisible()
          await input(tab, 'title').fill('   ')
          await confirm(tab).click()
          await expect(dialog(tab)).toBeVisible()
          assert.equal(
            posts,
            0,
            'Whitespace-only title is rejected before POST',
          )
          await input(tab, 'title').fill('Unsubmitted draft')
          for (let index = 0; index < 8; index++) {
            await tab.keyboard.press('Tab')
            assert.ok(
              await dialog(tab).evaluate(
                (node) =>
                  node.contains(document.activeElement) ||
                  (document.activeElement === document.body &&
                    !document.hasFocus()),
              ),
              'Keyboard focus stays inside the native modal',
            )
          }
          await tab.keyboard.press('Escape')
          await expect(dialog(tab)).not.toBeVisible()
          await expect(dialog(tab).locator('form')).toHaveCount(0)
          await expect(add(tab)).toBeFocused()
          await open(tab)
          await expect(input(tab, 'title')).toHaveValue('')
          await expect(input(tab, 'description')).toHaveValue('')
          await cancel(tab)
        }
        await tab.setViewportSize({ width: 390, height: 844 })
        await open(tab)
        await input(tab, 'title').fill('Ж'.repeat(255))
        await input(tab, 'description').fill('Д'.repeat(2000))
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
        const screenshot = join(tmpdir(), 'inventory-order-creation-narrow.png')
        await tab.screenshot({ path: screenshot, fullPage: true })
        console.log(`Order creation visual artifact: ${screenshot}`)
        await cancel(tab)
        assert.equal(posts, 0)
        assert.deepEqual(await snapshot(context), before)
      },
    )
    await scenario(
      'create leap-day order once, exact zero totals, selected URL/history/reload and cross-tab refresh',
      async (context, tab) => {
        const before = await snapshot(context)
        const other = await context.newPage()
        const navigating = await context.newPage()
        await visit(other)
        await visit(navigating)
        await push(navigating, '/products')
        await visit(tab, '/orders?keep=yes#details')
        await open(tab)
        await fill(tab, '  Ручной високосный приход  ')
        await input(tab, 'description').fill('Browser description\nSecond line')
        const started = gate(),
          release = gate(),
          handled = gate()
        let posts = 0
        await tab.route('**/api/orders', async (route) => {
          if (route.request().method() !== 'POST') return route.continue()
          posts++
          started.resolve()
          await release.promise
          try {
            await route.continue()
          } finally {
            handled.resolve()
          }
        })
        try {
          const response = tab.waitForResponse(
            (item) =>
              item.url() === endpoint && item.request().method() === 'POST',
          )
          await dialog(tab)
            .locator('form')
            .evaluate((form) => {
              form.requestSubmit()
              form.requestSubmit()
            })
          await started.promise
          await expect(confirm(tab)).toBeDisabled()
          await expect(input(tab, 'title')).toBeDisabled()
          await expect(input(tab, 'description')).toBeDisabled()
          await expect(input(tab, 'date')).toBeDisabled()
          await expect(tab.getByTestId('cancel-order-create')).toBeDisabled()
          await tab.keyboard.press('Escape')
          await expect(dialog(tab)).toBeVisible()
          await tab
            .getByTestId('cancel-order-create')
            .evaluate((button) => button.click())
          await expect(dialog(tab)).toBeVisible()
          await confirm(tab).evaluate((button) => button.click())
          assert.equal(posts, 1)
          release.resolve()
          const result = await response
          assert.equal(result.status(), 201)
          assert.equal(result.request().headers()['x-inventory-request'], '1')
          const { order } = await result.json()
          await expect(dialog(tab)).not.toBeVisible()
          const selected = `${origin}/orders?keep=yes&order=${order.id}#details`
          await expect(tab).toHaveURL(selected)
          await expect(row(tab, order.id)).toHaveCount(1)
          await expect(panel(tab).locator('h2')).toHaveText(
            'Ручной високосный приход',
          )
          await expect(panel(tab).locator('.detail-summary')).toContainText(
            '0.00 USD · 0.00 UAH',
          )
          await expect(panel(tab).getByRole('status')).toBeVisible()
          await expect(tab.locator('[data-detail-product-id]')).toHaveCount(0)
          await verifyCreated(
            context,
            before,
            order,
            'Ручной високосный приход',
            '2024-02-29',
            'Browser description\nSecond line',
          )
          assert.equal(posts, 1)
          await tab.goBack()
          await expect(tab).toHaveURL(`${origin}/orders?keep=yes#details`)
          await expect(panel(tab)).toHaveCount(0)
          await tab.goForward()
          await expect(tab).toHaveURL(selected)
          await expect(panel(tab).locator('h2')).toHaveText(order.title)
          const html = await (await tab.reload()).text()
          assert.ok(html.includes('data-testid="order-details"'))
          assert.ok(html.includes(order.title))
          await mounted(tab)
          await expect(panel(tab).locator('h2')).toHaveText(order.title)
          await wake(other)
          await expect(row(other, order.id)).toHaveCount(1)
          await expect(panel(other)).toHaveCount(0)
          await push(navigating, '/orders')
          await expect(row(navigating, order.id)).toHaveCount(1)
          await expect(panel(navigating)).toHaveCount(0)
          // A shared new-order link uses the existing bounded login return contract.
          const clean = await browser.newContext()
          try {
            const shared = await clean.newPage()
            await shared.goto(`${origin}/orders?order=${order.id}`)
            await expect(shared).toHaveURL(`${origin}/login?order=${order.id}`)
            await mounted(shared)
            await shared.locator('#username').fill('demo')
            await shared.locator('#password').fill('demo-inventory-2026')
            await shared.locator('button[type="submit"]').click()
            await expect(shared).toHaveURL(`${origin}/orders?order=${order.id}`)
            await expect(panel(shared).locator('h2')).toHaveText(order.title)
          } finally {
            await clean.close()
          }
        } finally {
          release.resolve()
          await handled.promise
          await tab.unroute('**/api/orders')
        }
      },
      true,
    )
    await scenario(
      'confirmed order survives failed reconciliation and GET-only retry without another POST',
      async (context, tab) => {
        const before = await snapshot(context)
        await visit(tab)
        await open(tab)
        await fill(tab, 'Confirmed despite refresh failure')
        let posts = 0,
          reads = 0
        await tab.route('**/api/orders', async (route) => {
          if (route.request().method() === 'POST') {
            posts++
            return route.continue()
          }
          reads++
          if (reads === 1)
            return route.fulfill({
              status: 503,
              contentType: 'application/json',
              body: '{}',
            })
          return route.continue()
        })
        const response = tab.waitForResponse(
          (item) =>
            item.url() === endpoint && item.request().method() === 'POST',
        )
        await confirm(tab).click()
        const result = await response
        assert.equal(result.status(), 201)
        const { order } = await result.json()
        const warning = tab
          .locator('.alert-warning')
          .filter({ hasText: 'Приход создан, но обновить список не удалось' })
        await expect(warning).toBeVisible()
        await expect(dialog(tab)).not.toBeVisible()
        await expect(row(tab, order.id)).toHaveCount(1)
        await expect(panel(tab).locator('h2')).toHaveText(order.title)
        await expect(row(tab, order.id)).toContainText('0.00 USD')
        await expect(row(tab, order.id)).toContainText('0.00 UAH')
        await expect(tab).toHaveURL(`${origin}/orders?order=${order.id}`)
        await warning
          .getByRole('button', { name: 'Повторить загрузку', exact: true })
          .click()
        await expect(warning).toHaveCount(0)
        await expect(row(tab, order.id)).toHaveCount(1)
        await expect(panel(tab).locator('h2')).toHaveText(order.title)
        await expect(panel(tab).locator('.detail-summary')).toContainText(
          '0.00 USD · 0.00 UAH',
        )
        await expect(panel(tab).getByRole('status')).toBeVisible()
        await expect(tab).toHaveURL(`${origin}/orders?order=${order.id}`)
        assert.equal(posts, 1)
        assert.equal(reads, 2)
        await verifyCreated(
          context,
          before,
          order,
          'Confirmed despite refresh failure',
          '2024-02-29',
          '',
        )
      },
    )
    await scenario(
      'order create calendar boundaries preserve years 0001 0099 and 9999 at UTC midnight',
      async (context, tab) => {
        await visit(tab)
        for (const date of ['0001-01-01', '0099-12-31', '9999-12-31']) {
          const before = await snapshot(context)
          await open(tab)
          await fill(tab, `Calendar ${date}`, date)
          const response = tab.waitForResponse(
            (item) =>
              item.url() === endpoint && item.request().method() === 'POST',
          )
          await confirm(tab).click()
          const result = await response
          assert.equal(result.status(), 201)
          const { order } = await result.json()
          await expect(dialog(tab)).not.toBeVisible()
          await expect(panel(tab).locator('h2')).toHaveText(order.title)
          await verifyCreated(
            context,
            before,
            order,
            `Calendar ${date}`,
            date,
            '',
          )
          await tab.reload()
          await mounted(tab)
          await expect(panel(tab).locator('h2')).toHaveText(order.title)
        }
      },
    )
    for (const fault of [
      '503',
      'lost committed response',
      'malformed committed response',
    ]) {
      await scenario(
        `order uncertain ${fault}: read-only checking, no automatic retry or duplicate submit`,
        async (context, tab) => {
          const before = await snapshot(context)
          await visit(tab, '/orders?keep=yes#details')
          await open(tab)
          await fill(tab, `Uncertain ${fault}`)
          let posts = 0,
            reads = 0
          let created
          await tab.route('**/api/orders', async (route) => {
            if (route.request().method() === 'GET') {
              reads++
              if (fault === '503' && reads === 1)
                return route.fulfill({
                  status: 503,
                  contentType: 'application/json',
                  body: '{}',
                })
              return route.continue()
            }
            posts++
            if (fault === '503')
              return route.fulfill({
                status: 503,
                contentType: 'application/json',
                body: '{}',
              })
            const response = await route.fetch()
            assert.equal(response.status(), 201)
            created = (await response.json()).order
            if (fault === 'lost committed response')
              return route.abort('failed')
            return route.fulfill({
              status: 201,
              contentType: 'application/json',
              body: '{"order":{"id":0}}',
            })
          })
          await confirm(tab).click()
          await expect(dialog(tab).getByRole('alert')).toContainText(
            'Результат создания неизвестен',
          )
          await expect(refresh(tab)).toBeVisible()
          await expect(confirm(tab)).toBeDisabled()
          assert.equal(posts, 1)
          assert.equal(
            reads,
            0,
            'Unknown POST outcome must not trigger automatic reads/retries',
          )
          for (let index = 0; index < 2; index++) {
            await refresh(tab).click()
            await expect(refresh(tab)).toBeEnabled()
            await expect(dialog(tab).getByRole('alert')).toContainText(
              fault === '503' && index === 0
                ? 'Не удалось загрузить список'
                : 'Текущий список загружен',
            )
            await expect(confirm(tab)).toBeDisabled()
            await confirm(tab).evaluate((button) => button.click())
            await dialog(tab)
              .locator('form')
              .evaluate((form) => form.requestSubmit())
            await expect(tab).toHaveURL(`${origin}/orders?keep=yes#details`)
            await expect(panel(tab)).toHaveCount(0)
          }
          assert.equal(reads, 2)
          assert.equal(posts, 1)
          if (created) {
            await verifyCreated(
              context,
              before,
              created,
              `Uncertain ${fault}`,
              '2024-02-29',
              '',
            )
            await expect(row(tab, created.id)).toHaveCount(1)
          } else assert.deepEqual(await snapshot(context), before)
          await cancel(tab)
          await tab.unroute('**/api/orders')
          await open(tab)
          await expect(confirm(tab)).toBeEnabled()
          await expect(input(tab, 'title')).toHaveValue('')
          await cancel(tab)
          assert.equal(posts, 1)
        },
      )
    }
    await scenario(
      'late read-only creation check cannot restore dialog or selection after query navigation',
      async (context, tab) => {
        const before = await snapshot(context)
        await visit(tab, '/orders?order=1')
        await open(tab)
        await fill(tab)
        const started = gate(),
          release = gate(),
          handled = gate()
        let posts = 0,
          reads = 0
        await tab.route('**/api/orders', async (route) => {
          if (route.request().method() === 'POST') {
            posts++
            return route.fulfill({
              status: 503,
              contentType: 'application/json',
              body: '{}',
            })
          }
          reads++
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
          await confirm(tab).click()
          await expect(refresh(tab)).toBeVisible()
          await refresh(tab).click()
          await started.promise
          await expect(refresh(tab)).toBeDisabled()
          await expect(confirm(tab)).toBeDisabled()
          await push(tab, '/orders?order=2&keep=yes#after')
          release.resolve()
          await handled.promise
          await expect(dialog(tab)).not.toBeVisible()
          await expect(tab).toHaveURL(`${origin}/orders?order=2&keep=yes#after`)
          await expect(panel(tab).locator('h2')).toHaveText(
            before.orders.find((order) => order.id === 2).title,
          )
          assert.equal(posts, 1)
          assert.equal(reads, 1)
          assert.deepEqual(await snapshot(context), before)
        } finally {
          release.resolve()
          await tab.unroute('**/api/orders')
        }
      },
    )
    await scenario(
      'pending same-page navigation revokes a late creation before session validation completes',
      async (context, tab) => {
        const before = await snapshot(context)
        await visit(tab, '/orders?order=1')
        await open(tab)
        await fill(tab, 'Late during session validation')
        const postStarted = gate(),
          postRelease = gate(),
          postHandled = gate()
        const sessionStarted = gate(),
          sessionRelease = gate(),
          sessionHandled = gate()
        let posts = 0
        await tab.route('**/api/orders', async (route) => {
          if (route.request().method() !== 'POST') return route.continue()
          posts++
          const response = await route.fetch()
          assert.equal(response.status(), 201)
          postStarted.resolve()
          await postRelease.promise
          try {
            await route.fulfill({ response }).catch(() => {})
          } finally {
            postHandled.resolve()
          }
        })
        await tab.route('**/api/auth/session', async (route) => {
          const response = await route.fetch()
          assert.equal(response.status(), 200)
          sessionStarted.resolve()
          await sessionRelease.promise
          try {
            await route.fulfill({ response }).catch(() => {})
          } finally {
            sessionHandled.resolve()
          }
        })
        try {
          await confirm(tab).click()
          await postStarted.promise
          await tab.evaluate(() => {
            void document
              .querySelector('#__nuxt')
              .__vue_app__.config.globalProperties.$router.push(
                '/orders?order=2&keep=pending#after',
              )
          })
          await sessionStarted.promise
          await expect(dialog(tab)).not.toBeVisible()
          await expect(add(tab)).toBeDisabled()
          postRelease.resolve()
          await postHandled.promise
          await tab.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              ),
          )
          await expect(tab).toHaveURL(`${origin}/orders?order=1`)
          await expect(panel(tab).locator('h2')).toHaveText(
            before.orders.find((order) => order.id === 1).title,
          )
          sessionRelease.resolve()
          await sessionHandled.promise
          await expect(tab).toHaveURL(
            `${origin}/orders?order=2&keep=pending#after`,
          )
          await expect(panel(tab).locator('h2')).toHaveText(
            before.orders.find((order) => order.id === 2).title,
          )
          await expect(dialog(tab)).not.toBeVisible()
          await expect(add(tab)).toBeEnabled()
          assert.equal(posts, 1)
        } finally {
          postRelease.resolve()
          sessionRelease.resolve()
          await tab.unroute('**/api/orders')
          await tab.unroute('**/api/auth/session')
        }
      },
    )
    for (const operation of [
      'navigate',
      'selection',
      'same-page query',
      'logout',
    ]) {
      await scenario(
        `late committed order POST cannot reopen selection after ${operation}`,
        async (context, tab) => {
          const before = await snapshot(context)
          await visit(tab, '/orders?order=1')
          const second = operation === 'logout' ? await context.newPage() : null
          if (second) await visit(second)
          await open(tab)
          await fill(tab, `Late ${operation}`)
          const started = gate(),
            release = gate(),
            handled = gate()
          let posts = 0
          let created
          await tab.route('**/api/orders', async (route) => {
            if (route.request().method() !== 'POST') return route.continue()
            posts++
            const response = await route.fetch()
            assert.equal(response.status(), 201)
            created = (await response.json()).order
            started.resolve()
            await release.promise
            try {
              await route.fulfill({ response }).catch(() => {})
            } finally {
              handled.resolve()
            }
          })
          try {
            await confirm(tab).click()
            await started.promise
            const destination =
              operation === 'navigate'
                ? '/products'
                : operation === 'selection'
                  ? '/orders?order=2'
                  : '/orders?order=1&keep=changed#after'
            if (second) {
              // Do not revoke the shared harness session used by later scenarios.
              await context.clearCookies()
              await second
                .getByRole('button', { name: 'Выйти', exact: true })
                .click()
              await expect(tab).toHaveURL(`${origin}/login`)
            } else await push(tab, destination)
            await expect(dialog(tab)).not.toBeVisible()
            release.resolve()
            await handled.promise
            // Cross the next render/task boundary so a stale callback cannot pass transiently.
            await tab.evaluate(
              () =>
                new Promise((resolve) =>
                  requestAnimationFrame(() => requestAnimationFrame(resolve)),
                ),
            )
            await expect(tab).toHaveURL(
              `${origin}${second ? '/login' : destination}`,
            )
            await expect(dialog(tab)).not.toBeVisible()
            if (operation === 'selection' || operation === 'same-page query') {
              const selected = operation === 'selection' ? 2 : 1
              await expect(panel(tab).locator('h2')).toHaveText(
                before.orders.find((order) => order.id === selected).title,
              )
            } else await expect(panel(tab)).toHaveCount(0)
            assert.equal(posts, 1)
            assert.equal(
              (
                await database.query(
                  'SELECT count(*)::int AS n FROM orders WHERE id = $1',
                  [created.id],
                )
              ).rows[0].n,
              1,
            )
          } finally {
            release.resolve()
            await tab.unroute('**/api/orders')
          }
        },
        operation === 'logout',
      )
    }
  } finally {
    await resetDemo(database)
  }
}
