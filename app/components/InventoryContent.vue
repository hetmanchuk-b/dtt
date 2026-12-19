<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { InventoryResource, InventoryState } from '~/inventory/state'
import { useAppI18n } from '~/composables/useAppI18n'
const { message } = useAppI18n()
const props = defineProps<{
  resource: InventoryResource
  state?: InventoryState
  refreshErrorHandled?: boolean
}>()
const { $store, $inventory } = useNuxtApp()
const inventory = computed(() => props.state ?? $store.state.inventory)
const ready = computed(
  () =>
    inventory.value.resource === props.resource &&
    inventory.value.status === 'ready',
)
const activity = computed(() =>
  ready.value ? inventory.value.activity : undefined,
)
const initialError = computed(() => inventory.value.status === 'error')
const refreshError = computed(
  () => activity.value?.status === 'error' && !props.refreshErrorHandled,
)
const content = ref<HTMLElement>()
const retryButton = ref<HTMLButtonElement>()
const delayedPending = ref(false)
let pendingTimer: ReturnType<typeof setTimeout> | undefined

function clearPendingTimer() {
  clearTimeout(pendingTimer)
  pendingTimer = undefined
  delayedPending.value = false
}
onMounted(() => {
  watch(
    () => activity.value?.status === 'pending',
    (pending) => {
      clearPendingTimer()
      if (pending) {
        pendingTimer = setTimeout(() => {
          pendingTimer = undefined
          delayedPending.value = true
        }, 200)
      }
    },
    { immediate: true },
  )
})
onBeforeUnmount(clearPendingTimer)

function moveRetryFocus() {
  const button = retryButton.value
  if (button && button.ownerDocument.activeElement === button) {
    content.value?.focus({ preventScroll: true })
  }
}
watch(
  [initialError, refreshError],
  ([initial, refresh], [wasInitial, wasRefresh]) => {
    if ((wasInitial && !initial) || (wasRefresh && !refresh)) moveRetryFocus()
  },
)
function retry() {
  moveRetryFocus()
  return ready.value
    ? $inventory.load(props.resource, { preserve: true })
    : $inventory.load(props.resource)
}
</script>

<template>
  <div
    ref="content"
    :aria-busy="
      inventory.status === 'pending' || activity?.status === 'pending'
    "
    tabindex="-1"
    class="inventory-content"
  >
    <div
      v-if="ready"
      class="inventory-update-feedback small text-body-secondary"
    >
      <p
        v-if="delayedPending && activity?.status === 'pending'"
        role="status"
        class="inventory-update-status mb-0"
      >
        {{
          message(
            activity.navigation ? 'NAVIGATING_INVENTORY' : 'UPDATING_INVENTORY',
          )
        }}
      </p>
    </div>
    <div v-if="refreshError" class="alert alert-warning mb-3">
      <p role="status">{{ message('INVENTORY_REFRESH_FAILED') }}</p>
      <button
        ref="retryButton"
        type="button"
        class="btn btn-outline-dark"
        @click="retry"
      >
        {{ message('RETRY_INVENTORY') }}
      </button>
    </div>
    <div v-if="initialError" class="alert alert-danger">
      <p role="alert">{{ message('INVENTORY_UNAVAILABLE') }}</p>
      <button
        ref="retryButton"
        type="button"
        class="btn btn-outline-danger"
        @click="retry"
      >
        {{ message('RETRY_INVENTORY') }}
      </button>
    </div>
    <div v-else-if="ready" class="inventory-results"><slot /></div>
    <p v-else role="status">{{ message('LOADING_INVENTORY') }}</p>
  </div>
</template>

<style scoped>
.inventory-update-feedback {
  /* Reserve a quiet status line without moving or covering list controls. */
  min-block-size: 1.5rem;
}
@media (prefers-reduced-motion: no-preference) {
  .inventory-results {
    transition:
      opacity 140ms ease-out,
      translate 140ms ease-out;
  }
}
</style>

<style>
/* Top-level starting style; unsupported browsers simply show the final state. */
@media (prefers-reduced-motion: no-preference) {
  @starting-style {
    .inventory-content > .inventory-results {
      opacity: 0;
      translate: 0 0.25rem;
    }
  }
}
</style>
