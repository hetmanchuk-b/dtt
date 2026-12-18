import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RootState } from '../app/store'
import { parseInventory } from '../app/inventory/state'

// Exercise the actual Nuxt plugin's explicit useHydration boundary, not just JSON.
afterEach(() => vi.unstubAllGlobals())
describe('explicit Vuex SSR hydration', () => {
  it('hydrates public inventory/session into a fresh request-local store', async () => {
    let snapshot: (() => RootState) | undefined
    let hydrate: ((state: RootState) => void) | undefined
    vi.stubGlobal('defineNuxtPlugin', (plugin: unknown) => plugin)
    vi.stubGlobal(
      'useHydration',
      (_key: string, get: () => RootState, set: (state: RootState) => void) => {
        snapshot = get
        hydrate = set
      },
    )
    const { default: plugin } = await import('../app/plugins/vuex')
    const app = { vueApp: { use: vi.fn() } }
    const server = plugin.setup(app as never)!.provide.store
    server.commit('patchPreferences', { locale: 'uk', productType: 'Monitors' })
    server.commit('patchSession', {
      status: 'authenticated',
      user: { id: 'demo', username: 'demo' },
      expiresAt: '2030-01-01T00:00:00.000Z',
    })
    server.commit(
      'replaceInventory',
      parseInventory('orders', {
        orders: [
          {
            id: 1,
            title: 'SSR inventory',
            date: '2026-01-01T00:00:00.000Z',
            productCount: 0,
            totals: { USD: '0.00', UAH: '0.00' },
          },
        ],
      }),
    )
    server.commit('replaceTabCounter', { status: 'live', count: 99 })
    const payload = JSON.parse(JSON.stringify(snapshot!())) as RootState
    expect(payload.tabCounter).toEqual({ status: 'idle', count: null })
    const client = plugin.setup(app as never)!.provide.store
    expect(client.state.session.status).toBe('unknown')
    expect(client.state.inventory.orders).toEqual([])
    hydrate!(payload)
    expect(client.state.preferences).toEqual({
      locale: 'uk',
      productType: 'Monitors',
    })
    expect(client.state.session.user?.username).toBe('demo')
    expect(client.state.tabCounter).toEqual({ status: 'idle', count: null })
    client.commit('replaceTabCounter', { status: 'live', count: 3 })
    expect(server.state.tabCounter.count).toBe(99)
    expect(client.state.inventory.orders[0]?.title).toBe('SSR inventory')
    client.commit('clearProtectedState', 'SIGNED_OUT')
    expect(server.state.inventory.orders).toHaveLength(1)
    expect(client.state.inventory.orders).toHaveLength(0)
    expect(client.state.tabCounter).toEqual({ status: 'idle', count: null })
    const anonymous = plugin.setup(app as never)!.provide.store
    expect(anonymous.state.preferences).toEqual({
      locale: 'ru',
      productType: 'all',
    })
    expect(anonymous.state.session.user).toBeNull()
    expect(anonymous.state.inventory.orders).toEqual([])
    expect(anonymous.state.tabCounter).toEqual({ status: 'idle', count: null })
  })
})
