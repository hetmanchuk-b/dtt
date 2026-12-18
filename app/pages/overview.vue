<script setup lang="ts">
definePageMeta({
  layout: 'authenticated',
  middleware: ['session', 'inventory'],
  requiresAuth: true,
})
useHead({ title: 'Обзор' })
const { $store } = useNuxtApp()
const count = computed(() => $store.state.inventory.products.length)
</script>

<template>
  <section data-testid="protected-overview">
    <h1 class="h3 mb-4">Обзор</h1>
    <InventoryContent resource="products">
      <p class="border rounded bg-white p-3">
        Продуктов в инвентаре: {{ count }}
      </p>
    </InventoryContent>
  </section>
</template>
