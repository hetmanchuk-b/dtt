import { createInventoryController } from '~/inventory/controller'
import { createInventoryWake } from '~/inventory/wake'
import { inventoryResource } from '~/inventory/state'
import { withSessionDeadline } from '~/session/deadline'

export default defineNuxtPlugin({
  name: 'inventory',
  dependsOn: ['session'],
  setup(nuxtApp) {
    const store = nuxtApp.$store
    const request = useRequestFetch()
    const inventory = createInventoryController({
      state: () => store.state.inventory,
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
        const reload = createInventoryWake({
          visible: () => document.visibilityState !== 'hidden',
          refreshSession: () => nuxtApp.$session.refresh(),
          resource: () => {
            // Middleware may be loading a destination while the router still
            // exposes the old page. Never replace it with the old resource.
            const current = inventoryResource(router.currentRoute.value.path)
            return current ? (store.state.inventory.resource ?? current) : null
          },
          invalidate: () => inventory.invalidate(),
          load: (resource) => inventory.load(resource),
        })
        const wake = () => {
          void reload.run().catch(() => {
            /* Controllers report recoverable failures. */
          })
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
          reload.dispose()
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
