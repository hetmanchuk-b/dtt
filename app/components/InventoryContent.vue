<script setup lang="ts">
import type { InventoryResource } from '~/inventory/state'
import { useAppI18n } from '~/composables/useAppI18n'
const { message } = useAppI18n()
const props = defineProps<{ resource: InventoryResource }>()
const { $store, $inventory } = useNuxtApp()
const inventory = computed(() => $store.state.inventory)
const ready = computed(
  () =>
    inventory.value.resource === props.resource &&
    inventory.value.status === 'ready',
)
</script>

<template>
  <div :aria-busy="inventory.status === 'pending'" class="inventory-content">
    <div v-if="inventory.status === 'error'" class="alert alert-danger">
      <p role="alert">{{ message('INVENTORY_UNAVAILABLE') }}</p>
      <button
        type="button"
        class="btn btn-outline-danger"
        @click="$inventory.load(resource)"
      >
        {{ message('RETRY_INVENTORY') }}
      </button>
    </div>
    <div v-else-if="ready" class="inventory-results"><slot /></div>
    <p v-else role="status">{{ message('LOADING_INVENTORY') }}</p>
  </div>
</template>

<style scoped>
@media (prefers-reduced-motion: no-preference) {
  .inventory-results {
    transition:
      opacity 140ms ease-out,
      translate 140ms ease-out;
  }
}
</style>

<style>
/* Top-level starting style; unsupported browsers simply show the final state. */
@media (prefers-reduced-motion: no-preference) {
  @starting-style {
    .inventory-content > .inventory-results {
      opacity: 0;
      translate: 0 0.25rem;
    }
  }
}
</style>
