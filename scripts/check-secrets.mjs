import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const secrets = [
  ['JWT_SECRET', process.env.JWT_SECRET],
  ['DATABASE_URL', process.env.DATABASE_URL],
]

for (const [name, value] of secrets) {
  assert.ok(value, `${name} must be set for this check`)
}

function checkContent(content, location) {
  for (const [name, value] of secrets) {
    assert.ok(!content.includes(value), `${name} was found in ${location}`)
  }
}

async function checkDirectory(directory) {
  const entries = await readdir(directory, { withFileTypes: true })

  for (const entry of entries) {
    const path = join(directory, entry.name)

    if (entry.isDirectory()) {
      await checkDirectory(path)
    } else if (entry.isFile()) {
      checkContent(await readFile(path, 'utf8'), path)
    }
  }
}

try {
  await checkDirectory('.output')

  const response = await fetch('http://localhost:3000', {
    signal: AbortSignal.timeout(10000),
  })

  assert.equal(response.status, 200)
  checkContent(await response.text(), 'SSR HTML')

  console.log('PASS: configured secrets absent from build files and SSR HTML')
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
