import { createStore } from 'vuex'
import { createSessionState, type SessionState } from '../session/state'
import { createInventoryState, type InventoryState } from '../inventory/state'

export interface RootState {
  session: SessionState
  inventory: InventoryState
  preferences: {
    locale: 'ru' | 'en' | 'uk'
  }
}

export function createAppStore() {
  return createStore<RootState>({
    strict: true,

    state: () => ({
      session: createSessionState(),
      inventory: createInventoryState(),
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
        state.inventory = createInventoryState()
      },
      replaceInventory(state: RootState, inventory: InventoryState) {
        state.inventory = inventory
      },
      setLocale(state: RootState, locale: RootState['preferences']['locale']) {
        state.preferences.locale = locale
      },
    },
  })
}
