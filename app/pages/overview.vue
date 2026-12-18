<script setup lang="ts">
import { useAppI18n } from '~/composables/useAppI18n'
const { message } = useAppI18n()
definePageMeta({
  layout: 'authenticated',
  middleware: ['session', 'inventory'],
  requiresAuth: true,
})
useHead(() => ({ title: message('OVERVIEW_TITLE') }))
const { $store } = useNuxtApp()
const count = computed(() => $store.state.inventory.products.length)
</script>

<template>
  <section data-testid="protected-overview">
    <h1 class="h3 mb-4">{{ message('OVERVIEW_TITLE') }}</h1>
    <InventoryContent resource="products">
      <p class="border rounded bg-white p-3">
        {{ message('INVENTORY_COUNT_LABEL') }}: {{ count }}
      </p>
    </InventoryContent>
  </section>
</template>
