<script setup lang="ts">
import type { InventoryProduct } from '~/inventory/state'
import { useAppI18n } from '~/composables/useAppI18n'
defineProps<{ product: InventoryProduct; disabled?: boolean }>()
const emit = defineEmits<{
  remove: [product: InventoryProduct, event: MouseEvent]
}>()
const { message } = useAppI18n()
</script>

<template>
  <button
    type="button"
    class="product-delete btn btn-outline-secondary"
    :disabled="disabled"
    :aria-label="`${message('DELETE_PRODUCT')}: ${product.title}`"
    :data-delete-product-id="product.id"
    @click="emit('remove', product, $event)"
  >
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7" />
    </svg>
  </button>
</template>

<style scoped>
.product-delete {
  min-inline-size: 2.75rem;
  min-block-size: 2.75rem;
  flex-shrink: 0;
}
.product-delete svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
}
</style>
