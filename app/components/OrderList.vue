<script setup lang="ts">
import { useTemplateRef } from 'vue'
import type { OrderSummary } from '~/inventory/state'
import { useAppI18n } from '~/composables/useAppI18n'
import OrderDates from './OrderDates.vue'
defineProps<{
  orders: OrderSummary[]
  disabled?: boolean
  selectedId: number | null
  panelId: string
}>()
const emit = defineEmits<{
  select: [id: number]
  remove: [id: number, event: MouseEvent]
}>()
const { message } = useAppI18n()
const list = useTemplateRef('list')
defineExpose({
  containsFocus: () => Boolean(list.value?.contains(document.activeElement)),
  focusDelete(id: number) {
    const button = list.value?.querySelector<HTMLButtonElement>(
      `[data-order-id="${id}"] .order-delete`,
    )
    button?.focus()
    return Boolean(button)
  },
  focusOrder(id: number) {
    const button = list.value?.querySelector<HTMLButtonElement>(
      `[data-order-id="${id}"] button`,
    )
    button?.focus()
    return Boolean(button)
  },
})
</script>

<template>
  <ul ref="list" class="order-list list-unstyled mb-0" role="list">
    <li
      v-for="order in orders"
      :key="order.id"
      class="order-row border rounded bg-white"
      :class="{ selected: order.id === selectedId }"
      :data-order-id="order.id"
    >
      <h2 class="order-heading h6 mb-0">
        <button
          type="button"
          class="order-select"
          :disabled="disabled"
          :aria-expanded="order.id === selectedId"
          :aria-controls="order.id === selectedId ? panelId : undefined"
          @click="emit('select', order.id)"
        >
          <span>{{ order.title }}</span>
          <span class="visually-hidden">
            — {{ message('OPEN_ORDER_DETAILS') }}</span
          >
          <svg class="list-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M8 6h13M8 12h13M8 18h13" />
            <path d="M3 6h1M3 12h1M3 18h1" />
          </svg>
        </button>
      </h2>
      <div class="order-count">
        <span class="count-value">{{ order.productCount }}</span>
        <span>{{ message('PRODUCT_COUNT_LABEL') }}</span>
      </div>
      <OrderDates :date="order.date" />
      <div class="order-prices">
        <span class="visually-hidden">{{ message('TOTALS_LABEL') }}: </span>
        <span>{{ order.totals.USD }} USD</span>
        <span>{{ order.totals.UAH }} UAH</span>
      </div>
      <button
        type="button"
        class="order-delete btn btn-outline-secondary"
        :disabled="disabled"
        :aria-label="`${message('DELETE_ORDER')}: ${order.title}`"
        :data-delete-order-id="order.id"
        @click="emit('remove', order.id, $event)"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7" />
        </svg>
      </button>
      <span
        v-if="order.id === selectedId"
        class="selected-mark rounded-end"
        aria-hidden="true"
        >›</span
      >
    </li>
  </ul>
</template>

<style scoped>
.order-list {
  display: grid;
  gap: 0.625rem;
}
.order-row {
  position: relative;
  display: grid;
  grid-template-columns:
    minmax(0, 2fr) minmax(5rem, 0.5fr) minmax(9rem, 0.8fr)
    minmax(8rem, 0.7fr) auto;
  align-items: center;
  gap: 1.25rem;
  padding: 1rem 2rem;
  color: #425d6b;
}
.order-row:hover,
.order-row:focus-within {
  box-shadow: 0 0.5rem 1.5rem #26364012;
}
.order-heading {
  min-inline-size: 0;
}
.order-select {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  inline-size: 100%;
  padding: 0.25rem 0;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 1.125rem;
  font-weight: 400;
  text-align: start;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  overflow-wrap: anywhere;
}
.order-select:focus-visible {
  outline: 2px solid #425d6b;
  outline-offset: 4px;
}
.list-icon {
  flex: 0 0 2.25rem;
  inline-size: 2.25rem;
  block-size: 2.25rem;
  padding: 0.4rem;
  border: 1px solid #cdd7dc;
  border-radius: 50%;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
}
.order-delete {
  justify-self: end;
  min-inline-size: 2.75rem;
  min-block-size: 2.75rem;
}
.order-delete svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
}
.order-count,
.order-prices {
  display: grid;
  font-variant-numeric: tabular-nums;
  font-size: 0.875rem;
}
.count-value {
  font-size: 1.375rem;
  line-height: 1.2;
}
.selected {
  border-color: #617783 !important;
}
.selected-mark {
  position: absolute;
  inset-inline-end: 0;
  inset-block: 0;
  display: grid;
  place-content: center;
  inline-size: 1.25rem;
  background: #e2e8eb;
  color: #34454e;
  font-size: 1.5rem;
}
@media (max-width: 79.99rem) {
  .order-row {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    padding: 1rem 1.5rem;
    gap: 0.75rem;
  }
  .order-heading {
    grid-column: 1 / -1;
  }
  .order-prices {
    grid-column: 1;
  }
  .order-delete {
    grid-column: 2;
  }
}
@media (min-width: 64rem) {
  .order-list:has(.selected) .order-row {
    grid-template-columns:
      minmax(0, 0.6fr) minmax(0, 1fr) minmax(0, 0.9fr)
      auto;
    padding: 0.75rem 1.5rem;
    gap: 0.625rem;
  }
  .order-list:has(.selected) .order-heading {
    grid-column: 1 / 4;
  }
  .order-list:has(.selected) .order-delete {
    grid-column: 4;
    grid-row: 1 / 3;
  }
  .order-list:has(.selected) .order-prices {
    grid-column: auto;
    font-size: 0.75rem;
    overflow-wrap: anywhere;
  }
  .order-list:has(.selected) .order-select {
    font-size: 1rem;
  }
}
</style>
