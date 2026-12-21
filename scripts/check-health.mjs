import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'

/** Public process health only: no login, database operation or Socket.io client.
 * @param {string} origin
 */
export async function checkHealth(origin) {
  for (const method of ['GET', 'HEAD']) {
    const response = await fetch(`${origin}/api/health`, {
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(10000),
    })
    assert.equal(response.status, 200, `${method} health must return 200`)
    assert.match(
      response.headers.get('content-type') ?? '',
      /application\/json/,
    )
    assert.equal(response.headers.getSetCookie().length, 0)
    if (method === 'GET') {
      assert.deepEqual(await response.json(), { status: 'ok' })
    } else {
      assert.equal(await response.text(), '', 'HEAD must not send a body')
    }
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    await checkHealth(process.env.TEST_APP_ORIGIN ?? 'http://localhost:3000')
    console.log(
      'PASS: public GET/HEAD health returns 200 without session cookies; HEAD body is empty',
    )
  } catch {
    console.error('FAIL: GET/HEAD health check (response details suppressed)')
    process.exitCode = 1
  }
}
