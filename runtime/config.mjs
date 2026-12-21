/**
 * @param {Record<string, string | undefined>} env
 */
export function readConfig(env) {
  const host = env.HOST?.trim() || '0.0.0.0'
  const portText = env.PORT ?? '3000'

  if (!/^\d+$/.test(portText)) {
    throw new Error('PORT must be an integer between 1 and 65535')
  }

  const port = Number(portText)

  if (port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535')
  }

  const origin = parseUrl(env.APP_ORIGIN, 'APP_ORIGIN')

  if (
    !['http:', 'https:'].includes(origin.protocol) ||
    origin.username ||
    origin.password ||
    origin.pathname !== '/' ||
    origin.search ||
    origin.hash
  ) {
    throw new Error(
      'APP_ORIGIN must be an HTTP(S) origin without credentials or a path',
    )
  }

  const database = parseUrl(env.DATABASE_URL, 'DATABASE_URL')

  if (
    !['postgres:', 'postgresql:'].includes(database.protocol) ||
    !database.hostname ||
    database.pathname.length <= 1
  ) {
    throw new Error(
      'DATABASE_URL must be a PostgreSQL URL with a database name',
    )
  }

  const preparation = env.DATABASE_PREPARE_ON_START ?? 'false'
  if (!['true', 'false'].includes(preparation)) {
    throw new Error('DATABASE_PREPARE_ON_START must be true or false')
  }

  const jwtSecret = env.JWT_SECRET

  if (!jwtSecret || jwtSecret.trim().length < 32) {
    throw new Error(
      'JWT_SECRET must contain at least 32 non-padding characters',
    )
  }

  return {
    host,
    port,
    appOrigin: origin.origin,
    databaseUrl: database.href,
    prepareDatabase: preparation === 'true',
    jwtSecret,
  }
}

/**
 * @param {string | undefined} value
 * @param {string} name
 */
function parseUrl(value, name) {
  if (!value?.trim()) {
    throw new Error(`${name} is required`)
  }

  try {
    return new URL(value)
  } catch {
    throw new Error(`${name} must be a valid URL`)
  }
}
