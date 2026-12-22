<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import {
  createProductDeletionController,
  createProductDeletionState,
} from '~/inventory/product-deletion'
import type {
  InventoryProduct,
  InventoryResource,
  OrderSummary,
} from '~/inventory/state'
import { withSessionDeadline } from '~/session/deadline'
import { useAppI18n } from '~/composables/useAppI18n'
import ProductDeleteDialog from './ProductDeleteDialog.vue'

const props = defineProps<{ resource: InventoryResource; disabled: boolean }>()
const emit = defineEmits<{
  removed: [product: InventoryProduct, order?: OrderSummary]
  restoreFocus: []
}>()
const { $store, $inventory, $session } = useNuxtApp()
const { message } = useAppI18n()
const request = useRequestFetch()
const state = ref(createProductDeletionState())
const notice = ref<string | null>(null)
const refreshError = ref(false)
const refreshRetry = useTemplateRef('refreshRetry')
const noticeElement = useTemplateRef('noticeElement')
let alive = true
let revision = 0
let opener: HTMLElement | null = null
let restore = false
async function reconcile() {
  if (props.disabled) return
  const version = ++revision
  if (refreshRetry.value === document.activeElement)
    noticeElement.value?.focus()
  refreshError.value = false
  const success = await $inventory.load(props.resource, { preserve: true })
  if (
    alive &&
    version === revision &&
    $store.state.session.status === 'authenticated'
  )
    refreshError.value = !success
}
const controller = createProductDeletionController({
  authenticated: () =>
    $store.state.session.status === 'authenticated' && !props.disabled,
  context: () => $session.contextVersion(),
  replace: (value) => {
    if (alive) state.value = value
  },
  unauthenticated: () => $session.unauthenticated(),
  removed: (product, outcome, order) => {
    notice.value = outcome === 'deleted' ? 'PRODUCT_DELETED' : 'PRODUCT_REMOVED'
    emit('removed', product, order)
    $inventory.removeProduct(product.id, order)
    void reconcile()
  },
  send: (id, method, signal) =>
    withSessionDeadline(signal, async (signal) => {
      const response = await request.raw<unknown>(`/api/products/${id}`, {
        method,
        signal,
        credentials: 'same-origin',
        cache: 'no-store',
        headers:
          method === 'DELETE' ? { 'X-Inventory-Request': '1' } : undefined,
        ignoreResponseError: true,
        retry: 0,
      })
      return { status: response.status, body: response._data }
    }),
})
function clear() {
  revision++
  restore = false
  notice.value = null
  refreshError.value = false
  controller.clear()
}
function open(product: InventoryProduct, event: MouseEvent) {
  if (props.disabled) return
  notice.value = null
  restore = true
  opener = event.currentTarget as HTMLElement
  opener.focus()
  void controller.open(product)
}
async function closed() {
  await nextTick()
  if (
    alive &&
    restore &&
    !opener?.isConnected &&
    $store.state.session.status === 'authenticated'
  )
    emit('restoreFocus')
}
const stopInvalidation = $session.onInvalidated(clear)
onBeforeRouteLeave(clear)
onBeforeRouteUpdate(clear)
watch(
  () => props.disabled,
  (value) => {
    if (value) clear()
  },
  { flush: 'sync' },
)
watch(
  () => $store.state.session.expiresAt,
  (value, previous) => {
    if (previous && value !== previous) clear()
  },
  { flush: 'sync' },
)
watch(
  () => $store.state.inventory,
  (value) => {
    if (props.disabled || !state.value.target) return
    if (value.activity?.status === 'pending' || value.status === 'pending')
      controller.pause()
    else if (value.activity?.status === 'error' || value.status === 'error')
      controller.pause(true)
    else if (value.status === 'ready' && value.resource === props.resource)
      controller.revalidate()
  },
  { flush: 'sync' },
)
onBeforeUnmount(() => {
  alive = false
  revision++
  stopInvalidation()
  controller.dispose()
})
defineExpose({ open, clear })
</script>

<template>
  <p
    v-if="notice"
    ref="noticeElement"
    tabindex="-1"
    class="alert alert-info"
    role="status"
    data-testid="product-delete-notice"
  >
    {{ message(notice) }}
  </p>
  <div v-if="refreshError" class="alert alert-warning">
    <p role="alert">{{ message('PRODUCT_DELETE_REFRESH_FAILED') }}</p>
    <button
      ref="refreshRetry"
      type="button"
      class="btn btn-outline-secondary"
      @click="reconcile"
    >
      {{ message('RETRY_INVENTORY') }}
    </button>
  </div>
  <ProductDeleteDialog
    :state="state"
    @cancel="controller.clear"
    @confirm="controller.submit"
    @retry="controller.retry"
    @closed="closed"
  />
</template>
