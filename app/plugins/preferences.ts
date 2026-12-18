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
    // Do not reconcile client cookie/storage before hydration finishes.
    if (import.meta.client)
      nuxtApp.hook('app:mounted', () => preferences.restore())
    return { provide: { preferences } }
  },
})
