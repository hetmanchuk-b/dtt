<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import {
  createOrderDetailController,
  createOrderDetailState,
  type InitialOrderSelection,
} from '~/inventory/order-detail'
import {
  createOrderDeletionController,
  createOrderDeletionState,
} from '~/inventory/order-deletion'
import { withSessionDeadline } from '~/session/deadline'
import { selectedOrderId, withoutOrder } from '~/inventory/order-selection'
import { useAppI18n } from '~/composables/useAppI18n'
import { useInventoryView } from '~/composables/useInventoryView'
import InventoryContent from './InventoryContent.vue'
import OrderList from './OrderList.vue'
import OrderDetails from './OrderDetails.vue'
import OrderDeleteDialog from './OrderDeleteDialog.vue'
import ProductDeletion from './ProductDeletion.vue'

const props = defineProps<{ initialSelection?: InitialOrderSelection }>()
const route = useRoute()
const router = useRouter()
const { $store, $inventory, $session } = useNuxtApp()
const { message } = useAppI18n()
const request = useRequestFetch()
const { inventory, leaving } = useInventoryView()
const orders = computed(() => inventory.value.orders)
const detail = ref(props.initialSelection?.state ?? createOrderDetailState())
const deletion = ref(createOrderDeletionState())
const selectedTitle = ref('')
const notice = ref<string | null>(
  props.initialSelection?.missing ? 'ORDER_REMOVED' : null,
)
const refreshError = ref(false)
const refreshing = ref(false)
const heading = useTemplateRef('heading')
const list = useTemplateRef('list')
const panel = useTemplateRef('panel')
const refreshRetry = useTemplateRef('refreshRetry')
const productDeletion = useTemplateRef('productDeletion')
const panelId = `order-details-${useId()}`
let alive = true
let reconcileVersion = 0
let restoreFocus = false
let opener: HTMLElement | null = null
let returnId: number | null = null
async function send(id: number, method: 'GET' | 'DELETE', signal: AbortSignal) {
  const response = await withSessionDeadline(signal, (signal) =>
    request.raw<unknown>(`/api/orders/${id}`, {
      method,
      signal,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: method === 'DELETE' ? { 'X-Inventory-Request': '1' } : undefined,
      ignoreResponseError: true,
      retry: 0,
    }),
  )
  return { status: response.status, body: response._data }
}
function clearDetails() {
  controller.clear()
  selectedTitle.value = ''
}
function clear() {
  restoreFocus = false
  reconcileVersion++
  refreshing.value = false
  refreshError.value = false
  clearDetails()
  removal.clear()
}
async function close() {
  if (leaving.value) return
  await router.push(withoutOrder(route))
}
function removeSelection(id: number) {
  if (!leaving.value && selectedOrderId(route.query.order) === id)
    void router.replace(withoutOrder(route))
}
const controller = createOrderDetailController({
  initial: detail.value,
  authenticated: () => $store.state.session.status === 'authenticated',
  replace: (state) => {
    if (alive) detail.value = state
  },
  unauthenticated: () => $session.unauthenticated(),
  missing: (id) => {
    if (leaving.value) return
    notice.value = 'ORDER_REMOVED'
    if (panel.value?.containsFocus()) heading.value?.focus()
    removeSelection(id)
    void $inventory.load('orders')
  },
  send: (id, signal) => send(id, 'GET', signal),
})
async function reconcile() {
  if (leaving.value) return false
  if (refreshRetry.value && refreshRetry.value === document.activeElement)
    heading.value?.focus()
  const version = ++reconcileVersion
  refreshing.value = true
  refreshError.value = false
  const success = await $inventory.load('orders', { preserve: true })
  if (
    alive &&
    version === reconcileVersion &&
    $store.state.session.status === 'authenticated'
  ) {
    refreshing.value = false
    refreshError.value = !success
  }
  return success
}
const removal = createOrderDeletionController({
  authenticated: () => $store.state.session.status === 'authenticated',
  context: () => $session.contextVersion(),
  replace: (state) => {
    if (alive) deletion.value = state
  },
  unauthenticated: () => $session.unauthenticated(),
  reconcile,
  removed: (id, outcome) => {
    notice.value = outcome === 'deleted' ? 'ORDER_DELETED' : 'ORDER_REMOVED'
    if (detail.value.id === id) {
      clearDetails()
      removeSelection(id)
    }
    $inventory.removeOrder(id)
    void reconcile()
  },
  send,
})
async function select(id: number) {
  if (leaving.value) return
  if (selectedOrderId(route.query.order) === id) {
    panel.value?.focus()
    return
  }
  await router.push({
    path: route.path,
    query: { ...route.query, order: String(id) },
    hash: route.hash,
  })
}
async function syncSelection(initial = false) {
  if (leaving.value || $store.state.session.status !== 'authenticated') return
  const id = selectedOrderId(route.query.order)
  const previous = detail.value.id
  if (id === null) {
    clearDetails()
    if (Object.hasOwn(route.query, 'order'))
      void router.replace(withoutOrder(route))
    await nextTick()
    if (alive && previous !== null && !list.value?.focusOrder(previous))
      heading.value?.focus()
    return
  }
  if (initial && props.initialSelection?.missing) {
    removeSelection(id)
    return
  }
  notice.value = null
  selectedTitle.value =
    orders.value.find((order) => order.id === id)?.title ?? ''
  if (!initial || detail.value.id !== id) void controller.load(id)
  await nextTick()
  if (
    alive &&
    !leaving.value &&
    selectedOrderId(route.query.order) === id &&
    detail.value.id === id
  )
    panel.value?.focus()
}
let mounted = false
watch(
  () => route.query.order,
  () => {
    if (mounted) void syncSelection()
  },
  { flush: 'sync' },
)
onMounted(() => {
  mounted = true
  void syncSelection(true)
})
function openDelete(id: number, event: MouseEvent) {
  if (leaving.value) return
  notice.value = null
  restoreFocus = true
  returnId = id
  opener = event.currentTarget as HTMLElement
  opener.focus()
  void removal.open(
    id,
    orders.value.find((order) => order.id === id)?.title ?? '',
  )
}
function cancelDelete() {
  if (deletion.value.status !== 'submitting') removal.clear()
}
async function dialogClosed() {
  await nextTick()
  // Native dialog restores its invoker. Repair only if refresh/deletion removed it.
  if (
    alive &&
    restoreFocus &&
    !opener?.isConnected &&
    $store.state.session.status === 'authenticated'
  ) {
    if (returnId === null || !list.value?.focusDelete(returnId))
      heading.value?.focus()
  }
}
const stopInvalidation = $session.onInvalidated(clear)
watch(
  leaving,
  (value) => {
    if (value) {
      reconcileVersion++
      refreshing.value = false
      controller.invalidate()
      removal.clear()
    } else if (detail.value.id !== null && inventory.value.status === 'ready') {
      if (inventory.value.activity?.status === 'error') controller.pause(true)
      else if (!inventory.value.activity)
        void controller.load(detail.value.id, { preserve: true })
    }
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
  inventory,
  (value) => {
    if (leaving.value) return
    if (value.activity?.status === 'pending') {
      controller.invalidate()
      removal.pause()
      return
    }
    if (value.activity?.status === 'error') {
      controller.pause(true)
      removal.unavailable()
      return
    }
    if (value.resource !== null && value.resource !== 'orders') {
      clear()
      return
    }
    if (value.status !== 'ready') {
      if (list.value?.containsFocus()) heading.value?.focus()
      controller.pause(value.status === 'error')
      if (value.status === 'error') removal.unavailable()
      else removal.pause()
      return
    }
    if (!refreshing.value) refreshError.value = false
    if (deletion.value.id !== null)
      removal.revalidate(
        value.orders.some((order) => order.id === deletion.value.id),
      )
    const id = detail.value.id
    if (id === null) return
    const selected = value.orders.find((order) => order.id === id)
    if (!selected) {
      if (panel.value?.containsFocus()) heading.value?.focus()
      clearDetails()
      removeSelection(id)
      notice.value = 'ORDER_REMOVED'
    } else {
      selectedTitle.value = selected.title
      void controller.load(id, { preserve: true })
    }
  },
  { flush: 'sync' },
)
onBeforeUnmount(() => {
  alive = false
  restoreFocus = false
  reconcileVersion++
  stopInvalidation()
  controller.dispose()
  removal.dispose()
})
defineExpose({ clear })
</script>

<template>
  <section data-testid="protected-orders">
    <h1 ref="heading" class="orders-title h3" tabindex="-1">
      {{ message('ORDERS_TITLE') }}
      <span
        v-if="inventory.resource === 'orders' && inventory.status === 'ready'"
        >/ {{ orders.length }}</span
      >
    </h1>
    <p v-if="notice" class="alert alert-info" role="status">
      {{ message(notice) }}
    </p>
    <div v-if="refreshError" class="alert alert-warning">
      <p role="alert">{{ message('DELETE_RECONCILE_FAILED') }}</p>
      <button
        ref="refreshRetry"
        type="button"
        class="btn btn-outline-secondary"
        @click="reconcile"
      >
        {{ message('RETRY_INVENTORY') }}
      </button>
    </div>
    <ProductDeletion
      ref="productDeletion"
      resource="orders"
      :disabled="leaving"
      @removed="(product) => controller.removeProduct(product.id)"
      @restore-focus="panel ? panel.focus() : heading?.focus()"
    />
    <div
      class="orders-workspace"
      :class="{ 'has-selection': detail.id !== null }"
    >
      <InventoryContent
        resource="orders"
        :state="inventory"
        :refresh-error-handled="refreshError"
      >
        <p v-if="orders.length === 0" role="status">
          {{ message('EMPTY_ORDERS') }}
        </p>
        <OrderList
          v-else
          ref="list"
          :orders="orders"
          :disabled="leaving"
          :selected-id="detail.id"
          :panel-id="panelId"
          @select="select"
          @remove="openDelete"
        />
      </InventoryContent>
      <OrderDetails
        v-if="detail.id !== null"
        ref="panel"
        :state="detail"
        :disabled="leaving"
        :title="selectedTitle"
        :panel-id="panelId"
        @remove-product="
          (product, event) => productDeletion?.open(product, event)
        "
        @close="close"
        @retry="!leaving && detail.id !== null && controller.load(detail.id)"
      />
    </div>
    <OrderDeleteDialog
      :state="deletion"
      @cancel="cancelDelete"
      @confirm="removal.submit"
      @retry="removal.retry"
      @closed="dialogClosed"
    />
  </section>
</template>

<style scoped>
.orders-title {
  margin-block-end: 1.5rem;
  font-weight: 700;
  color: #34454e;
}
.orders-workspace {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}
@media (min-width: 64rem) {
  .has-selection {
    grid-template-columns: minmax(18rem, 1fr) minmax(0, 2fr);
  }
}
</style>
