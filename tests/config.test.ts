import { describe, expect, it } from 'vitest'
import { readConfig } from '../runtime/config.mjs'

function validEnv() {
  return {
    APP_ORIGIN: 'http://localhost:3000',
    DATABASE_URL: 'postgresql://user:password@localhost:5432/inventory',
    JWT_SECRET: 'a'.repeat(64),
  }
}

describe('runtime configuration', () => {
  it('reads valid configuration with default host and port', () => {
    const config = readConfig(validEnv())

    expect(config.host).toBe('0.0.0.0')
    expect(config.port).toBe(3000)
    expect(config.appOrigin).toBe('http://localhost:3000')
    expect(config.prepareDatabase).toBe(false)
  })

  it.each(['APP_ORIGIN', 'DATABASE_URL', 'JWT_SECRET'] as const)(
    'rejects missing %s',
    (key) => {
      expect(() => readConfig({ ...validEnv(), [key]: undefined })).toThrow(key)
    },
  )

  it.each(['abc', '0', '65536', '3000.5'])(
    'rejects invalid port %s',
    (port) => {
      expect(() => readConfig({ ...validEnv(), PORT: port })).toThrow('PORT')
    },
  )

  it.each(['true', 'false'])(
    'reads explicit database preparation %s',
    (value) => {
      expect(
        readConfig({ ...validEnv(), DATABASE_PREPARE_ON_START: value })
          .prepareDatabase,
      ).toBe(value === 'true')
    },
  )

  it.each(['', '1', 'yes', 'TRUE', ' false '])(
    'rejects ambiguous database preparation value %j',
    (value) => {
      expect(() =>
        readConfig({ ...validEnv(), DATABASE_PREPARE_ON_START: value }),
      ).toThrow('DATABASE_PREPARE_ON_START')
    },
  )

  it('rejects a short JWT secret', () => {
    expect(() => readConfig({ ...validEnv(), JWT_SECRET: 'short' })).toThrow(
      'JWT_SECRET',
    )
  })

  it('rejects an origin containing a path', () => {
    expect(() =>
      readConfig({
        ...validEnv(),
        APP_ORIGIN: 'http://localhost:3000/orders',
      }),
    ).toThrow('APP_ORIGIN')
  })

  it('rejects a non-PostgreSQL database URL', () => {
    expect(() =>
      readConfig({
        ...validEnv(),
        DATABASE_URL: 'https://example.com/database',
      }),
    ).toThrow('DATABASE_URL')
  })
})
