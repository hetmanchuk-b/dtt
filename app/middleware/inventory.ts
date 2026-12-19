import { inventoryResource } from '~/inventory/state'

export default defineNuxtRouteMiddleware(async (to) => {
  const nuxtApp = useNuxtApp()
  const resource = inventoryResource(to.path)
  if (!resource || nuxtApp.$store.state.session.status !== 'authenticated')
    return
  if (import.meta.client && nuxtApp.isHydrating) return
  await nuxtApp.$inventory.load(
    resource,
    import.meta.client ? { preserve: true, navigation: to } : {},
  )
  if (nuxtApp.$store.state.session.status !== 'authenticated')
    return navigateTo('/login', { replace: true })
  if (import.meta.server && nuxtApp.$store.state.inventory.status === 'error') {
    const event = useRequestEvent()
    if (event) event.node.res.statusCode = 503
  }
})
