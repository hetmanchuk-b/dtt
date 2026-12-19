import assert from 'node:assert/strict'
import { expect } from '@playwright/test'

const labels = {
  ru: {
    login: 'Вход в приложение',
    orders: 'Приходы',
    products: 'Продукты',
    overview: 'Обзор',
    invalid: 'Неверное имя пользователя или пароль.',
    required: 'Заполните это поле.',
    empty: 'Продуктов пока нет.',
    error: 'Не удалось загрузить данные. Попробуйте ещё раз.',
    loading: 'Загрузка данных…',
  },
  en: {
    login: 'Sign in',
    orders: 'Orders',
    products: 'Products',
    overview: 'Overview',
    invalid: 'Incorrect username or password.',
    required: 'This field is required.',
    empty: 'There are no products yet.',
    error: 'Could not load data. Please try again.',
    loading: 'Loading data…',
  },
  uk: {
    login: 'Вхід у застосунок',
    orders: 'Надходження',
    products: 'Продукти',
    overview: 'Огляд',
    invalid: 'Неправильне ім’я користувача або пароль.',
    required: 'Заповніть це поле.',
    empty: 'Продуктів поки немає.',
    error: 'Не вдалося завантажити дані. Спробуйте ще раз.',
    loading: 'Завантаження даних…',
  },
}
const localeKey = 'inventory:locale'
const filterKey = 'inventory:product-type'
const mirror = 'inventory_locale'

