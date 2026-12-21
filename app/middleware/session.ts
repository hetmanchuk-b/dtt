import {
  loginForOrders,
  ordersAfterLogin,
  selectedOrderId,
  withoutOrder,
} from '~/inventory/order-selection'

export default defineNuxtRouteMiddleware(async (to) => {
  const nuxtApp = useNuxtApp()
  if (import.meta.server) {
    useResponseHeader('Cache-Control').value = 'private, no-store'
    useResponseHeader('Vary').value = 'Cookie'
  }
  // Reuse the server-validated hydrated state on the initial client render.
  // Every later navigation and browser wake revalidates with the protected API.
  if (
    import.meta.server ||
    !nuxtApp.isHydrating ||
    nuxtApp.$store.state.session.status === 'unknown'
  )
    await nuxtApp.$session.refresh()
  const state = nuxtApp.$store.state.session
  if (to.meta.requiresAuth === true && state.status === 'anonymous')
    return navigateTo(loginForOrders(to), { replace: true })
  if (to.name === 'login' && state.status === 'authenticated')
    return navigateTo(ordersAfterLogin(to.query), { replace: true })
  if (
    to.path === '/orders' &&
    Object.hasOwn(to.query, 'order') &&
    selectedOrderId(to.query.order) === null
  )
    return navigateTo(withoutOrder(to), { replace: true })
  if (import.meta.server && state.status === 'unknown' && state.errorCode) {
    const event = useRequestEvent()
    if (event) event.node.res.statusCode = 503
  }
})
