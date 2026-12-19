<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import {
  createDemoResetController,
  createDemoResetState,
} from '~/inventory/demo-reset'
import { withSessionDeadline } from '~/session/deadline'
import { useAppI18n } from '~/composables/useAppI18n'
import DemoResetDialog from './DemoResetDialog.vue'
import {
  onBeforeRouteLeave,
  useRouter,
  type RouteLocationNormalized,
} from 'vue-router'
const { $store, $inventory, $session } = useNuxtApp()
const request = useRequestFetch()
const { message } = useAppI18n()
const state = ref(createDemoResetState())
const router = useRouter()
const leaving = ref(false)
let destination: RouteLocationNormalized | undefined
const heading = useTemplateRef('heading')
const opener = useTemplateRef('opener')
const read = useTemplateRef('read')
let alive = true
const busy = computed(
  () =>
    leaving.value ||
    state.value.status === 'submitting' ||
    state.value.refresh === 'pending',
)
const notice = computed(() => {
  if (state.value.status === 'submitting') return 'RESET_PENDING'
  if (state.value.outcome === 'unknown') {
    if (state.value.refresh === 'pending') return 'RESET_CHECKING'
    if (state.value.refresh === 'ready') return 'RESET_CHECKED_UNKNOWN'
    return state.value.refresh === 'error'
      ? 'RESET_UNKNOWN_REFRESH_FAILED'
      : 'RESET_UNCERTAIN'
  }
  if (state.value.outcome !== 'restored') return null
  if (state.value.refresh === 'pending') return 'RESET_REFRESHING'
  return state.value.refresh === 'error'
    ? 'RESET_REFRESH_FAILED'
    : 'RESET_SUCCEEDED'
})
const controller = createDemoResetController({
  authenticated: () => $store.state.session.status === 'authenticated',
  available: () => !leaving.value,
  context: () => $session.contextVersion(),
  replace: (value) => {
    state.value = value
  },
  unauthenticated: () => $session.unauthenticated(),
  invalidate: () => $inventory.clear(),
  read: () => $inventory.load('products'),
  send: async (signal) => {
    const response = await withSessionDeadline(signal, (signal) =>
      request.raw<unknown>('/api/demo/reset', {
        method: 'POST',
        body: { confirm: true },
        signal,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'X-Inventory-Request': '1' },
        ignoreResponseError: true,
        retry: 0,
      }),
    )
    return { status: response.status, body: response._data }
  },
})
function open() {
  opener.value?.focus()
  controller.open()
}
function refresh() {
  if (read.value === document.activeElement) heading.value?.focus()
  void controller.refresh()
}
async function closed() {
  await nextTick()
  if (
    alive &&
    $store.state.session.status === 'authenticated' &&
    (!opener.value?.isConnected || opener.value.disabled)
  )
    heading.value?.focus()
}
// Route middleware may wait for its GET before unmounting this component.
// Revoke mutation intent before that wait, not only in onBeforeUnmount.
onBeforeRouteLeave((to) => {
  destination = to
  leaving.value = true
  controller.clear()
})
const stopNavigation = router.afterEach((to, _from, failure) => {
  // Do not unlock for an older cancelled navigation while a newer one is pending.
  if (to !== destination) return
  destination = undefined
  if (!failure || !alive) return
  leaving.value = false
  // A cancelled destination may already have replaced the shared read resource.
  if (
    router.currentRoute.value.name === 'overview' &&
    $store.state.session.status === 'authenticated'
  )
    void $inventory.load('products', { preserve: true })
})
const stopInvalidation = $session.onInvalidated(controller.clear)
watch(
  () => $store.state.session.expiresAt,
  (value, previous) => {
    if (previous && value !== previous) controller.clear()
  },
  { flush: 'sync' },
)
onBeforeUnmount(() => {
  alive = false
  stopInvalidation()
  stopNavigation()
  controller.dispose()
})
</script>

<template>
  <section
    class="reset-card border rounded bg-white p-3 mb-4"
    data-testid="demo-reset"
    :data-reset-outcome="state.outcome ?? 'none'"
    :data-reset-refresh="state.refresh"
  >
    <h2 ref="heading" class="h5" tabindex="-1">
      {{ message('DEMO_DATA_TITLE') }}
    </h2>
    <button
      ref="opener"
      type="button"
      class="btn btn-outline-danger"
      :disabled="busy"
      data-testid="open-demo-reset"
      @click="open"
    >
      {{ message('RESTORE_DEMO_DATA') }}
    </button>
    <div v-if="notice" class="alert alert-info mt-3 mb-0">
      <p role="status" data-testid="reset-notice" class="mb-0">
        {{ message(notice) }}
      </p>
      <button
        v-if="
          !state.open &&
          state.outcome &&
          state.refresh !== 'pending' &&
          (state.outcome === 'unknown' || state.refresh === 'error')
        "
        ref="read"
        type="button"
        class="btn btn-outline-secondary mt-2"
        data-testid="reset-refresh"
        @click="refresh"
      >
        {{ message('RESET_READ_CURRENT') }}
      </button>
    </div>
    <DemoResetDialog
      :state="state"
      @cancel="controller.cancel"
      @confirm="controller.submit"
      @refresh="controller.refresh"
      @closed="closed"
    />
  </section>
</template>

<style scoped>
.reset-card {
  max-inline-size: 55rem;
  min-inline-size: 0;
}
</style>
