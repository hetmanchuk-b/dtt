<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import {
  createOrderDetailController,
  createOrderDetailState,
} from '~/inventory/order-detail'
import { withSessionDeadline } from '~/session/deadline'
import { useAppI18n } from '~/composables/useAppI18n'
import InventoryContent from './InventoryContent.vue'
import OrderList from './OrderList.vue'
import OrderDetails from './OrderDetails.vue'

const { $store, $inventory, $session } = useNuxtApp()
const { message } = useAppI18n()
const request = useRequestFetch()
const inventory = computed(() => $store.state.inventory)
const orders = computed(() => inventory.value.orders)
const detail = ref(createOrderDetailState())
const selectedTitle = ref('')
const notice = ref(false)
const heading = useTemplateRef('heading')
const list = useTemplateRef('list')
const panel = useTemplateRef('panel')
const panelId = `order-details-${useId()}`
let alive = true
function clear() {
  controller.clear()
  selectedTitle.value = ''
}
async function close() {
  const id = detail.value.id
  clear()
  await nextTick()
  if (alive && (id === null || !list.value?.focusOrder(id)))
    heading.value?.focus()
}
const controller = createOrderDetailController({
  authenticated: () => $store.state.session.status === 'authenticated',
  replace: (state) => {
    detail.value = state
  },
  unauthenticated: () => $session.unauthenticated(),
  missing: () => {
    notice.value = true
    if (panel.value?.containsFocus()) heading.value?.focus()
    void $inventory.load('orders')
  },
  send: async (id, signal) => {
    const response = await withSessionDeadline(signal, (signal) =>
      request.raw<unknown>(`/api/orders/${id}`, {
        signal,
        credentials: 'same-origin',
        cache: 'no-store',
        ignoreResponseError: true,
        retry: 0,
      }),
    )
    return { status: response.status, body: response._data }
  },
})
async function select(id: number) {
  notice.value = false
  selectedTitle.value =
    orders.value.find((order) => order.id === id)?.title ?? ''
  void controller.load(id)
  await nextTick()
  if (alive && detail.value.id === id) panel.value?.focus()
}
const stopInvalidation = $session.onInvalidated(clear)
watch(
  inventory,
  (value) => {
    if (value.resource !== null && value.resource !== 'orders') {
      clear()
      return
    }
    if (value.status !== 'ready') {
      if (list.value?.containsFocus()) heading.value?.focus()
      controller.pause()
      return
    }
    const id = detail.value.id
    if (id === null) return
    const selected = value.orders.find((order) => order.id === id)
    if (!selected) {
      if (panel.value?.containsFocus()) heading.value?.focus()
      clear()
      notice.value = true
    } else {
      selectedTitle.value = selected.title
      void controller.load(id)
    }
  },
  { flush: 'sync' },
)
onBeforeUnmount(() => {
  alive = false
  stopInvalidation()
  controller.dispose()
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
      {{ message('ORDER_REMOVED') }}
    </p>
    <div
      class="orders-workspace"
      :class="{ 'has-selection': detail.id !== null }"
    >
      <InventoryContent resource="orders">
        <p v-if="orders.length === 0" role="status">
          {{ message('EMPTY_ORDERS') }}
        </p>
        <OrderList
          v-else
          ref="list"
          :orders="orders"
          :selected-id="detail.id"
          :panel-id="panelId"
          @select="select"
        />
      </InventoryContent>
      <OrderDetails
        v-if="detail.id !== null"
        ref="panel"
        :state="detail"
        :title="selectedTitle"
        :panel-id="panelId"
        @close="close"
        @retry="detail.id !== null && controller.load(detail.id)"
      />
    </div>
  </section>
</template>

<style scoped>
.orders-title {
  margin-block-end: 3rem;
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
