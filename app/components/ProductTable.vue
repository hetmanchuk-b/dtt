<script setup lang="ts">
import { useId, useTemplateRef } from 'vue'
import type { InventoryProduct } from '~/inventory/state'
import { useAppI18n } from '~/composables/useAppI18n'
import { placeholderPhoto } from '../../shared/product-photo.mjs'
import ProductCondition from './ProductCondition.vue'
import ProductDeleteButton from './ProductDeleteButton.vue'
import { orderLocation } from '~/inventory/order-selection'

defineProps<{
  products: InventoryProduct[]
  total: number
  disabled?: boolean
}>()
const emit = defineEmits<{
  remove: [product: InventoryProduct, event: MouseEvent]
}>()
const { message, calendarDate } = useAppI18n()
const id = useId()
const scroll = useTemplateRef('scroll')
defineExpose({
  containsFocus: () => Boolean(scroll.value?.contains(document.activeElement)),
})
</script>

<template>
  <p v-if="products.length === 0" role="status">
    {{ message(total === 0 ? 'EMPTY_PRODUCTS' : 'NO_MATCHING_PRODUCTS') }}
  </p>
  <template v-else>
    <div
      ref="scroll"
      class="product-table-scroll table-responsive"
      role="region"
      tabindex="0"
      :aria-labelledby="`${id}-caption`"
      data-testid="product-table-scroll"
    >
      <table class="product-table table align-middle mb-0">
        <caption :id="`${id}-caption`" class="visually-hidden">
          {{
            message('PRODUCTS_TABLE_LABEL')
          }}
        </caption>
        <colgroup>
          <col class="title-column" />
          <col class="type-column" />
          <col class="condition-column" />
          <col class="warranty-column" />
          <col class="price-column" />
          <col class="order-column" />
          <col class="action-column" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">{{ message('PRODUCT_TITLE_LABEL') }}</th>
            <th scope="col">{{ message('TYPE_LABEL') }}</th>
            <th scope="col">{{ message('CONDITION_LABEL') }}</th>
            <th scope="col">{{ message('WARRANTY_LABEL') }}</th>
            <th scope="col">{{ message('PRICES_LABEL') }}</th>
            <th scope="col">{{ message('ORDER_LABEL') }}</th>
            <th scope="col">
              <span class="visually-hidden">{{
                message('ACTIONS_LABEL')
              }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="product in products"
            :key="product.id"
            :data-product-id="product.id"
            :data-order-id="product.order"
          >
            <th scope="row">
              <div class="product-title">
                <img :src="placeholderPhoto" width="48" height="40" alt="" />
                <div class="product-name">
                  <span data-testid="product-title">{{ product.title }}</span>
                </div>
              </div>
            </th>
            <td>{{ product.type }}</td>
            <td data-testid="product-condition-cell">
              <ProductCondition :is-new="product.isNew" />
            </td>
            <td>
              <div class="warranty-dates">
                <span
                  >{{ message('WARRANTY_START_LABEL') }}
                  <time :datetime="product.guarantee.start">{{
                    calendarDate(product.guarantee.start)
                  }}</time></span
                >
                <span
                  >{{ message('WARRANTY_END_LABEL') }}
                  <time :datetime="product.guarantee.end">{{
                    calendarDate(product.guarantee.end)
                  }}</time></span
                >
              </div>
            </td>
            <td>
              <div class="product-prices">
                <span v-for="price in product.price" :key="price.symbol"
                  >{{ price.value }} {{ price.symbol }}</span
                >
              </div>
            </td>
            <td>
              <NuxtLink :to="orderLocation(product.order)" :prefetch="false">{{
                product.orderTitle
              }}</NuxtLink>
            </td>
            <td>
              <ProductDeleteButton
                :product="product"
                :disabled="disabled"
                @remove="(product, event) => emit('remove', product, event)"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </template>
</template>

<style scoped>
.product-table-scroll {
  max-inline-size: 100%;
  max-block-size: 70dvh;
  overflow: auto;
  border-radius: 0.25rem;
}
.product-table-scroll:focus-visible {
  outline: 2px solid #425d6b;
  outline-offset: 3px;
}
.product-table {
  inline-size: 100%;
  min-inline-size: 82rem;
  table-layout: fixed;
  border-collapse: separate;
  border-spacing: 0 0.5rem;
  --bs-table-color: #425d6b;
  --bs-table-bg: white;
}
.title-column {
  width: 30%;
}
.type-column {
  width: 10%;
}
.condition-column {
  width: 10%;
}
.warranty-column {
  width: 17%;
}
.price-column {
  width: 12%;
}
.order-column {
  width: 15%;
}
.action-column {
  width: 6%;
}
.product-table th,
.product-table td {
  padding: 1rem;
  border-block: 1px solid #d6dfe4;
  overflow-wrap: anywhere;
}
.product-table tr > :first-child {
  border-inline-start: 1px solid #d6dfe4;
  border-start-start-radius: 0.25rem;
  border-end-start-radius: 0.25rem;
}
.product-table tr > :last-child {
  border-inline-end: 1px solid #d6dfe4;
  border-start-end-radius: 0.25rem;
  border-end-end-radius: 0.25rem;
}
.product-table thead {
  position: sticky;
  inset-block-start: 0;
  z-index: 1;
}
.product-table tbody th {
  font-weight: 400;
}
.product-title {
  display: flex;
  align-items: center;
  gap: 1rem;
}
.product-title img {
  flex-shrink: 0;
}
.product-name {
  display: grid;
  justify-items: start;
  gap: 0.375rem;
  min-inline-size: 0;
}
.warranty-dates,
.product-prices {
  display: grid;
  gap: 0.25rem;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}
</style>
