<script setup lang="ts">
import { useAppI18n } from '~/composables/useAppI18n'
const { message, calendarDate } = useAppI18n()
definePageMeta({
  layout: 'authenticated',
  middleware: ['session', 'inventory'],
  requiresAuth: true,
})
useHead(() => ({ title: message('PRODUCTS_TITLE') }))
const { $store } = useNuxtApp()
const products = computed(() => $store.state.inventory.products)
</script>

<template>
  <section data-testid="protected-products">
    <h1 class="h3 mb-4">
      {{ message('PRODUCTS_TITLE') }}
      <span v-if="$store.state.inventory.status === 'ready'"
        >/ {{ products.length }}</span
      >
    </h1>
    <InventoryContent resource="products">
      <p v-if="products.length === 0" role="status">
        {{ message('EMPTY_PRODUCTS') }}
      </p>
      <ul v-else class="list-unstyled d-grid gap-3">
        <li
          v-for="product in products"
          :key="product.id"
          class="border rounded bg-white p-3"
          :data-product-id="product.id"
          :data-order-id="product.order"
        >
          <h2 class="h6">{{ product.title }}</h2>
          <p class="mb-2">
            {{ message('TYPE_LABEL') }}: {{ product.type }} ·
            {{ message('ORDER_LABEL') }}: {{ product.orderTitle }}
          </p>
          <p class="mb-2">
            {{ message('WARRANTY_LABEL') }}:
            <time :datetime="product.guarantee.start">{{
              calendarDate(product.guarantee.start)
            }}</time>
            —
            <time :datetime="product.guarantee.end">{{
              calendarDate(product.guarantee.end)
            }}</time>
          </p>
          <ul class="list-inline mb-0">
            <li
              v-for="price in product.price"
              :key="price.symbol"
              class="list-inline-item"
            >
              {{ price.value }} {{ price.symbol }}
            </li>
          </ul>
        </li>
      </ul>
    </InventoryContent>
  </section>
</template>
