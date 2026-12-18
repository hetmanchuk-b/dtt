import { createAppStore } from '~/store'
import type { RootState } from '~/store'
import { inventorySnapshot } from '~/inventory/state'
import { createTabCounterState } from '~/tab-counter/state'

declare module '#app' {
  interface NuxtPayload {
    vuex: RootState
  }
}

export default defineNuxtPlugin({
  name: 'vuex',
  setup(nuxtApp) {
    const store = createAppStore()

    nuxtApp.vueApp.use(store)

    useHydration(
      'vuex',
      () => ({
        inventory: inventorySnapshot(store.state.inventory),
        tabCounter: createTabCounterState(),
        preferences: {
          ...store.state.preferences,
        },
        session: {
          ...store.state.session,
          user: store.state.session.user
            ? { ...store.state.session.user }
            : null,
        },
      }),
      (state) => {
        store.replaceState(state)
      },
    )

    return {
      provide: {
        store,
      },
    }
  },
})
