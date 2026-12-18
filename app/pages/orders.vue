<script setup lang="ts">
definePageMeta({
  layout: 'authenticated',
  middleware: ['session', 'inventory'],
  requiresAuth: true,
})
useHead({ title: 'Приходы' })
const { $store } = useNuxtApp()
const orders = computed(() => $store.state.inventory.orders)
</script>

<template>
  <section data-testid="protected-orders">
    <h1 class="h3 mb-4">
      Приходы
      <span v-if="$store.state.inventory.status === 'ready'"
        >/ {{ orders.length }}</span
      >
    </h1>
    <InventoryContent resource="orders">
      <p v-if="orders.length === 0" role="status">Приходов пока нет.</p>
      <ul v-else class="list-unstyled d-grid gap-3">
        <li
          v-for="order in orders"
          :key="order.id"
          class="order-row border rounded bg-white p-3"
          :data-order-id="order.id"
        >
          <h2 class="h6 mb-0">{{ order.title }}</h2>
          <span>Продуктов: {{ order.productCount }}</span>
          <time :datetime="order.date"
            >{{ order.date.slice(0, 10) }} (UTC)</time
          >
          <div class="prices">
            <span>{{ order.totals.USD }} USD</span>
            <span>{{ order.totals.UAH }} UAH</span>
          </div>
        </li>
      </ul>
    </InventoryContent>
  </section>
</template>

<style scoped>
.order-row {
  display: grid;
  grid-template-columns: minmax(0, 2fr) repeat(3, minmax(0, 1fr));
  align-items: center;
  gap: 1rem;
}
.prices {
  display: grid;
  font-variant-numeric: tabular-nums;
}
@media (max-width: 63.99rem) {
  .order-row {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
