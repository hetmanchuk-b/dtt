import { createStore } from 'vuex'
import { createSessionState, type SessionState } from '../session/state'

export interface RootState {
  session: SessionState
  preferences: {
    locale: 'ru' | 'en' | 'uk'
  }
}

export function createAppStore() {
  return createStore<RootState>({
    strict: true,

    state: () => ({
      session: createSessionState(),
      preferences: {
        locale: 'ru',
      },
    }),

    mutations: {
      patchSession(state: RootState, patch: Partial<SessionState>) {
        Object.assign(state.session, patch)
      },
      clearProtectedState(state: RootState, notice: SessionState['notice']) {
        const pending = state.session.pending
        state.session = {
          ...createSessionState(),
          status: 'anonymous',
          notice,
          pending,
        }
        // Clear future inventory modules here when they are introduced in 4.2.
      },
      setLocale(state: RootState, locale: RootState['preferences']['locale']) {
        state.preferences.locale = locale
      },
    },
  })
}
