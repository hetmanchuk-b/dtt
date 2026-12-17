import { createAppStore } from '~/store'
import type { RootState } from '~/store'

declare module '#app' {
  interface NuxtPayload {
    vuex: RootState
  }
}

export default defineNuxtPlugin((nuxtApp) => {
  const store = createAppStore()

  nuxtApp.vueApp.use(store)

  useHydration(
    'vuex',
    () => ({
      preferences: {
        ...store.state.preferences,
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
})
