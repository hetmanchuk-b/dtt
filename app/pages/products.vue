<script setup lang="ts">
definePageMeta({
  layout: 'authenticated',
  middleware: ['session', 'inventory'],
  requiresAuth: true,
})
useHead({ title: 'Продукты' })
const { $store } = useNuxtApp()
const products = computed(() => $store.state.inventory.products)
</script>

<template>
  <section data-testid="protected-products">
    <h1 class="h3 mb-4">
      Продукты
      <span v-if="$store.state.inventory.status === 'ready'"
        >/ {{ products.length }}</span
      >
    </h1>
    <InventoryContent resource="products">
      <p v-if="products.length === 0" role="status">Продуктов пока нет.</p>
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
            Тип: {{ product.type }} · Приход: {{ product.orderTitle }}
          </p>
          <p class="mb-2">
            Гарантия:
            <time :datetime="product.guarantee.start">{{
              product.guarantee.start
            }}</time>
            —
            <time :datetime="product.guarantee.end">{{
              product.guarantee.end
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
