import { describe, expect, it, vi } from 'vitest'
import { createAppStore } from '../app/store'
import { createPreferencesController } from '../app/preferences/controller'
import {
  localeStorageKey,
  productTypeStorageKey,
  parseLocale,
} from '../app/preferences/state'

function setup(values: Record<string, string> = {}, initial = 'ru') {
  const store = createAppStore()
  store.commit('setLocale', initial)
  const storage = new Map(Object.entries(values))
  const cookie = vi.fn()
  const controller = createPreferencesController({
    state: () => store.state.preferences,
    patch: (patch) => store.commit('patchPreferences', patch),
    storage: () => ({
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => {
        storage.set(key, value)
      },
    }),
    cookie,
  })
  return { store, storage, cookie, controller }
}

describe('validated preference reconciliation', () => {
  it('uses ru first, then SSR cookie fallback, then valid mounted storage', () => {
    const first = setup()
    first.controller.restore()
    expect(first.store.state.preferences).toEqual({
      locale: 'ru',
      productType: 'all',
    })
    const fallback = setup({}, 'en')
    fallback.controller.restore()
    expect(fallback.store.state.preferences.locale).toBe('en')
    const saved = setup(
      { [localeStorageKey]: 'uk', [productTypeStorageKey]: 'Monitors' },
      'en',
    )
    saved.controller.restore()
    expect(saved.store.state.preferences).toEqual({
      locale: 'uk',
      productType: 'Monitors',
    })
    expect(saved.cookie).toHaveBeenLastCalledWith('uk')
    expect(saved.storage.get(localeStorageKey)).toBe('uk')
    saved.store.commit('clearProtectedState', 'SIGNED_OUT')
    expect(saved.store.state.preferences.locale).toBe('uk')
  })

  it('rejects unsupported values and repairs invalid stored preferences', () => {
    const { controller, store, storage } = setup(
      {
        [localeStorageKey]: 'EN',
        [productTypeStorageKey]: '<private payload>',
      },
      'uk',
    )
    controller.restore()
    expect(store.state.preferences).toEqual({
      locale: 'uk',
      productType: 'all',
    })
    expect(storage.get(productTypeStorageKey)).toBe('all')
    controller.setLocale('de')
    controller.setProductType('Cameras')
    store.commit('setLocale', '__proto__')
    store.commit('patchPreferences', { locale: 'fr', productType: 'Secret' })
    expect(store.state.preferences).toEqual({
      locale: 'uk',
      productType: 'all',
    })
    expect(parseLocale('en%00')).toBeNull()
  })

  it('persists only supported choices and keeps request state independent', () => {
    const first = setup()
    const second = setup()
    first.controller.setLocale('en')
    first.controller.setProductType('Keyboards')
    expect(first.storage.get(localeStorageKey)).toBe('en')
    expect(first.storage.get(productTypeStorageKey)).toBe('Keyboards')
    expect(second.store.state.preferences).toEqual({
      locale: 'ru',
      productType: 'all',
    })
  })

  it('survives denied storage/cookies and still changes in-memory preferences', () => {
    const store = createAppStore()
    store.commit('setLocale', 'en')
    const controller = createPreferencesController({
      state: () => store.state.preferences,
      patch: (patch) => store.commit('patchPreferences', patch),
      storage: () => {
        throw new DOMException('blocked', 'SecurityError')
      },
      cookie: () => {
        throw new Error('blocked')
      },
    })
    expect(() => controller.restore()).not.toThrow()
    expect(store.state.preferences.locale).toBe('en')
    controller.setLocale('uk')
    controller.setProductType('Laptops')
    expect(store.state.preferences).toEqual({
      locale: 'uk',
      productType: 'Laptops',
    })
  })
})
