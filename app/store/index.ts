import { createStore } from 'vuex'
import { createSessionState, type SessionState } from '../session/state'
import { createInventoryState, type InventoryState } from '../inventory/state'
import {
  createTabCounterState,
  type TabCounterState,
} from '../tab-counter/state'
import {
  createPreferencesState,
  parseLocale,
  parseProductType,
  type PreferencesState,
} from '../preferences/state'

export interface RootState {
  session: SessionState
  inventory: InventoryState
  preferences: PreferencesState
  tabCounter: TabCounterState
}

export function createAppStore() {
  return createStore<RootState>({
    strict: true,

    state: () => ({
      session: createSessionState(),
      inventory: createInventoryState(),
      preferences: createPreferencesState(),
      tabCounter: createTabCounterState(),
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
        state.tabCounter = createTabCounterState()
      },
      replaceTabCounter(state: RootState, counter: TabCounterState) {
        state.tabCounter = counter
      },
      replaceInventory(state: RootState, inventory: InventoryState) {
        state.inventory = inventory
      },
      setLocale(state: RootState, value: unknown) {
        const locale = parseLocale(value)
        if (locale) state.preferences.locale = locale
      },
      patchPreferences(state: RootState, patch: Partial<PreferencesState>) {
        const locale = parseLocale(patch.locale)
        const productType = parseProductType(patch.productType)
        if (locale) state.preferences.locale = locale
        if (productType) state.preferences.productType = productType
      },
    },
  })
}
