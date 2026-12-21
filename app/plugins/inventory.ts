import { createInventoryController } from '~/inventory/controller'
import { createInventoryWake } from '~/inventory/wake'
import { inventoryResource } from '~/inventory/state'
import { withSessionDeadline } from '~/session/deadline'
import { reuseOrdersList } from '~/inventory/order-selection'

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
        let destination: object | undefined
        // Nuxt's route middleware runs inside its own earlier beforeEach guard.
        // Register a global middleware, before named session/inventory awaits,
        // rather than a later router guard that would run after the GET.
        const stopBeforeNavigation = addRouteMiddleware(
          'inventory-navigation',
          (to, from) => {
            if (nuxtApp.isHydrating) return
            if (reuseOrdersList(to.path, from.path, store.state.inventory))
              return
            const resource = inventoryResource(to.path)
            if (resource) inventory.beginNavigation(to, resource)
            else if (destination) inventory.finishNavigation(destination, false)
            destination = to
          },
          { global: true },
        )
        const stopAfterNavigation = router.afterEach((to, _from, failure) => {
          if (to !== destination) return
          destination = undefined
          const retry = inventory.finishNavigation(to, !failure)
          if (retry && store.state.session.status === 'authenticated')
            void inventory.load(retry, { preserve: true })
        })
        const reload = createInventoryWake({
          visible: () => document.visibilityState !== 'hidden',
          refreshSession: () => nuxtApp.$session.refresh(),
          resource: () => {
            // Middleware may be loading a destination while the router still
            // exposes the old page. Never replace it with the old resource.
            const current = inventoryResource(router.currentRoute.value.path)
            return current ? (inventory.requestedResource() ?? current) : null
          },
          invalidate: () => inventory.invalidate(),
          load: (resource) => inventory.load(resource, { preserve: true }),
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
            if (resource) void inventory.load(resource, { preserve: true })
          },
        )
        stopBrowser = () => {
          reload.dispose()
          stopWatch()
          stopBeforeNavigation()
          stopAfterNavigation()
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
