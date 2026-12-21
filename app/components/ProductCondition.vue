<script setup lang="ts">
import { useAppI18n } from '~/composables/useAppI18n'

defineProps<{ isNew: 0 | 1 }>()
const { message } = useAppI18n()
</script>

<template>
  <span
    class="product-condition badge text-bg-light border"
    data-testid="product-condition"
  >
    {{ message(isNew === 1 ? 'PRODUCT_NEW' : 'PRODUCT_USED') }}
  </span>
</template>

<style scoped>
.product-condition {
  font-weight: 400;
}
</style>
