import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect } from '@playwright/test'
import { resetDemo } from '../server/database/demo.mjs'
import {
  expectResourceError,
  observeBrowserContext,
  withExpectedDiagnostic,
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
            () => reject(new Error('Product creation gate timed out')),
            30000,
          )
        }),
      ]).finally(() => clearTimeout(timer))
    },
  }
}

const fields = [
  'title',
  'type',
  'serialNumber',
  'isNew',
  'guaranteeStart',
  'guaranteeEnd',
  'USD',
  'UAH',
]
const draft = {
  title: 'Browser-created product',
  type: 'Monitors',
  serialNumber: '000-AB-001',
  isNew: '1',
  guaranteeStart: '2024-02-29',
  guaranteeEnd: '2025-02-28',
  USD: '1.2',
  UAH: '2.03',
}
const money = (value) => {
  const [whole, fraction = ''] = value.split('.')
  return `${BigInt(whole)}.${fraction.padEnd(2, '0')}`
}
const minor = (value) => BigInt(value.replace('.', ''))
const decimal = (value) =>
  `${value / 100n}.${String(value % 100n).padStart(2, '0')}`

export async function checkProductCreation({
  browser,
  origin,
  cookie,
  database,
  check,
  clientErrors,
}) {
  // The caller owns a random disposable schema, never normal/public demo data.
  assert.match(
    (await database.query('SELECT current_schema() AS name')).rows[0].name,
    /^session_[a-f0-9]{32}$/,
  )
  for (const value of [origin, database.options.connectionString])
    assert.ok(
      ['localhost', '127.0.0.1', '[::1]'].includes(new URL(value).hostname),
      'Product creation checks require loopback app and database hosts',
    )
  const headers = { Origin: origin, 'X-Inventory-Request': '1' }
  const endpoint = (id = 1) => `${origin}/api/orders/${id}/products`
  const dialog = (tab) => tab.getByTestId('product-create-dialog')
  const add = (tab) => tab.getByTestId('add-product')
  const confirm = (tab) => tab.getByTestId('confirm-product-create')
  const refresh = (tab) => tab.getByTestId('check-product-create')
  const input = (tab, name) => dialog(tab).locator(`[name="${name}"]`)
  const panel = (tab) => tab.getByTestId('order-details')
  const row = (tab, id) => tab.locator(`[data-order-id="${id}"]`)
  const detailProduct = (tab, id) =>
    tab.locator(`[data-detail-product-id="${id}"]`)
  const productRow = (tab, id) => tab.locator(`[data-product-id="${id}"]`)
  const mounted = (tab) =>
    tab.waitForFunction(() =>
      Boolean(document.querySelector('#__nuxt')?.__vue_app__),
    )
  const settled = (tab) =>
    tab.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    )
  async function visit(tab, path = '/orders?order=1') {
    await tab.goto(`${origin}${path}`)
    await mounted(tab)
    await tab.waitForLoadState('networkidle')
    await expect(tab.getByTestId('protected-orders')).toBeVisible()
    if (new URL(`${origin}${path}`).searchParams.has('order'))
      await expect(add(tab)).toBeEnabled()
  }
  async function open(tab) {
    await add(tab).click()
    await expect(dialog(tab)).toBeVisible()
    await expect(confirm(tab)).toBeEnabled()
  }
  async function cancel(tab) {
    await tab.getByTestId('cancel-product-create').click()
    await expect(dialog(tab)).not.toBeVisible()
    await expect(dialog(tab).locator('form')).toHaveCount(0)
  }
  async function set(tab, name, value) {
    if (name === 'type' && value === '') {
      // The required placeholder is disabled for users; selectOption waits for an
      // enabled option. Clear it explicitly to exercise native required handling.
      await input(tab, name).evaluate((node) => {
        node.value = ''
        node.dispatchEvent(new Event('change', { bubbles: true }))
      })
      return
    }
    if (name === 'type' || name === 'isNew')
      await input(tab, name).selectOption(value)
    else await input(tab, name).fill(value)
  }
  async function fill(tab, values = {}) {
    const data = { ...draft, ...values }
    for (const name of fields) await set(tab, name, data[name])
    return data
  }
  async function api(context, path) {
    // Verification keeps the original harness credential even after a browser-only
    // logout, without reinstalling cookies or resurrecting the signed-out UI.
    const response = await context.request.get(`${origin}/api/${path}`, {
      headers: { Cookie: cookie },
    })
    assert.equal(response.status(), 200)
    return response.json()
  }
  async function snapshot(context) {
    return {
      ...(await api(context, 'orders')),
      ...(await api(context, 'products')),
    }
  }
  async function push(tab, path) {
    await tab.evaluate((destination) => {
      void document
        .querySelector('#__nuxt')
        .__vue_app__.config.globalProperties.$router.push(destination)
    }, path)
    await expect(tab).toHaveURL(`${origin}${path}`)
  }
  async function navigate(tab, path) {
    await tab.locator(`a[href="${path}"]`).first().click()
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
  async function submit(tab, id = 1) {
    const response = tab.waitForResponse(
      (item) =>
        item.url() === endpoint(id) && item.request().method() === 'POST',
    )
    await confirm(tab).click()
    const result = await response
    assert.equal(result.status(), 201)
    assert.equal(result.request().headers()['x-inventory-request'], '1')
    await expect(dialog(tab)).not.toBeVisible()
    return result.json()
  }
  async function verifyCreated(context, before, result, data, parentId = 1) {
    const { product, order } = result
    assert.ok(Number.isInteger(product.id) && product.id > 0)
    assert.equal(product.title, data.title.trim())
    assert.equal(product.type, data.type)
    assert.equal(typeof product.serialNumber, 'string')
    assert.equal(product.serialNumber, data.serialNumber.trim())
    assert.equal(product.isNew, Number(data.isNew))
    assert.equal(product.order, parentId)
    assert.equal(
      product.orderTitle,
      before.orders.find((item) => item.id === parentId).title,
    )
    assert.deepEqual(product.guarantee, {
      start: data.guaranteeStart,
      end: data.guaranteeEnd,
    })
    for (const symbol of ['USD', 'UAH'])
      assert.equal(
        product.price.find((item) => item.symbol === symbol).value,
        money(data[symbol]),
      )
    const after = await snapshot(context)
    assert.deepEqual(
      after.products.filter((item) => item.id !== product.id),
      before.products,
      'No existing products may change',
    )
    assert.deepEqual(
      after.products.find((item) => item.id === product.id),
      product,
    )
    const expectedOrders = before.orders.map((item) => {
      if (item.id !== parentId) return item
      return {
        ...item,
        productCount: item.productCount + 1,
        totals: Object.fromEntries(
          ['USD', 'UAH'].map((symbol) => [
            symbol,
            decimal(minor(item.totals[symbol]) + minor(money(data[symbol]))),
          ]),
        ),
      }
    })
    assert.deepEqual(after.orders, expectedOrders)
    const detail = (await api(context, `orders/${parentId}`)).order
    assert.deepEqual(
      order,
      detail,
      'POST acknowledges the complete parent detail',
    )
    assert.deepEqual(
      order.products,
      after.products.filter((item) => item.order === parentId),
      'The acknowledged detail must retain all old and new products',
    )
    assert.deepEqual(
      after.countsByType,
      after.types.map((type) => ({
        type,
        count: after.products.filter((item) => item.type === type).length,
      })),
    )
    assert.equal(
      (await database.query('SELECT count(*)::int AS n FROM products')).rows[0]
        .n,
      before.products.length + 1,
    )
    const persisted = await database.query(
      `SELECT serial_number, is_new, guarantee_start::text AS start,
       guarantee_end::text AS end, usd_minor::text AS usd,
       uah_minor::text AS uah, order_id FROM products WHERE id = $1`,
      [product.id],
    )
    assert.deepEqual(persisted.rows, [
      {
        serial_number: data.serialNumber.trim(),
        is_new: data.isNew === '1',
        start: data.guaranteeStart,
        end: data.guaranteeEnd,
        usd: minor(money(data.USD)).toString(),
        uah: minor(money(data.UAH)).toString(),
        order_id: parentId,
      },
    ])
    return after
  }
  async function verifyVisible(tab, result) {
    const { product, order } = result
    await expect(detailProduct(tab, product.id)).toContainText(product.title)
    await expect(detailProduct(tab, product.id)).toContainText(
      `SN-${product.serialNumber}`,
    )
    await expect(
      detailProduct(tab, product.id).getByTestId('product-condition'),
    ).toHaveText(product.isNew === 1 ? 'Новый' : 'Б/У')
    await expect(panel(tab).locator('[data-detail-product-id]')).toHaveCount(
      order.productCount,
    )
    await expect(row(tab, order.id).locator('.count-value')).toHaveText(
      String(order.productCount),
    )
    for (const symbol of ['USD', 'UAH']) {
      await expect(row(tab, order.id)).toContainText(
        `${order.totals[symbol]} ${symbol}`,
      )
      await expect(panel(tab).locator('.detail-summary')).toContainText(
        `${order.totals[symbol]} ${symbol}`,
      )
    }
  }

  try {
    await scenario(
      'product create keyboard Cancel, RU EN UK and narrow form without POST',
      async (context, tab) => {
        const before = await snapshot(context)
        await visit(tab, '/orders')
        await expect(add(tab)).toHaveCount(0)
        await push(tab, '/orders?order=1')
        let posts = 0
        tab.on('request', (request) => {
          if (request.method() === 'POST' && request.url() === endpoint())
            posts++
        })
        for (const [locale, label, cancelLabel] of [
          ['ru', 'Добавить продукт', 'Отменить'],
          ['en', 'Add product', 'Cancel'],
          ['uk', 'Додати продукт', 'Скасувати'],
        ]) {
          await tab.getByTestId('locale-select').selectOption(locale)
          await expect(add(tab)).toHaveAccessibleName(label)
          await tab.bringToFront()
          await add(tab).focus()
          await tab.keyboard.press('Enter')
          await expect(dialog(tab)).toBeVisible()
          await expect(dialog(tab)).toHaveAccessibleName(label)
          await expect(input(tab, 'title')).toBeFocused()
          await expect(dialog(tab)).toContainText('Order 1')
          await expect(dialog(tab).locator('input[type="file"]')).toHaveCount(0)
          await expect(dialog(tab).locator('select')).toHaveCount(2)
          await expect(input(tab, 'title')).toHaveAttribute('maxlength', '255')
          for (const name of fields)
            await expect(input(tab, name)).toHaveAttribute('required', '')
          for (const name of [
            'title',
            'type',
            'serialNumber',
            'guaranteeStart',
            'guaranteeEnd',
            'USD',
            'UAH',
          ])
            await expect(input(tab, name)).toHaveValue('')
          await expect(input(tab, 'isNew')).toHaveValue('1')
          assert.deepEqual(
            await input(tab, 'type')
              .locator('option')
              .evaluateAll((options) =>
                options.map((option) => option.value).sort(),
              ),
            ['', 'Keyboards', 'Laptops', 'Monitors'],
          )
          await expect(tab.getByTestId('cancel-product-create')).toHaveText(
            cancelLabel,
          )
          if (locale === 'ru') {
            const path = join(
              tmpdir(),
              'inventory-product-creation-desktop.png',
            )
            await tab.screenshot({ path })
            const bottom = join(
              tmpdir(),
              'inventory-product-creation-desktop-bottom.png',
            )
            await dialog(tab).evaluate((node) => {
              node.scrollTop = node.scrollHeight
            })
            await tab.screenshot({ path: bottom })
            await dialog(tab).evaluate((node) => {
              node.scrollTop = 0
            })
            console.log(`Product creation visual artifacts: ${path}; ${bottom}`)
          }
          for (let index = 0; index < 14; index++) {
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
          await expect(dialog(tab).locator('form')).toHaveCount(0)
          await expect(add(tab)).toBeFocused()
          await open(tab)
          await cancel(tab)
        }
        await tab.setViewportSize({ width: 390, height: 844 })
        await push(tab, '/orders?order=4')
        await open(tab)
        await fill(tab, { title: 'Довга назва продукту '.repeat(12) })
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
        assert.ok(
          await tab.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        )
        const path = join(tmpdir(), 'inventory-product-creation-narrow-uk.png')
        await dialog(tab).evaluate((node) => {
          node.scrollTop = 0
        })
        await tab.screenshot({ path })
        const bottom = join(
          tmpdir(),
          'inventory-product-creation-narrow-uk-bottom.png',
        )
        await dialog(tab).evaluate((node) => {
          node.scrollTop = node.scrollHeight
        })
        await tab.screenshot({ path: bottom })
        console.log(`Product creation visual artifacts: ${path}; ${bottom}`)
        await cancel(tab)
        assert.equal(posts, 0)
        assert.deepEqual(await snapshot(context), before)
      },
    )
    await scenario(
      'product create required fields, serial limits, warranty and exact-price validation block POST',
      async (context, tab) => {
        const before = await snapshot(context)
        await visit(tab)
        await open(tab)
        let posts = 0
        tab.on('request', (request) => {
          if (request.method() === 'POST' && request.url() === endpoint())
            posts++
        })
        for (const name of fields.filter((name) => name !== 'isNew')) {
          await fill(tab)
          await set(tab, name, '')
          await confirm(tab).click()
          await settled(tab)
          await expect(dialog(tab)).toBeVisible()
          assert.equal(posts, 0, `${name} is required before any POST`)
        }
        for (const [name, value] of [
          ['title', '   '],
          ['serialNumber', '   '],
          ['guaranteeStart', '2026-03-01'],
          ['guaranteeStart', '10000-01-01'],
          ['USD', '-0.01'],
          ['UAH', '-1'],
          ['USD', '1.234'],
          ['UAH', '92233720368547758.08'],
          ['USD', '1e2'],
        ]) {
          await fill(tab)
          await set(tab, name, value)
          await confirm(tab).click()
          await settled(tab)
          await expect(dialog(tab)).toBeVisible()
          assert.equal(posts, 0, `${name}=${value} must be rejected locally`)
        }
        await fill(tab)
        await input(tab, 'serialNumber').evaluate((node) => {
          node.value = 'x'.repeat(256)
          node.dispatchEvent(new Event('input', { bubbles: true }))
        })
        await confirm(tab).click()
        await expect(input(tab, 'serialNumber')).toHaveAttribute(
          'aria-invalid',
          'true',
        )
        assert.equal(posts, 0, 'Oversized serial identifiers must not POST')
        // Native date controls sanitize impossible calendar days to empty.
        for (const name of ['guaranteeStart', 'guaranteeEnd']) {
          await fill(tab)
          await withExpectedDiagnostic(
            tab,
            {
              type: 'warning',
              source: '',
              text: /^The specified value "2025-02-29" does not conform to the required format, "yyyy-MM-dd"\.$/,
            },
            () =>
              input(tab, name).evaluate((node) => {
                node.value = '2025-02-29'
                node.dispatchEvent(new Event('input', { bubbles: true }))
              }),
          )
          await confirm(tab).click()
          await settled(tab)
          await expect(dialog(tab)).toBeVisible()
          assert.equal(posts, 0)
        }
        await cancel(tab)
        assert.deepEqual(await snapshot(context), before)
      },
    )
    await scenario(
      'product create duplicate pending guard and exact parent totals, Products/Overview navigation and wake',
      async (context, tab) => {
        const products = await context.newPage()
        const overview = await context.newPage()
        await visit(products)
        await navigate(products, '/products')
        await visit(overview)
        await navigate(overview, '/overview')
        const before = await snapshot(context)
        await visit(tab, '/orders?keep=yes&order=1#details')
        await open(tab)
        const data = await fill(tab, {
          title: '  Fractional independent New  ',
        })
        const started = gate(),
          release = gate(),
          handled = gate()
        let posts = 0
        await tab.route('**/api/orders/1/products', async (route) => {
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
              item.url() === endpoint() && item.request().method() === 'POST',
          )
          await dialog(tab)
            .locator('form')
            .evaluate((form) => {
              form.requestSubmit()
              form.requestSubmit()
            })
          await started.promise
          await expect(confirm(tab)).toBeDisabled()
          for (const name of fields)
            await expect(input(tab, name)).toBeDisabled()
          await expect(tab.getByTestId('cancel-product-create')).toBeDisabled()
          await tab.keyboard.press('Escape')
          await tab
            .getByTestId('cancel-product-create')
            .evaluate((node) => node.click())
          await confirm(tab).evaluate((node) => node.click())
          await expect(dialog(tab)).toBeVisible()
          assert.equal(posts, 1)
          release.resolve()
          const resultResponse = await response
          assert.equal(resultResponse.status(), 201)
          const result = await resultResponse.json()
          await expect(dialog(tab)).not.toBeVisible()
          await expect(tab).toHaveURL(
            `${origin}/orders?keep=yes&order=1#details`,
          )
          await verifyVisible(tab, result)
          const after = await verifyCreated(context, before, result, data)
          assert.equal(posts, 1)
          await wake(products)
          await expect(productRow(products, result.product.id)).toBeVisible()
          await expect(
            productRow(products, result.product.id).getByTestId(
              'product-condition',
            ),
          ).toHaveText('Новый')
          for (const price of result.product.price)
            await expect(productRow(products, result.product.id)).toContainText(
              `${price.value} ${price.symbol}`,
            )
          await products
            .getByTestId('product-type-select')
            .selectOption('Laptops')
          await expect(productRow(products, result.product.id)).toHaveCount(0)
          await products
            .getByTestId('product-type-select')
            .selectOption('Monitors')
          await expect(productRow(products, result.product.id)).toHaveCount(1)
          await wake(overview)
          await expect(overview.getByTestId('overview-total')).toHaveText(
            String(after.products.length),
          )
          await expect(
            overview
              .locator('[data-product-type="Monitors"]')
              .getByTestId('type-count'),
          ).toHaveText(
            String(
              after.countsByType.find((item) => item.type === 'Monitors').count,
            ),
          )
          await tab.unroute('**/api/orders/1/products')
          await open(tab)
          const usedData = await fill(tab, {
            title: 'Zero-price Used',
            isNew: '0',
            type: 'Keyboards',
            USD: '0',
            UAH: '0.0',
          })
          const used = await submit(tab)
          const final = await verifyCreated(context, after, used, usedData)
          await verifyVisible(tab, used)
          await navigate(tab, '/products')
          await tab.getByTestId('product-type-select').selectOption('all')
          await expect(
            productRow(tab, used.product.id).getByTestId('product-condition'),
          ).toHaveText('Б/У')
          await navigate(tab, '/overview')
          await expect(tab.getByTestId('overview-total')).toHaveText(
            String(final.products.length),
          )
          await expect(
            tab
              .locator('[data-product-type="Keyboards"]')
              .getByTestId('type-count'),
          ).toHaveText(
            String(
              final.countsByType.find((item) => item.type === 'Keyboards')
                .count,
            ),
          )
        } finally {
          release.resolve()
          await handled.promise
          await tab.unroute('**/api/orders/1/products')
        }
      },
    )
    await scenario(
      'new empty order workflow creates first product without changing its selected URL',
      async (context, tab) => {
        await visit(tab, '/orders')
        await tab.getByTestId('add-order').click()
        await tab
          .getByTestId('order-create-dialog')
          .locator('[name="title"]')
          .fill('Task F empty parent')
        const response = tab.waitForResponse(
          (item) =>
            item.url() === `${origin}/api/orders` &&
            item.request().method() === 'POST',
        )
        await tab.getByTestId('confirm-order-create').click()
        const created = await response
        assert.equal(created.status(), 201)
        const { order } = await created.json()
        await expect(tab).toHaveURL(`${origin}/orders?order=${order.id}`)
        await expect(add(tab)).toBeEnabled()
        await expect(
          panel(tab).locator('[data-detail-product-id]'),
        ).toHaveCount(0)
        const before = await snapshot(context)
        await open(tab)
        await expect(dialog(tab)).toContainText('Task F empty parent')
        const data = await fill(tab, {
          title: 'First product of a new order',
          type: 'Laptops',
        })
        const result = await submit(tab, order.id)
        await verifyCreated(context, before, result, data, order.id)
        await verifyVisible(tab, result)
        await expect(tab).toHaveURL(`${origin}/orders?order=${order.id}`)
      },
    )
    await scenario(
      'string serial identifiers preserve letters, leading zeroes and long values through API, reload and narrow details',
      async (context, tab) => {
        await visit(tab, '/orders?order=6')
        const serials = [
          '000001',
          '  001-AB-CZ  ',
          '90071992547409931234567890',
          '0',
          'СЕР-0001',
          `${'0'.repeat(254)}Z`,
        ]
        const created = []
        for (const serialNumber of serials) {
          const before = await snapshot(context)
          await open(tab)
          await expect(input(tab, 'serialNumber')).toHaveAttribute(
            'type',
            'text',
          )
          await expect(input(tab, 'serialNumber')).toHaveAttribute(
            'maxlength',
            '255',
          )
          assert.equal(
            await input(tab, 'serialNumber').getAttribute('inputmode'),
            null,
          )
          assert.equal(
            await input(tab, 'serialNumber').getAttribute('pattern'),
            null,
          )
          const data = await fill(tab, { serialNumber })
          const result = await submit(tab, 6)
          await verifyCreated(context, before, result, data, 6)
          await verifyVisible(tab, result)
          created.push(result.product)
        }
        const html = await (await tab.reload()).text()
        await mounted(tab)
        for (const product of created) {
          assert.ok(
            html.includes(product.serialNumber),
            'SSR must preserve the serial identifier',
          )
          await expect(
            detailProduct(tab, product.id).locator('.serial-number'),
          ).toHaveText(`SN-${product.serialNumber}`)
        }
        await tab.setViewportSize({ width: 390, height: 844 })
        assert.ok(
          await tab.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          'Long serials must not overflow the narrow page',
        )
        await tab.screenshot({
          path: join(tmpdir(), 'inventory-string-serial-narrow.png'),
          fullPage: true,
        })
      },
    )
    await scenario(
      'empty product inventory retains static types and supports max money, long text serials and low calendar years',
      async (context, tab) => {
        await database.query('DELETE FROM products')
        await visit(tab, '/orders?order=6')
        for (const [type, start, end, usd, uah] of [
          ['Monitors', '0001-01-01', '0099-12-31', '92233720368547758.07', '0'],
          ['Laptops', '0099-12-31', '9999-12-31', '0', '92233720368547758.07'],
          ['Keyboards', '2000-02-29', '2000-02-29', '0', '0'],
        ]) {
          const before = await snapshot(context)
          await open(tab)
          const data = await fill(tab, {
            title: `Calendar and maximum ${type}`,
            type,
            serialNumber: `${type}-000-${'9'.repeat(100)}`,
            guaranteeStart: start,
            guaranteeEnd: end,
            USD: usd,
            UAH: uah,
          })
          const result = await submit(tab, 6)
          await verifyCreated(context, before, result, data, 6)
          await verifyVisible(tab, result)
        }
        await tab.reload()
        await mounted(tab)
        await expect(
          panel(tab).locator('[data-detail-product-id]'),
        ).toHaveCount(3)
        await navigate(tab, '/products')
        const formatter = new Intl.DateTimeFormat('ru-RU', {
          timeZone: 'UTC',
          year: 'numeric',
          month: 'short',
          day: '2-digit',
        })
        for (const product of (await snapshot(context)).products) {
          const times = productRow(tab, product.id).locator('time')
          for (const [index, date] of [
            product.guarantee.start,
            product.guarantee.end,
          ].entries()) {
            await expect(times.nth(index)).toHaveAttribute('datetime', date)
            await expect(times.nth(index)).toHaveText(
              formatter.format(new Date(date)),
            )
          }
          for (const price of product.price)
            await expect(productRow(tab, product.id)).toContainText(
              `${price.value} ${price.symbol}`,
            )
        }
      },
    )
    for (const failedResource of ['list', 'detail']) {
      await scenario(
        `acknowledged product survives failed ${failedResource} GET with read-only Retry`,
        async (context, tab) => {
          const before = await snapshot(context)
          await visit(tab)
          await open(tab)
          const data = await fill(tab, {
            title: 'Acknowledged despite GET failure',
          })
          let posts = 0,
            reads = 0
          let failReads = true
          const intercept = async (route) => {
            if (route.request().method() === 'POST') {
              posts++
              return route.continue()
            }
            reads++
            if (
              failReads &&
              new URL(route.request().url()).pathname ===
                (failedResource === 'list' ? '/api/orders' : '/api/orders/1')
            )
              return route.fulfill({
                status: 503,
                contentType: 'application/json',
                body: '{}',
              })
            return route.continue()
          }
          await tab.route('**/api/orders', intercept)
          await tab.route('**/api/orders/1', intercept)
          await tab.route('**/api/orders/1/products', intercept)
          const result = await submit(tab)
          await verifyVisible(tab, result)
          const warning = tab.getByTestId(
            failedResource === 'list'
              ? 'product-create-refresh-warning'
              : 'product-create-detail-warning',
          )
          await expect(warning).toBeVisible()
          assert.ok(reads > 0)
          await expect(tab).toHaveURL(`${origin}/orders?order=1`)
          failReads = false
          if (failedResource === 'detail') {
            await warning.getByRole('button').focus()
            await tab.keyboard.press('Enter')
            await expect(panel(tab).locator('h2')).toBeFocused()
          } else await warning.getByRole('button').click()
          await expect(warning).not.toBeVisible()
          // A successful list Retry also refreshes detail; do not click its
          // transient stale warning while that automatic GET is already healing it.
          await expect(
            tab.getByTestId('product-create-detail-warning'),
          ).not.toBeVisible()
          await verifyVisible(tab, result)
          assert.equal(posts, 1)
          await verifyCreated(context, before, result, data)
        },
      )
    }
    await scenario(
      'cross-tab stale parent 404 closes create dialog and recovers without creating products',
      async (context, tab) => {
        const before = await snapshot(context)
        await visit(tab, '/orders?keep=yes&order=1#details')
        await open(tab)
        await fill(tab)
        const second = await context.newPage()
        const response = await second.request.delete(`${origin}/api/orders/1`, {
          headers,
        })
        assert.equal(response.status(), 200)
        expectResourceError(tab, endpoint(), 404)
        await confirm(tab).click()
        await expect(dialog(tab)).not.toBeVisible()
        await expect(panel(tab)).toHaveCount(0)
        await expect(row(tab, 1)).toHaveCount(0)
        await expect(tab).toHaveURL(`${origin}/orders?keep=yes#details`)
        await expect(tab.locator('.orders-title')).toBeFocused()
        const after = await snapshot(context)
        assert.deepEqual(
          after.orders,
          before.orders.filter((item) => item.id !== 1),
        )
        assert.deepEqual(
          after.products,
          before.products.filter((item) => item.order !== 1),
        )
        await row(tab, 2).locator('.order-select').click()
        await expect(add(tab)).toBeEnabled()
        await open(tab)
        await cancel(tab)
      },
    )
    for (const fault of [
      '503',
      'lost committed response',
      'malformed committed response',
    ]) {
      await scenario(
        `product uncertain ${fault}: GET-only Check, failed check and no duplicate POST`,
        async (context, tab) => {
          const before = await snapshot(context)
          await visit(tab, '/orders?keep=yes&order=1#details')
          await open(tab)
          const data = await fill(tab, { title: `Uncertain ${fault}` })
          let posts = 0,
            reads = 0,
            created
          let failReads = true
          const intercept = async (route) => {
            if (route.request().method() === 'GET') {
              reads++
              if (failReads)
                return route.fulfill({
                  status: 503,
                  contentType: 'application/json',
                  body: '{}',
                })
              return route.continue()
            }
            assert.equal(route.request().method(), 'POST')
            posts++
            if (fault === '503')
              return route.fulfill({
                status: 503,
                contentType: 'application/json',
                body: '{}',
              })
            const response = await route.fetch()
            assert.equal(response.status(), 201)
            created = await response.json()
            if (fault === 'lost committed response')
              return route.abort('failed')
            return route.fulfill({
              status: 201,
              contentType: 'application/json',
              // An otherwise authoritative detail must not hide a malformed
              // top-level full product reference (only its ID survived).
              body: JSON.stringify({
                product: { id: created.product.id },
                order: created.order,
              }),
            })
          }
          await tab.route('**/api/orders', intercept)
          await tab.route('**/api/orders/1', intercept)
          await tab.route('**/api/orders/1/products', intercept)
          await confirm(tab).click()
          await expect(dialog(tab).getByRole('alert')).toBeVisible()
          await expect(refresh(tab)).toBeVisible()
          await expect(confirm(tab)).toBeDisabled()
          assert.equal(posts, 1)
          assert.equal(
            reads,
            0,
            'Uncertain POST never triggers automatic GET or retry',
          )
          for (let attempt = 0; attempt < 2; attempt++) {
            const previous = reads
            await refresh(tab).click()
            await expect.poll(() => reads).toBeGreaterThan(previous)
            await expect(refresh(tab)).toBeEnabled()
            await expect(dialog(tab)).toBeVisible()
            await expect(confirm(tab)).toBeDisabled()
            await confirm(tab).evaluate((node) => node.click())
            await dialog(tab)
              .locator('form')
              .evaluate((form) => form.requestSubmit())
            await settled(tab)
            assert.equal(posts, 1)
            await expect(tab).toHaveURL(
              `${origin}/orders?keep=yes&order=1#details`,
            )
            failReads = false
          }
          if (created) await verifyCreated(context, before, created, data)
          else assert.deepEqual(await snapshot(context), before)
          await cancel(tab)
          await tab.unroute('**/api/orders')
          await tab.unroute('**/api/orders/1')
          await tab.unroute('**/api/orders/1/products')
          await open(tab)
          await expect(input(tab, 'title')).toHaveValue('')
          await expect(confirm(tab)).toBeEnabled()
          await cancel(tab)
          assert.equal(posts, 1)
        },
      )
    }

    for (const late of ['POST', 'Check']) {
      for (const operation of [
        'selection',
        'same-page query',
        'navigate',
        'logout',
      ]) {
        await scenario(
          `late product ${late} cannot restore dialog/selection after ${operation}`,
          async (context, tab) => {
            const before = await snapshot(context)
            await visit(tab)
            const second =
              operation === 'logout' ? await context.newPage() : null
            if (second) await visit(second, '/orders')
            await open(tab)
            const data = await fill(tab, { title: `Late ${late} ${operation}` })
            const started = gate(),
              release = gate(),
              handled = gate()
            let posts = 0,
              held = false,
              created
            await tab.route('**/api/orders/1/products', async (route) => {
              posts++
              if (late === 'Check')
                return route.fulfill({
                  status: 503,
                  contentType: 'application/json',
                  body: '{}',
                })
              const response = await route.fetch()
              assert.equal(response.status(), 201)
              created = await response.json()
              started.resolve()
              await release.promise
              try {
                await route.fulfill({ response }).catch(() => {})
              } finally {
                handled.resolve()
              }
            })
            const holdRead = async (route) => {
              if (late !== 'Check' || held) return route.continue()
              held = true
              const response = await route.fetch()
              assert.equal(response.status(), 200)
              started.resolve()
              await release.promise
              try {
                await route.fulfill({ response }).catch(() => {})
              } finally {
                handled.resolve()
              }
            }
            await tab.route('**/api/orders', holdRead)
            await tab.route('**/api/orders/1', holdRead)
            try {
              await confirm(tab).click()
              if (late === 'Check') {
                await expect(refresh(tab)).toBeVisible()
                await refresh(tab).click()
              }
              await started.promise
              const destination =
                operation === 'navigate'
                  ? '/products'
                  : operation === 'selection'
                    ? '/orders?order=2'
                    : '/orders?order=1&keep=changed#after'
              if (second) {
                // Do not revoke the shared harness session for later checks.
                await context.clearCookies()
                await second
                  .getByRole('button', { name: 'Выйти', exact: true })
                  .click()
                await expect(tab).toHaveURL(`${origin}/login`)
              } else await push(tab, destination)
              await expect(dialog(tab)).not.toBeVisible()
              release.resolve()
              await handled.promise
              await settled(tab)
              await expect(tab).toHaveURL(
                `${origin}${second ? '/login' : destination}`,
              )
              await expect(dialog(tab)).not.toBeVisible()
              if (
                operation === 'selection' ||
                operation === 'same-page query'
              ) {
                const id = operation === 'selection' ? 2 : 1
                await expect(panel(tab).locator('h2')).toHaveText(
                  before.orders.find((item) => item.id === id).title,
                )
              } else await expect(panel(tab)).toHaveCount(0)
              assert.equal(posts, 1)
              if (late === 'Check')
                assert.deepEqual(await snapshot(context), before)
              else if (!second)
                await verifyCreated(context, before, created, data)
              else
                assert.equal(
                  (
                    await database.query(
                      'SELECT count(*)::int AS n FROM products WHERE id = $1',
                      [created.product.id],
                    )
                  ).rows[0].n,
                  1,
                )
            } finally {
              release.resolve()
              await tab.unroute('**/api/orders/1/products')
              await tab.unroute('**/api/orders')
              await tab.unroute('**/api/orders/1')
            }
          },
          operation === 'logout',
        )
      }
    }
    for (const late of ['POST', 'Check']) {
      await scenario(
        `pending session-validation navigation revokes product ${late} before URL change`,
        async (context, tab) => {
          const before = await snapshot(context)
          await visit(tab)
          await open(tab)
          await fill(tab, { title: `Late ${late} during session validation` })
          const started = gate(),
            release = gate(),
            handled = gate()
          const sessionStarted = gate(),
            sessionRelease = gate(),
            sessionHandled = gate()
          let posts = 0,
            held = false
          await tab.route('**/api/orders/1/products', async (route) => {
            posts++
            if (late === 'Check')
              return route.fulfill({
                status: 503,
                contentType: 'application/json',
                body: '{}',
              })
            const response = await route.fetch()
            assert.equal(response.status(), 201)
            started.resolve()
            await release.promise
            try {
              await route.fulfill({ response }).catch(() => {})
            } finally {
              handled.resolve()
            }
          })
          const holdRead = async (route) => {
            if (late !== 'Check' || held) return route.continue()
            held = true
            const response = await route.fetch()
            assert.equal(response.status(), 200)
            started.resolve()
            await release.promise
            try {
              await route.fulfill({ response }).catch(() => {})
            } finally {
              handled.resolve()
            }
          }
          await tab.route('**/api/orders', holdRead)
          await tab.route('**/api/orders/1', holdRead)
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
            if (late === 'Check') {
              await expect(refresh(tab)).toBeVisible()
              await refresh(tab).click()
            }
            await started.promise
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
            release.resolve()
            await handled.promise
            await settled(tab)
            await expect(tab).toHaveURL(`${origin}/orders?order=1`)
            await expect(panel(tab).locator('h2')).toHaveText(
              before.orders.find((item) => item.id === 1).title,
            )
            sessionRelease.resolve()
            await sessionHandled.promise
            await expect(tab).toHaveURL(
              `${origin}/orders?order=2&keep=pending#after`,
            )
            await expect(panel(tab).locator('h2')).toHaveText(
              before.orders.find((item) => item.id === 2).title,
            )
            await expect(add(tab)).toBeEnabled()
            await expect(dialog(tab)).not.toBeVisible()
            assert.equal(posts, 1)
          } finally {
            release.resolve()
            sessionRelease.resolve()
            await tab.unroute('**/api/orders/1/products')
            await tab.unroute('**/api/orders')
            await tab.unroute('**/api/orders/1')
            await tab.unroute('**/api/auth/session')
          }
        },
      )
    }
    console.log('PASS: isolated product creation Chromium scenarios')
  } finally {
    await resetDemo(database)
  }
}
