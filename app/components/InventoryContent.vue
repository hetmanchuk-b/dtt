<script setup lang="ts">
import type { InventoryResource } from '~/inventory/state'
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
  <div v-if="inventory.status === 'error'" class="alert alert-danger">
    <p role="alert">Не удалось загрузить данные. Попробуйте ещё раз.</p>
    <button
      type="button"
      class="btn btn-outline-danger"
      @click="$inventory.load(resource)"
    >
      Повторить загрузку
    </button>
  </div>
  <slot v-else-if="ready" />
  <p v-else role="status">Загрузка данных…</p>
</template>
