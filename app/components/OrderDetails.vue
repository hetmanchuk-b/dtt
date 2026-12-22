<script setup lang="ts">
import { useTemplateRef, watch } from 'vue'
import { placeholderPhoto } from '../../shared/product-photo.mjs'
import type { OrderDetail, OrderDetailState } from '~/inventory/order-detail'
import { useAppI18n } from '~/composables/useAppI18n'
import OrderDates from './OrderDates.vue'
import ProductCondition from './ProductCondition.vue'
import ProductDeleteButton from './ProductDeleteButton.vue'
import type { InventoryProduct } from '~/inventory/state'
const props = defineProps<{
  state: OrderDetailState
  title: string
  panelId: string
  disabled?: boolean
  creationDisabled?: boolean
  modal?: boolean
}>()
const emit = defineEmits<{
  close: []
  retry: []
  create: [order: OrderDetail, event: MouseEvent]
  removeProduct: [product: InventoryProduct, event: MouseEvent]
}>()
const { message } = useAppI18n()
const panel = useTemplateRef('panel')
const heading = useTemplateRef('heading')
const retry = useTemplateRef('retry')
watch(
  () => [props.state.status, props.state.refreshFailed],
  () => {
    // Preserve reads can remove the creation warning while status stays ready.
    // Repair focus before either Retry branch disappears.
    if (retry.value && retry.value === document.activeElement)
      heading.value?.focus()
  },
)
defineExpose({
  focus: () => heading.value?.focus(),
  containsFocus: () => Boolean(panel.value?.contains(document.activeElement)),
})
</script>

<template>
  <section
    :id="panelId"
    ref="panel"
    class="order-details border rounded bg-white"
    :role="modal ? 'dialog' : undefined"
    :aria-modal="modal ? 'true' : undefined"
    :aria-labelledby="`${panelId}-title`"
    :aria-busy="state.status === 'pending' || state.status === 'idle'"
    data-testid="order-details"
    @keydown.esc.stop.prevent="!disabled && emit('close')"
  >
    <header class="details-header">
      <h2 :id="`${panelId}-title`" ref="heading" class="h5 mb-0" tabindex="-1">
        {{ state.order?.title ?? title }}
      </h2>
      <button
        type="button"
        class="close-details btn btn-outline-secondary"
        :disabled="disabled"
        :aria-label="message('CLOSE_ORDER_DETAILS')"
        @click="emit('close')"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3.5 3.5l9 9M12.5 3.5l-9 9"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </header>
    <div v-if="state.status === 'error'" class="p-4">
      <p role="alert">{{ message('ORDER_DETAILS_UNAVAILABLE') }}</p>
      <button
        ref="retry"
        :disabled="disabled"
        type="button"
        class="btn btn-outline-secondary"
        @click="emit('retry')"
      >
        {{ message('RETRY_INVENTORY') }}
      </button>
    </div>
    <template v-else-if="state.order">
      <div class="px-4 pb-3">
        <button
          type="button"
          class="btn btn-outline-success"
          :disabled="disabled || creationDisabled"
          data-testid="add-product"
          @click="(event) => state.order && emit('create', state.order, event)"
        >
          <span aria-hidden="true">+ </span>{{ message('ADD_PRODUCT') }}
        </button>
      </div>
      <div
        v-if="state.refreshFailed"
        class="alert alert-warning mx-4"
        data-testid="product-create-detail-warning"
      >
        <p role="alert">
          {{ message('PRODUCT_CREATE_DETAIL_REFRESH_FAILED') }}
        </p>
        <button
          ref="retry"
          type="button"
          class="btn btn-outline-secondary"
          :disabled="disabled"
          @click="emit('retry')"
        >
          {{ message('RETRY_INVENTORY') }}
        </button>
      </div>
      <div class="detail-summary px-4 pb-3">
        <span
          >{{ message('PRODUCT_COUNT_LABEL') }}:
          {{ state.order.productCount }}</span
        >
        <OrderDates :date="state.order.date" />
        <span
          >{{ state.order.totals.USD }} USD ·
          {{ state.order.totals.UAH }} UAH</span
        >
      </div>
      <p
        v-if="state.order.products.length === 0"
        class="px-4 pb-3"
        role="status"
      >
        {{ message('EMPTY_ORDER_PRODUCTS') }}
      </p>
      <ul v-else class="detail-products list-unstyled mb-0" role="list">
        <li
          v-for="product in state.order.products"
          :key="product.id"
          class="detail-product"
          :data-detail-product-id="product.id"
        >
          <img :src="placeholderPhoto" width="48" height="40" alt="" />
          <div>
            <h3 class="h6 mb-1">{{ product.title }}</h3>
            <div class="product-metadata">
              <span class="serial-number">SN-{{ product.serialNumber }}</span>
              <ProductCondition :is-new="product.isNew" />
            </div>
          </div>
          <span class="product-type">{{ product.type }}</span>
          <ProductDeleteButton
            :product="product"
            :disabled="disabled"
            @remove="(product, event) => emit('removeProduct', product, event)"
          />
        </li>
      </ul>
    </template>
    <p v-else class="p-4" role="status">{{ message('LOADING_INVENTORY') }}</p>
  </section>
</template>

<style scoped>
.order-details {
  min-inline-size: 0;
  align-self: start;
  color: #34454e;
}
.details-header {
  display: flex;
  align-items: start;
  justify-content: space-between;
  gap: 1rem;
  padding: 1.5rem;
}
.details-header h2 {
  overflow-wrap: anywhere;
  line-height: 1.5;
}
.close-details {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 2.5rem;
  block-size: 2.5rem;
  padding: 0;
  border-radius: 50%;
}
.detail-summary {
  display: grid;
  gap: 0.5rem;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}
.detail-product {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 1rem;
  padding: 1rem 1.5rem;
  border-block-start: 1px solid #e1e7ea;
}
.detail-product h3 {
  overflow-wrap: anywhere;
  line-height: 1.5;
}
.product-metadata {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.375rem 0.75rem;
}
.serial-number {
  overflow-wrap: anywhere;
}
.serial-number,
.product-type {
  font-size: 0.875rem;
  color: #617783;
}
@media (max-width: 39.99rem) {
  .detail-product {
    grid-template-columns: auto minmax(0, 1fr) auto;
  }
  .product-type {
    grid-column: 2;
  }
  .product-delete {
    grid-column: 3;
    grid-row: 1 / span 2;
  }
}
</style>
