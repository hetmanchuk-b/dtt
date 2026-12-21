import { createSessionController } from '~/session/controller'
import { createBrowserSession } from '~/session/browser'
import { withSessionDeadline } from '~/session/deadline'
import { loginForOrders, ordersAfterLogin } from '~/inventory/order-selection'

export default defineNuxtPlugin({
  name: 'session',
  dependsOn: ['vuex'],
  setup(nuxtApp) {
    const store = nuxtApp.$store
    const request = useRequestFetch()
    const session = createSessionController({
      state: () => store.state.session,
      patch: (patch) => store.commit('patchSession', patch),
      clearProtected: (notice) => store.commit('clearProtectedState', notice),
      send: async (path, options) => {
        const response = await withSessionDeadline(options.signal, (signal) =>
          request.raw<unknown>(path, {
            method: options.method,
            body: options.body as Record<string, unknown> | undefined,
            signal,
            headers:
              options.method === 'POST'
                ? { 'X-Inventory-Request': '1' }
                : undefined,
            credentials: 'same-origin',
            cache: 'no-store',
            ignoreResponseError: true,
            retry: 0,
          }),
        )
        return { status: response.status, body: response._data }
      },
    })
    if (import.meta.client) {
      let stopWatch: (() => void) | undefined
      nuxtApp.hook('app:mounted', () => {
        const router = useRouter()
        stopWatch = watch(
          () => [store.state.session.status, router.currentRoute.value.path],
          () => {
            const route = router.currentRoute.value
            if (
              store.state.session.status === 'anonymous' &&
              route.meta.requiresAuth === true
            )
              void navigateTo(
                store.state.session.notice === 'SIGNED_OUT'
                  ? '/login'
                  : loginForOrders(route),
                { replace: true },
              )
            if (
              store.state.session.status === 'authenticated' &&
              route.name === 'login'
            )
              void navigateTo(ordersAfterLogin(route.query), { replace: true })
          },
        )
        session.start(createBrowserSession(window, navigator))
      })
      const dispose = () => {
        stopWatch?.()
        session.dispose()
      }
      nuxtApp.vueApp.onUnmount(dispose)
      if (import.meta.hot) import.meta.hot.dispose(dispose)
    }
    return { provide: { session } }
  },
})
