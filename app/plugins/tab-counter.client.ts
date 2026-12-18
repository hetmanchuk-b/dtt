import { watch } from 'vue'
import { io } from 'socket.io-client'
import { createTabCounterController } from '~/tab-counter/controller'

export default defineNuxtPlugin({
  name: 'tab-counter',
  dependsOn: ['session'],
  setup(nuxtApp) {
    const store = nuxtApp.$store
    const controller = createTabCounterController({
      replace: (state) => store.commit('replaceTabCounter', state),
      // Browser WebSocket includes Origin and the HttpOnly cookie implicitly.
      // Polling GETs can omit Origin, which the server deliberately rejects.
      createSocket: () =>
        io({ autoConnect: false, forceNew: true, transports: ['websocket'] }),
      revalidate: async () => {
        await nuxtApp.$session.refresh()
        return (
          store.state.session.status === 'authenticated' &&
          store.state.session.errorCode === null
        )
      },
    })
    const stopInvalidation = nuxtApp.$session.onInvalidated(controller.clear)
    let stopWatch: (() => void) | undefined
    let disposed = false
    const start = () => {
      if (disposed || stopWatch) return
      const router = useRouter()
      stopWatch = watch(
        () =>
          store.state.session.status === 'authenticated' &&
          router.currentRoute.value.meta.requiresAuth === true
            ? store.state.session.expiresAt
            : null,
        (key) => controller.sync(key),
        { immediate: true, flush: 'sync' },
      )
    }
    nuxtApp.hook('app:mounted', () => {
      // Root mount may precede suspended-route hydration. Keep its SSR unknown
      // placeholder intact until both have finished, as with saved preferences.
      if (nuxtApp.isHydrating)
        nuxtApp.hooks.hookOnce('app:suspense:resolve', start)
      else start()
    })
    const dispose = () => {
      if (disposed) return
      disposed = true
      stopWatch?.()
      stopInvalidation()
      controller.dispose()
    }
    nuxtApp.vueApp.onUnmount(dispose)
    if (import.meta.hot) import.meta.hot.dispose(dispose)
  },
})
