import { inventoryResource } from '~/inventory/state'
import { loginForOrders, reuseOrdersList } from '~/inventory/order-selection'

export default defineNuxtRouteMiddleware(async (to, from) => {
  const nuxtApp = useNuxtApp()
  const resource = inventoryResource(to.path)
  if (!resource || nuxtApp.$store.state.session.status !== 'authenticated')
    return
  if (import.meta.client && nuxtApp.isHydrating) return
  // Selection-only history changes do not replace the Orders list underneath
  // an in-flight detail read. Page navigation and browser wake still refresh it.
  if (
    import.meta.client &&
    reuseOrdersList(to.path, from.path, nuxtApp.$store.state.inventory)
  )
    return
  await nuxtApp.$inventory.load(
    resource,
    import.meta.client ? { preserve: true, navigation: to } : {},
  )
  if (nuxtApp.$store.state.session.status !== 'authenticated')
    return navigateTo(loginForOrders(to), { replace: true })
  if (import.meta.server && nuxtApp.$store.state.inventory.status === 'error') {
    const event = useRequestEvent()
    if (event) event.node.res.statusCode = 503
  }
})
