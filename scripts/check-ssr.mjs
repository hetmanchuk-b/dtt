import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

const cookieName = 'inventory_session'

// Raw requests deliberately preserve invalid credentials instead of allowing the
// browser cookie jar/client expiry timer to remove them before SSR validation.
export async function checkSignedOutSsr(origin, cookie) {
  const token = cookie.split('=').slice(1).join('=')
  assert.ok(token)
  await Promise.all(
    ['orders', 'products', 'overview'].map(async (route) => {
      const response = await fetch(`${origin}/${route}`, {
        headers: { Cookie: cookie },
        redirect: 'manual',
        signal: AbortSignal.timeout(10000),
      })
      const html = await response.text()
      assert.equal(response.status, 302)
      assert.equal(response.headers.get('location'), '/login')
      assert.match(response.headers.get('cache-control'), /no-store/)
      assert.match(response.headers.get('vary'), /Cookie/i)
      assert.ok(!html.includes(token))
      for (const marker of [
        'protected-orders',
        'protected-products',
        'protected-overview',
        'overview-summary',
        'data-order-id=',
        'data-product-id=',
      ])
        assert.ok(!html.includes(marker))
    }),
  )
}

export async function checkInventorySsr(origin, cookie) {
  const headers = { Cookie: cookie }
  const [orders, products] = await Promise.all(
    ['orders', 'products'].map(async (resource) => {
      const response = await fetch(`${origin}/api/${resource}`, { headers })
      assert.equal(response.status, 200)
      return (await response.json())[resource]
    }),
  )
  for (let round = 0; round < 5; round++) {
    await Promise.all(
      ['orders', 'products', 'overview'].flatMap((route) =>
        [false, true].map(async (authenticated) => {
          const response = await fetch(`${origin}/${route}`, {
            headers: {
              Cookie: `${authenticated ? `${cookie}; ` : ''}inventory_locale=${['ru', 'en', 'uk'][round % 3]}`,
            },
            redirect: 'manual',
            signal: AbortSignal.timeout(10000),
          })
          const html = await response.text()
          assert.equal(response.status, authenticated ? 200 : 302)
          assert.match(response.headers.get('cache-control'), /no-store/)
          assert.match(response.headers.get('vary'), /Cookie/i)
          assert.equal(
            html.includes(`data-testid="protected-${route}"`),
            authenticated,
          )
          assert.ok(!html.includes(cookie.split('=').slice(1).join('=')))
          if (!authenticated) {
            assert.equal(response.headers.get('location'), '/login')
            assert.ok(!html.includes('data-order-id='))
            assert.ok(!html.includes('data-product-id='))
            return
          }
          assert.ok(html.includes(`lang="${['ru', 'en', 'uk'][round % 3]}"`))
          assert.ok(html.includes('data-testid="clock-placeholder"'))
          assert.ok(!html.includes('data-testid="clock-time"'))
          const rows =
            route === 'orders' ? orders : route === 'products' ? products : []
          for (const row of rows) {
            const attribute = route === 'orders' ? 'order' : 'product'
            assert.ok(html.includes(`data-${attribute}-id="${row.id}"`))
            if (route === 'orders') {
              for (const currency of ['USD', 'UAH'])
                assert.ok(html.includes(`${row.totals[currency]} ${currency}`))
            } else {
              assert.ok(html.includes(`data-order-id="${row.order}"`))
              for (const price of row.price)
                assert.ok(html.includes(`${price.value} ${price.symbol}`))
              for (const date of Object.values(row.guarantee))
                assert.ok(html.includes(`datetime="${date}"`))
            }
          }
        }),
      ),
    )
  }
  console.log(
    'PASS: 30 concurrent authenticated/anonymous inventory SSR requests; locale isolation, ownership, decimal strings, calendar dates and stable clock SSR preserved',
  )
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const origin = process.env.TEST_APP_ORIGIN ?? 'http://localhost:3000'
  let cookie
  try {
    const response = await fetch(`${origin}/api/auth/login`, {
      method: 'POST',
      headers: {
        Origin: origin,
        'X-Inventory-Request': '1',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        username: 'demo',
        password: 'demo-inventory-2026',
      }),
      signal: AbortSignal.timeout(10000),
    })
    assert.equal(
      response.status,
      200,
      'Demo login must succeed; explicitly migrate/seed local DB first',
    )
    cookie = response.headers
      .getSetCookie()
      .find((value) => value.startsWith(`${cookieName}=`))
      ?.split(';')[0]
    assert.ok(cookie)
    await checkInventorySsr(origin, cookie)
  } catch {
    console.error(
      'SSR inventory check failed (credentials and response details suppressed)',
    )
    process.exitCode = 1
  } finally {
    if (cookie) {
      try {
        const response = await fetch(`${origin}/api/auth/logout`, {
          method: 'POST',
          headers: {
            Cookie: cookie,
            Origin: origin,
            'X-Inventory-Request': '1',
          },
          signal: AbortSignal.timeout(10000),
        })
        assert.equal(response.status, 200)
      } catch {
        console.error('SSR check session cleanup failed')
        process.exitCode = 1
      }
    }
  }
}
