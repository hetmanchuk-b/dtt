import { createStore } from 'vuex'

export interface RootState {
  preferences: {
    locale: 'ru' | 'en' | 'uk'
  }
}

export function createAppStore() {
  return createStore<RootState>({
    strict: true,

    state: () => ({
      preferences: {
        locale: 'ru',
      },
    }),

    mutations: {
      setLocale(state: RootState, locale: RootState['preferences']['locale']) {
        state.preferences.locale = locale
      },
    },
  })
}
