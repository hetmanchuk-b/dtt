import { computed, onBeforeUnmount, onUnmounted, shallowRef, watch } from 'vue'
import {
  onBeforeRouteLeave,
  useRouter,
  type RouteLocationNormalized,
} from 'vue-router'
import { inventorySnapshot, type InventoryState } from '~/inventory/state'

// A temporary outgoing presentation, not a cache for a later route visit.
// Nuxt's out-in transition keeps that subtree mounted after router confirmation.
export function useInventoryView() {
  const { $store, $session } = useNuxtApp()
  const frozen = shallowRef<InventoryState>()
  const leaving = shallowRef(false)
  let destination: RouteLocationNormalized | undefined
  onBeforeRouteLeave((to) => {
    const snapshot = frozen.value ?? inventorySnapshot($store.state.inventory)
    destination = to
    leaving.value = true
    frozen.value = snapshot
  })
  const stopNavigation = useRouter().afterEach((to, _from, failure) => {
    if (to !== destination || !failure) return
    destination = undefined
    frozen.value = undefined
    leaving.value = false
  })
  const clear = () => {
    frozen.value = undefined
  }
  const stopInvalidation = $session.onInvalidated(clear)
  watch(
    () =>
      [$store.state.session.status, $store.state.session.expiresAt] as const,
    ([status, expiry], [, previousExpiry]) => {
      if (
        status !== 'authenticated' ||
        (previousExpiry && expiry !== previousExpiry)
      )
        clear()
    },
    { flush: 'sync' },
  )
  onBeforeUnmount(() => {
    stopNavigation()
    stopInvalidation()
  })
  // Do not mutate the outgoing presentation while its leave effect is active.
  onUnmounted(clear)
  const inventory = computed(() =>
    frozen.value
      ? { ...frozen.value, activity: $store.state.inventory.activity }
      : $store.state.inventory,
  )
  return { inventory, leaving }
}
