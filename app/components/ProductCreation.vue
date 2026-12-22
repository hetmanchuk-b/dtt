<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'
import {
  createProductCreationController,
  createProductCreationState,
} from '~/inventory/product-creation'
import type { OrderDetail } from '~/inventory/order-detail'
import { withSessionDeadline } from '~/session/deadline'
import { useAppI18n } from '~/composables/useAppI18n'
import ProductCreateDialog from './ProductCreateDialog.vue'
const props = defineProps<{ disabled: boolean; orderId: number | null }>()
const emit = defineEmits<{
  created: [order: OrderDetail]
  missing: [id: number]
  restoreFocus: []
}>()
const { $store, $inventory, $session } = useNuxtApp()
const { message } = useAppI18n()
const request = useRequestFetch()
const state = ref(createProductCreationState())
const notice = ref(false)
const refreshError = ref(false)
const retry = useTemplateRef('retry')
const noticeElement = useTemplateRef('noticeElement')
let alive = true
let revision = 0
let opener: HTMLElement | null = null
let restore = false
async function reconcile() {
  if (props.disabled) return false
  const version = ++revision
  if (retry.value === document.activeElement) noticeElement.value?.focus()
  refreshError.value = false
  const success = await $inventory.load('orders', { preserve: true })
  if (
    alive &&
    version === revision &&
    $store.state.session.status === 'authenticated' &&
    !props.disabled
  )
    refreshError.value = !success
  return success
}
const controller = createProductCreationController({
  authenticated: () =>
    $store.state.session.status === 'authenticated' && !props.disabled,
  context: () => $session.contextVersion(),
  replace: (value) => {
    if (alive) state.value = value
  },
  unauthenticated: () => $session.unauthenticated(),
  missing: (id) => {
    emit('missing', id)
  },
  created: (order) => {
    notice.value = true
    emit('created', order)
    void reconcile()
  },
  refresh: () => {
    $inventory.invalidate()
    return $inventory.load('orders', { preserve: true })
  },
  send: (id, body, signal) =>
    withSessionDeadline(signal, async (signal) => {
      const response = await request.raw<unknown>(
        `/api/orders/${id}/products`,
        {
          method: 'POST',
          body,
          signal,
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'X-Inventory-Request': '1' },
          ignoreResponseError: true,
          retry: 0,
        },
      )
      return { status: response.status, body: response._data }
    }),
})
function clear() {
  revision++
  restore = false
  notice.value = false
  refreshError.value = false
  controller.clear()
}
function open(order: OrderDetail, event: MouseEvent) {
  if (props.disabled || order.id !== props.orderId) return
  notice.value = false
  restore = true
  opener = event.currentTarget as HTMLElement
  opener.focus()
  controller.open(order.id, order.title)
}
watch(
  () => state.value.id,
  async (value, previous) => {
    if (value !== null || previous === null) return
    await nextTick()
    // Native close restores a surviving invoker; repair only if refresh removed it.
    if (
      alive &&
      restore &&
      !opener?.isConnected &&
      !props.disabled &&
      $store.state.session.status === 'authenticated'
    )
      emit('restoreFocus')
  },
)
watch(
  () => props.disabled,
  (value) => {
    if (value) clear()
  },
  { flush: 'sync' },
)
watch(() => props.orderId, clear, { flush: 'sync' })
watch(
  () => $store.state.session.expiresAt,
  (value, previous) => {
    if (previous && value !== previous) clear()
  },
  { flush: 'sync' },
)
const stopInvalidation = $session.onInvalidated(clear)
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
    class="alert alert-info"
    role="status"
    tabindex="-1"
    data-testid="product-create-notice"
  >
    {{ message('PRODUCT_CREATED') }}
  </p>
  <div
    v-if="refreshError"
    class="alert alert-warning"
    data-testid="product-create-refresh-warning"
  >
    <p role="alert">{{ message('PRODUCT_CREATE_REFRESH_FAILED') }}</p>
    <button
      ref="retry"
      type="button"
      class="btn btn-outline-secondary"
      :disabled="disabled"
      @click="reconcile"
    >
      {{ message('RETRY_INVENTORY') }}
    </button>
  </div>
  <ProductCreateDialog
    :state="state"
    @cancel="controller.clear"
    @submit="controller.submit"
    @check="controller.check"
  />
</template>
