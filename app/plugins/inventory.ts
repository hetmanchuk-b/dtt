import { createInventoryController } from '~/inventory/controller'
import { inventoryResource } from '~/inventory/state'
import { withSessionDeadline } from '~/session/deadline'

export default defineNuxtPlugin({
  name: 'inventory',
  dependsOn: ['session'],
  setup(nuxtApp) {
    const store = nuxtApp.$store
    const request = useRequestFetch()
    const inventory = createInventoryController({
      authenticated: () => store.state.session.status === 'authenticated',
      replace: (state) => store.commit('replaceInventory', state),
      unauthenticated: () => nuxtApp.$session.unauthenticated(),
      send: async (resource, signal) => {
        const response = await withSessionDeadline(signal, (signal) =>
          request.raw<unknown>(`/api/${resource}`, {
            signal,
            credentials: 'same-origin',
            cache: 'no-store',
            ignoreResponseError: true,
            retry: 0,
          }),
        )
        return { status: response.status, body: response._data }
      },
    })
    const stopInvalidation = nuxtApp.$session.onInvalidated(inventory.clear)
    let stopBrowser: (() => void) | undefined
    if (import.meta.client) {
      nuxtApp.hook('app:mounted', () => {
        const router = useRouter()
        const reload = async () => {
          if (document.visibilityState === 'hidden') return
          await nuxtApp.$session.refresh()
          // Middleware may already be loading the destination while the router
          // still exposes the old page. A wake must not replace it with old data.
          const current = inventoryResource(router.currentRoute.value.path)
          const resource = current
            ? (store.state.inventory.resource ?? current)
            : null
          if (resource) await inventory.load(resource)
        }
        const wake = () => {
          void reload()
        }
        window.addEventListener('focus', wake)
        window.addEventListener('pageshow', wake)
        document.addEventListener('visibilitychange', wake)
        // Initial unknown SSR can recover through the session retry button.
        const stopWatch = watch(
          () => store.state.session.status,
          (status, previous) => {
            if (status !== 'authenticated' || previous === 'authenticated')
              return
            const resource = inventoryResource(router.currentRoute.value.path)
            if (resource) void inventory.load(resource)
          },
        )
        stopBrowser = () => {
          stopWatch()
          window.removeEventListener('focus', wake)
          window.removeEventListener('pageshow', wake)
          document.removeEventListener('visibilitychange', wake)
        }
      })
    }
    const dispose = () => {
      stopBrowser?.()
      stopInvalidation()
      inventory.dispose()
    }
    nuxtApp.vueApp.onUnmount(dispose)
    if (import.meta.hot) import.meta.hot.dispose(dispose)
    return { provide: { inventory } }
  },
})
