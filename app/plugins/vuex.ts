import { createAppStore } from '~/store'
import type { RootState } from '~/store'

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
