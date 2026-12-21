import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Pool } from 'pg'
import { prepareDatabase } from '../runtime/prepare-database.mjs'

const { migrate, seedDemo } = vi.hoisted(() => ({
  migrate: vi.fn(),
  seedDemo: vi.fn(),
}))
vi.mock('../server/database/migrate.mjs', () => ({ migrate }))
vi.mock('../server/database/demo.mjs', () => ({ seedDemo }))

const database = {} as Pool

beforeEach(() => {
  vi.resetAllMocks()
})

describe('opt-in hosting database preparation', () => {
  it('waits for migrations before seeding the same database', async () => {
    let complete!: (files: string[]) => void
    migrate.mockImplementation(
      () => new Promise<string[]>((resolve) => (complete = resolve)),
    )
    seedDemo.mockResolvedValue(true)
    const preparation = prepareDatabase(database)
    expect(migrate).toHaveBeenCalledWith(database)
    expect(seedDemo).not.toHaveBeenCalled()
    complete(['001_inventory.sql', '002_auth_sessions.sql'])
    await expect(preparation).resolves.toEqual({ migrations: 2, seeded: true })
    expect(seedDemo).toHaveBeenCalledExactlyOnceWith(database)
  })

  it('accepts an already initialized database without invoking reset', async () => {
    migrate.mockResolvedValue([])
    seedDemo.mockResolvedValue(false)
    await expect(prepareDatabase(database)).resolves.toEqual({
      migrations: 0,
      seeded: false,
    })
  })

  it('does not seed after migration failure', async () => {
    migrate.mockRejectedValue(new Error('migration failed'))
    await expect(prepareDatabase(database)).rejects.toThrow('migration failed')
    expect(seedDemo).not.toHaveBeenCalled()
  })

  it('does not hide a refused or failed seed', async () => {
    migrate.mockResolvedValue([])
    seedDemo.mockRejectedValue(new Error('seed refused'))
    await expect(prepareDatabase(database)).rejects.toThrow('seed refused')
  })
})