export async function checkPreferences({
  browser,
  origin,
  cookie,
  check,
  clientErrors,
}) {
  function observe(tab) {
    tab.on('pageerror', () =>
      clientErrors.push(`preferences-pageerror:${new URL(tab.url()).pathname}`),
    )
    tab.on('console', (message) => {
      if (/hydration/i.test(message.text()))
        clientErrors.push(
          `preferences-hydration:${new URL(tab.url()).pathname}`,
        )
    })
  }
  async function hydrated(tab) {
    await tab.waitForFunction(() =>
      Boolean(document.querySelector('#__nuxt')?.__vue_app__),
    )
  }
  async function state(tab) {
    return tab.evaluate(
      () =>
        document.querySelector('#__nuxt').__vue_app__.config.globalProperties
          .$store.state.preferences,
    )
  }
  async function login(tab) {
    await tab.locator('#username').fill('demo')
    await tab.locator('#password').fill('demo-inventory-2026')
    await tab.locator('button[type="submit"]').click()
    await expect(tab).toHaveURL(`${origin}/orders`)
    await expect(tab.locator('[data-order-id]')).toHaveCount(6)
  }
  await check('concurrent SSR locale/session/inventory isolation', async () => {
    await Promise.all(
      Array.from({ length: 24 }, async (_, index) => {
        const locale = ['ru', 'en', 'uk', 'invalid'][index % 4]
        const expected = labels[locale] ?? labels.ru
        const authenticated = Math.floor(index / 4) % 2 === 1
        const path = authenticated ? '/orders' : '/login'
        const response = await fetch(`${origin}${path}`, {
          headers: {
            Cookie: `${authenticated ? `${cookie}; ` : ''}${mirror}=${locale}`,
          },
          signal: AbortSignal.timeout(10000),
        })
        const html = await response.text()
        assert.equal(response.status, 200)
        assert.ok(
          html.includes(`lang="${locale === 'invalid' ? 'ru' : locale}"`),
        )
        assert.ok(
          html.includes(authenticated ? expected.orders : expected.login),
        )
        assert.equal(
          html.includes('data-testid="protected-orders"'),
          authenticated,
        )
        assert.equal(
          html.includes('data-testid="clock-placeholder"'),
          authenticated,
        )
        assert.ok(!html.includes('data-testid="clock-time"'))
        assert.ok(!html.includes(cookie.split('=').slice(1).join('=')))
      }),
    )
  })
  await check.withSignedOutSession(
    'cookie/storage disagreement reconciles only after hydration',
    async () => {
      const context = await browser.newContext()
      try {
        await context.addCookies([{ name: mirror, value: 'en', url: origin }])
        await context.addInitScript(
          ({ localeKey, filterKey }) => {
            if (location.origin === 'null') return
            localStorage.setItem(localeKey, 'uk')
            localStorage.setItem(filterKey, 'Monitors')
          },
          { localeKey, filterKey },
        )
        const tab = await context.newPage()
        observe(tab)
        const response = await tab.goto(`${origin}/login`)
        assert.ok((await response.text()).includes('lang="en"'))
        await expect(tab.locator('html')).toHaveAttribute('lang', 'uk')
        await expect(tab.locator('h1')).toHaveText(labels.uk.login)
        assert.deepEqual(await state(tab), {
          locale: 'uk',
          productType: 'Monitors',
        })
        await expect
          .poll(
            async () =>
              (await context.cookies()).find((value) => value.name === mirror)
                ?.value,
          )
          .toBe('uk')
      } finally {
        await context.close()
      }
    },
  )
  await check.withSignedOutSession(
    'first Russian visit, saved language and all-language form validation/errors',
    async () => {
      const context = await browser.newContext()
      try {
        const tab = await context.newPage()
        observe(tab)
        await tab.goto(`${origin}/login`)
        await hydrated(tab)
        await expect(tab.locator('html')).toHaveAttribute('lang', 'ru')
        await expect(tab.locator('h1')).toHaveText(labels.ru.login)
        await context.route('**/api/auth/login', (route) =>
          route.fulfill({
            status: 401,
            contentType: 'application/json',
            body: JSON.stringify({ data: { code: 'INVALID_CREDENTIALS' } }),
          }),
        )
        for (const locale of ['en', 'uk', 'ru']) {
          await tab.getByTestId('locale-select').selectOption(locale)
          await expect(tab.locator('h1')).toHaveText(labels[locale].login)
          await tab.locator('#username').fill('')
          await tab.locator('button[type="submit"]').click()
          await expect(tab.locator('#username-error')).toHaveText(
            labels[locale].required,
          )
          assert.equal(
            await tab
              .locator('#username')
              .evaluate((input) => input.validationMessage),
            labels[locale].required,
          )
          await tab.locator('#username').fill('demo')
          await tab.locator('#password').fill('incorrect')
          await tab.locator('button[type="submit"]').click()
          await expect(tab.getByTestId('login-error')).toHaveText(
            labels[locale].invalid,
          )
        }
        await tab.getByTestId('locale-select').selectOption('en')
        await expect
          .poll(() =>
            tab.evaluate((key) => localStorage.getItem(key), localeKey),
          )
          .toBe('en')
        const response = await tab.reload()
        assert.ok((await response.text()).includes('lang="en"'))
        await expect(tab.locator('html')).toHaveAttribute('lang', 'en')
        await context.unroute('**/api/auth/login')
        // Route names, unlike path strings, also cover the router's URL variants.
        await tab.goto(`${origin}/Login/`)
        await hydrated(tab)
        await login(tab)
        const redirect = await context.request.get(`${origin}/Login/`, {
          maxRedirects: 0,
        })
        assert.equal(redirect.status(), 302)
        assert.equal(redirect.headers().location, '/orders')
        await expect(tab.locator('h1')).toContainText(labels.en.orders)
        await expect(tab.getByTestId('clock-time')).toHaveText(
          /^\d{2}:\d{2}:\d{2}$/,
        )
      } finally {
        await context.close()
      }
    },
  )
  await check.withSignedOutSession(
    'invalid/missing/blocked preference storage degrades safely',
    async () => {
      for (const mode of ['invalid', 'missing', 'blocked']) {
        const context = await browser.newContext()
        try {
          await context.addCookies([
            {
              name: mirror,
              value: mode === 'invalid' ? 'de' : 'uk',
              url: origin,
            },
          ])
          await context.addInitScript(
            ({ mode, localeKey, filterKey }) => {
              if (location.origin === 'null') return
              if (mode === 'invalid') {
                localStorage.setItem(localeKey, 'EN')
                localStorage.setItem(filterKey, 'Cameras')
              }
              if (mode === 'missing')
                Object.defineProperty(window, 'localStorage', {
                  value: undefined,
                })
              if (mode === 'blocked')
                Object.defineProperty(window, 'localStorage', {
                  get() {
                    throw new DOMException('denied', 'SecurityError')
                  },
                })
            },
            { mode, localeKey, filterKey },
          )
          const tab = await context.newPage()
          observe(tab)
          await tab.goto(`${origin}/login`)
          await hydrated(tab)
          await expect(tab.locator('html')).toHaveAttribute(
            'lang',
            mode === 'invalid' ? 'ru' : 'uk',
          )
          assert.equal((await state(tab)).productType, 'all')
          await tab.getByTestId('locale-select').selectOption('en')
          await expect(tab.locator('h1')).toHaveText(labels.en.login)
          await expect
            .poll(
              async () =>
                (await context.cookies()).find((value) => value.name === mirror)
                  ?.value,
            )
            .toBe('en')
        } finally {
          await context.close()
        }
      }
    },
  )
  await check.withSignedOutSession(
    'localized shell/state messages, dates and browser-local 24-hour clock',
    async () => {
      const context = await browser.newContext({
        timezoneId: 'America/Los_Angeles',
        reducedMotion: 'reduce',
      })
      try {
        const tab = await context.newPage()
        observe(tab)
        await tab.goto(`${origin}/login`)
        await hydrated(tab)
        await tab.getByTestId('locale-select').selectOption('en')
        await login(tab)
        const html = await (await tab.reload()).text()
        assert.ok(html.includes('data-testid="clock-placeholder"'))
        assert.ok(!html.includes('data-testid="clock-time"'))
        await expect(tab.getByTestId('clock-time')).toHaveText(
          /^\d{2}:\d{2}:\d{2}$/,
        )
        const actual = await tab
          .getByTestId('local-clock')
          .locator('time')
          .getAttribute('datetime')
        assert.equal(
          await tab.getByTestId('clock-time').textContent(),
          new Intl.DateTimeFormat('en-GB', {
            timeZone: 'America/Los_Angeles',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hourCycle: 'h23',
          }).format(new Date(actual)),
        )
        const before = await tab.getByTestId('clock-time').textContent()
        await expect
          .poll(() => tab.getByTestId('clock-time').textContent())
          .not.toBe(before)
        await tab
          .getByRole('navigation')
          .getByRole('link', { name: 'Products', exact: true })
          .click()
        await expect(tab.locator('[data-product-id]')).toHaveCount(20)
        const domainTitles = await tab
          .getByTestId('product-title')
          .allTextContents()
        const firstWarranty = tab.locator('[data-product-id] time').first()
        const rawDate = await firstWarranty.getAttribute('datetime')
        const expectedDate = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'UTC',
          year: 'numeric',
          month: 'short',
          day: '2-digit',
        }).format(new Date(rawDate))
        await expect(firstWarranty).toHaveText(expectedDate)
        for (const locale of ['ru', 'uk', 'en']) {
          await tab.getByTestId('locale-select').selectOption(locale)
          await expect(tab.locator('h1')).toContainText(labels[locale].products)
          assert.deepEqual(
            await tab.getByTestId('product-title').allTextContents(),
            domainTitles,
          )
        }
        await tab.bringToFront()
        await tab.waitForLoadState('networkidle')
        await context.route('**/api/products', (route) =>
          route.fulfill({
            status: 503,
            contentType: 'application/json',
            body: '{}',
          }),
        )
        await tab.evaluate(() => window.dispatchEvent(new Event('focus')))
        for (const locale of ['ru', 'en', 'uk']) {
          await tab.getByTestId('locale-select').selectOption(locale)
          await expect(tab.getByRole('alert')).toHaveText(labels[locale].error)
        }
        await context.unroute('**/api/products')
        await context.route('**/api/products', (route) =>
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: '{"products":[]}',
          }),
        )
        await tab.locator('.inventory-content button').click()
        for (const locale of ['ru', 'en', 'uk']) {
          await tab.getByTestId('locale-select').selectOption(locale)
          await expect(
            tab.getByTestId('protected-products').getByRole('status'),
          ).toHaveText(labels[locale].empty)
        }
        await context.unroute('**/api/products')
        let release
        const held = new Promise((resolve) => {
          release = resolve
        })
        await context.route('**/api/products', async (route) => {
          await held
          try {
            await route.continue()
          } catch {
            /* Superseded read. */
          }
        })
        try {
          await tab.evaluate(() => window.dispatchEvent(new Event('focus')))
          for (const locale of ['ru', 'en', 'uk']) {
            await tab.getByTestId('locale-select').selectOption(locale)
            await expect(
              tab.getByTestId('protected-products').getByRole('status'),
            ).toHaveText(labels[locale].loading)
            await expect(tab.locator('.inventory-content')).toHaveAttribute(
              'aria-busy',
              'true',
            )
          }
        } finally {
          release()
        }
        await expect(tab.locator('[data-product-id]')).toHaveCount(20)
        await context.unroute('**/api/products')
        await tab.getByTestId('locale-select').selectOption('en')
        await tab.setViewportSize({ width: 390, height: 844 })
        const navigation = tab.getByRole('navigation')
        const toggle = navigation.getByRole('button')
        await toggle.focus()
        await tab.keyboard.press('Enter')
        await expect(toggle).toHaveAttribute('aria-expanded', 'true')
        await tab.keyboard.press('Tab')
        await expect(
          navigation.getByRole('link', { name: 'Orders', exact: true }),
        ).toBeFocused()
        await tab.keyboard.press('Escape')
        await expect(toggle).toBeFocused()
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        await tab.keyboard.press('Enter')
        await tab.keyboard.press('Tab')
        await tab.keyboard.press('Enter')
        await expect(tab).toHaveURL(`${origin}/orders`)
        await expect(toggle).toHaveAttribute('aria-expanded', 'false')
        await expect(tab.locator('main')).toBeFocused()
        assert.equal(
          await tab
            .getByTestId('protected-orders')
            .evaluate(
              (element) => getComputedStyle(element).transitionDuration,
            ),
          '0s',
        )
        assert.equal(
          await tab
            .locator('.inventory-results')
            .evaluate(
              (element) => getComputedStyle(element).transitionDuration,
            ),
          '0s',
        )
        assert.equal(
          await tab.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        )
        await tab.setViewportSize({ width: 1280, height: 800 })
        await tab.evaluate(() => {
          window.__navigationTransitions = 0
          document.addEventListener('transitionrun', (event) => {
            if (event.target.matches('[data-testid^="protected-"]'))
              window.__navigationTransitions++
          })
        })
        await tab.emulateMedia({ reducedMotion: 'no-preference' })
        await navigation
          .getByRole('link', { name: 'Products', exact: true })
          .click()
        await expect(tab).toHaveURL(`${origin}/products`)
        await expect(tab.locator('main')).toBeFocused()
        await expect
          .poll(() => tab.evaluate(() => window.__navigationTransitions))
          .toBeGreaterThan(0)
        // Prove component entry independently of route-root transitions: the
        // route stays Products while a controlled wake read replaces pending.
        await tab.waitForTimeout(200)
        await tab.evaluate(() => {
          window.__inventoryTransitions = 0
          document.addEventListener('transitionrun', (event) => {
            if (
              event.target.matches('.inventory-results') &&
              ['opacity', 'translate'].includes(event.propertyName)
            )
              window.__inventoryTransitions++
          })
        })
        for (const motion of ['no-preference', 'reduce']) {
          await tab.emulateMedia({ reducedMotion: motion })
          let release
          const held = new Promise((resolve) => {
            release = resolve
          })
          const handler = async (route) => {
            await held
            await route.continue()
          }
          await context.route('**/api/products', handler)
          try {
            await tab.evaluate(() => {
              window.__inventoryTransitions = 0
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
            await expect(tab.locator('.inventory-content')).toHaveAttribute(
              'aria-busy',
              'true',
            )
            await expect(tab.locator('.inventory-results')).toHaveCount(0)
            release()
            await expect(tab.locator('[data-product-id]')).toHaveCount(20)
            if (motion === 'no-preference') {
              await expect
                .poll(() => tab.evaluate(() => window.__inventoryTransitions))
                .toBeGreaterThan(0)
            } else {
              assert.equal(
                await tab
                  .locator('.inventory-results')
                  .evaluate(
                    (node) => getComputedStyle(node).transitionDuration,
                  ),
                '0s',
              )
              await tab.waitForTimeout(200)
              assert.equal(
                await tab.evaluate(() => window.__inventoryTransitions),
                0,
              )
            }
          } finally {
            release()
            await context.unroute('**/api/products', handler)
          }
        }
      } finally {
        await context.close()
      }
    },
  )
}
