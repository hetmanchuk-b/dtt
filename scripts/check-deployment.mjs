import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:net'
import pg from 'pg'
import { stopProcess } from './stop-process.mjs'
import { checkHealth } from './check-health.mjs'

// Never run destructive startup checks against the application's normal schema.
if (!process.env.TEST_DATABASE_URL) {
  console.error(
    'Set TEST_DATABASE_URL to a local/isolated PostgreSQL database.',
  )
  process.exit(1)
}
const schema = `deployment_${randomUUID().replaceAll('-', '')}`
const admin = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL })
const isolated = new URL(process.env.TEST_DATABASE_URL)
isolated.searchParams.set('options', `-c search_path=${schema}`)
const database = new pg.Pool({ connectionString: isolated.href })
const image = process.env.TEST_DEPLOYMENT_IMAGE
const execute = promisify(execFile)
const processes = []
let created = false
let step = 'schema setup'

async function freePort() {
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const port = reservation.address().port
  await new Promise((resolve) => reservation.close(resolve))
  return port
}

async function launch({ prepare = 'true', databaseUrl = isolated.href } = {}) {
  const port = await freePort()
  const origin = `http://127.0.0.1:${port}`
  const connection = new URL(databaseUrl)
  if (image && ['localhost', '127.0.0.1'].includes(connection.hostname)) {
    connection.hostname = 'host.docker.internal'
  }
  const env = {
    ...process.env,
    NODE_ENV: 'production',
    HOST: image ? '0.0.0.0' : '127.0.0.1',
    PORT: image ? '10000' : String(port),
    APP_ORIGIN: origin,
    DATABASE_URL: connection.href,
    DATABASE_PREPARE_ON_START: prepare,
    JWT_SECRET: randomUUID().repeat(2),
  }
  const container = image ? `deployment-${randomUUID()}` : undefined
  const command = image ? 'docker' : process.execPath
  const args = image
    ? [
        'run',
        '--rm',
        '--name',
        container,
        '--add-host',
        'host.docker.internal:host-gateway',
        '--publish',
        `127.0.0.1:${port}:10000`,
        ...[
          'NODE_ENV',
          'HOST',
          'PORT',
          'APP_ORIGIN',
          'DATABASE_URL',
          'DATABASE_PREPARE_ON_START',
          'JWT_SECRET',
        ].flatMap((key) => ['--env', key]),
        image,
      ]
    : ['runtime/server.mjs']
  // Pass secret values through the child environment, never command arguments.
  const child = spawn(command, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    env,
  })
  const owned = {
    child,
    container,
    origin,
    output: '',
    closed: false,
    code: null,
  }
  processes.push(owned)
  const capture = (chunk) => {
    // Retain bounded diagnostics for assertions only, never print raw output.
    owned.output = (owned.output + chunk.toString()).slice(-16000)
  }
  child.stdout.on('data', capture)
  child.stderr.on('data', capture)
  child.on('error', () => {
    owned.closed = true
  })
  child.on('close', (code) => {
    owned.closed = true
    owned.code = code
  })
  return owned
}

