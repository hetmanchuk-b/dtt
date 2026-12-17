import assert from 'node:assert/strict'

const origin = 'http://localhost:3000'
const locales = ['ru', 'en', 'uk']

async function checkLocale(locale) {
  const response = await fetch(`${origin}/?ssrLocale=${locale}`, {
    signal: AbortSignal.timeout(10000),
  })

  assert.equal(response.status, 200)

  const html = await response.text()
  const match = html.match(/<span data-testid="ssr-locale">([^<]+)<\/span>/)

  assert.ok(match, 'SSR HTML must contain the locale')
  assert.equal(match[1], locale, `Wrong SSR locale for ${locale}`)
}

try {
  for (let round = 0; round < 5; round++) {
    await Promise.all(locales.map(checkLocale))
  }

  console.log('PASS: 15 SSR requests returned their own locale')
} catch (error) {
  console.error(error)
  process.exitCode = 1
}
