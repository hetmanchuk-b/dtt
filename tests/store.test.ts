import { describe, expect, it } from 'vitest'
import { createAppStore } from '../app/store'

describe('store isolation', () => {
  it('keeps state independent between store instances', () => {
    const firstStore = createAppStore()
    const secondStore = createAppStore()

    firstStore.commit('setLocale', 'en')

    expect(firstStore.state.preferences.locale).toBe('en')
    expect(secondStore.state.preferences.locale).toBe('ru')
  })
})