async function waitFor(owned, failure = false) {
  const until = Date.now() + 30000
  while (Date.now() < until) {
    if (owned.closed) {
      assert.equal(failure, true, 'Unexpected startup exit')
      assert.equal(owned.code, 1)
      assert.equal(
        owned.output.trim(),
        'Database preparation failed; HTTP server was not started',
        'Startup failure must not expose raw driver diagnostics',
      )
      await assert.rejects(
        fetch(`${owned.origin}/api/health`, {
          signal: AbortSignal.timeout(500),
        }),
      )
      return
    }
    const health = await fetch(`${owned.origin}/api/health`, {
      signal: AbortSignal.timeout(500),
    }).catch(() => null) // No listener yet; do not swallow assertions below.
    if (health?.ok) {
      assert.equal(failure, false, 'Failed preparation must not open HTTP')
      await checkHealth(owned.origin)
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Startup check deadline exceeded')
}

async function stop(owned) {
  if (owned.container) {
    // Only this run's randomly named containers; capture and suppress CLI output.
    await execute('docker', ['rm', '--force', owned.container]).catch(() => {})
  }
  await stopProcess(owned.child)
}

async function stopAll() {
  await Promise.all(processes.map(stop))
}

try {
  await admin.query(`CREATE SCHEMA ${schema}`)
  created = true
  assert.equal(
    (await database.query('SELECT current_schema() AS schema')).rows[0].schema,
    schema,
    'Refusing to operate outside the isolated schema',
  )

  step = 'default manual startup does not prepare a fresh database'
  const manual = await launch({ prepare: 'false' })
  await waitFor(manual)
  assert.equal(
    (await database.query("SELECT to_regclass('schema_migrations') AS name"))
      .rows[0].name,
    null,
  )
  await stop(manual)

  step = 'concurrent fresh starts migrate and seed before serving HTTP'
  const fresh = await Promise.all([launch(), launch()])
  await Promise.all(fresh.map((owned) => waitFor(owned)))
  assert.equal((await database.query('SELECT * FROM orders')).rowCount, 6)
  assert.equal((await database.query('SELECT * FROM products')).rowCount, 20)
  assert.equal(
    (await database.query('SELECT * FROM schema_migrations')).rowCount,
    2,
  )
  assert.equal((await database.query('SELECT * FROM demo_state')).rowCount, 1)
  assert(
    fresh.every(({ output }) =>
      output.includes('Database preparation complete'),
    ),
  )
  await stopAll()

  step = 'restart preserves mutations, sessions and migration records'
  await database.query('DELETE FROM orders WHERE id = 1')
  const migrations = (await database.query('SELECT * FROM schema_migrations'))
    .rows
  // An HTTP-created session is checked independently by test:api. Here prove
  // preparation leaves an existing session table row untouched across restarts.
  const session = randomUUID()
  await database.query(
    "INSERT INTO auth_sessions(id, family_id, expires_at) VALUES ($1, $2, now() + interval '8 hours')",
    [session, randomUUID()],
  )
  const restarted = await launch()
  await waitFor(restarted)
  assert.equal((await database.query('SELECT * FROM orders')).rowCount, 5)
  assert.equal((await database.query('SELECT * FROM products')).rowCount, 16)
  assert.deepEqual(
    (await database.query('SELECT * FROM schema_migrations')).rows,
    migrations,
  )
  assert.equal(
    (
      await database.query('SELECT * FROM auth_sessions WHERE id = $1', [
        session,
      ])
    ).rowCount,
    1,
  )
  await stop(restarted)

  step = 'restart preserves deliberately empty inventory'
  await database.query('DELETE FROM orders')
  const empty = await launch()
  await waitFor(empty)
  assert.equal((await database.query('SELECT * FROM orders')).rowCount, 0)
  assert.equal((await database.query('SELECT * FROM products')).rowCount, 0)
  await stop(empty)

  step = 'modified migration fails closed without secret diagnostics'
  const original = (
    await database.query(
      'SELECT name, checksum FROM schema_migrations ORDER BY name',
    )
  ).rows[0]
  await database.query(
    "UPDATE schema_migrations SET checksum = 'changed' WHERE name = $1",
    [original.name],
  )
  await waitFor(await launch(), true)
  await database.query(
    'UPDATE schema_migrations SET checksum = $1 WHERE name = $2',
    [original.checksum, original.name],
  )

  step = 'unmarked nonempty inventory is refused, not overwritten'
  await database.query(
    "INSERT INTO orders(id, title, date, description) VALUES (99, 'preserve', now(), '')",
  )
  await database.query('DELETE FROM demo_state')
  await waitFor(await launch(), true)
  assert.equal(
    (await database.query('SELECT * FROM orders WHERE id = 99')).rowCount,
    1,
  )

  step = 'health is database independent when preparation is disabled'
  const unreachable = new URL(isolated)
  unreachable.hostname = '127.0.0.1'
  unreachable.port = String(await freePort())
  unreachable.password = 'startup-secret-must-not-be-logged'
  const healthOnly = await launch({
    prepare: 'false',
    databaseUrl: unreachable.href,
  })
  await waitFor(healthOnly)
  await stop(healthOnly)

  step = 'unavailable database fails closed when preparation is enabled'
  await waitFor(await launch({ databaseUrl: unreachable.href }), true)
  console.log(
    'PASS: isolated deployment startup (manual mode, concurrent initialization, retained mutations/empty data/sessions, failed migrations/seed/connection, DB-free health)',
  )
} catch {
  console.error(
    `Deployment startup check failed during: ${step} (details suppressed)`,
  )
  process.exitCode = 1
} finally {
  await stopAll()
  await database.end()
  if (created) await admin.query(`DROP SCHEMA ${schema} CASCADE`)
  await admin.end()
}
