import { createPreferencesController } from '~/preferences/controller'
import { localeCookieName, parseLocale } from '~/preferences/state'

export default defineNuxtPlugin({
  name: 'preferences',
  dependsOn: ['vuex'],
  setup(nuxtApp) {
    const store = nuxtApp.$store
    const cookie = useCookie(localeCookieName, {
      path: '/',
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 365,
    })
    if (import.meta.server)
      store.commit('setLocale', parseLocale(cookie.value) ?? 'ru')
    const preferences = createPreferencesController({
      state: () => store.state.preferences,
      patch: (patch) => store.commit('patchPreferences', patch),
      storage: () => window.localStorage,
      cookie: (locale) => {
        cookie.value = locale
      },
    })
    // Root mount can precede a suspended route's hydration. Do not let a saved
    // filter change its SSR rows until both root mount and route hydration finish.
    if (import.meta.client)
      nuxtApp.hook('app:mounted', () => {
        if (nuxtApp.isHydrating)
          nuxtApp.hooks.hookOnce('app:suspense:resolve', () =>
            preferences.restore(),
          )
        else preferences.restore()
      })
    return { provide: { preferences } }
  },
})
