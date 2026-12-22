<script setup lang="ts">
import { computed, useId, useTemplateRef, watch } from 'vue'
import {
  availableProductTypes,
  filterProducts,
  reconcileProductType,
} from '~/inventory/product-filter'
import { useAppI18n } from '~/composables/useAppI18n'
import { useInventoryView } from '~/composables/useInventoryView'
import InventoryContent from './InventoryContent.vue'
import ProductTable from './ProductTable.vue'
import ProductDeletion from './ProductDeletion.vue'

const { $store, $preferences } = useNuxtApp()
const { message } = useAppI18n()
const { inventory, leaving } = useInventoryView()
const selected = computed(() => $store.state.preferences.productType)
const ready = computed(
  () =>
    inventory.value.resource === 'products' &&
    inventory.value.status === 'ready',
)
const products = computed(() => inventory.value.products)
const filtered = computed(() => filterProducts(products.value, selected.value))
const options = computed(() => {
  if (!ready.value) return selected.value === 'all' ? [] : [selected.value]
  const available = availableProductTypes(products.value)
  // Preserve a restored preference while the retained read is pending/failed,
  // including an option for that intent until a new successful response repairs it.
  return (inventory.value.activity || leaving.value) &&
    selected.value !== 'all' &&
    !available.includes(selected.value)
    ? [...available, selected.value]
    : available
})
const id = useId()
const select = useTemplateRef('select')
const table = useTemplateRef('table')
const productDeletion = useTemplateRef('productDeletion')
watch(
  [inventory, selected],
  ([value, type]) => {
    if (leaving.value) return
    // A background refresh can remove the focused scroll region. The selector is
    // stable across pending/error/empty states; repair focus before DOM removal.
    if (
      (!ready.value || filtered.value.length === 0) &&
      table.value?.containsFocus()
    )
      select.value?.focus()
    const resolved = reconcileProductType(value, type)
    if (resolved !== type) $preferences.setProductType(resolved)
  },
  { immediate: true, flush: 'sync' },
)
function change(event: Event) {
  $preferences.setProductType((event.target as HTMLSelectElement).value)
}
</script>

<template>
  <section data-testid="protected-products">
    <header class="products-header">
      <h1 class="h3 mb-0">
        {{ message('PRODUCTS_TITLE')
        }}<span v-if="ready"> / {{ products.length }}</span>
      </h1>
      <div class="product-filter">
        <label :for="id" class="form-label mb-0">{{
          message('TYPE_LABEL')
        }}</label>
        <select
          :id="id"
          ref="select"
          :value="selected"
          :disabled="leaving"
          class="form-select"
          data-testid="product-type-select"
          @change="change"
        >
          <option value="all">{{ message('ALL_PRODUCT_TYPES') }}</option>
          <option v-for="type in options" :key="type" :value="type">
            {{ type }}
          </option>
        </select>
      </div>
    </header>
    <ProductDeletion
      ref="productDeletion"
      resource="products"
      :disabled="leaving"
      @restore-focus="select?.focus()"
    />
    <InventoryContent resource="products" :state="inventory">
      <p
        :role="filtered.length > 0 ? 'status' : undefined"
        class="result-count"
        data-testid="product-result-count"
      >
        {{ message('SHOWN_PRODUCTS_LABEL') }}: {{ filtered.length }} /
        {{ message('TOTAL_PRODUCTS_LABEL') }}: {{ products.length }}
      </p>
      <ProductTable
        ref="table"
        :products="filtered"
        :total="products.length"
        :disabled="leaving"
        @remove="(product, event) => productDeletion?.open(product, event)"
      />
    </InventoryContent>
  </section>
</template>

<style scoped>
.products-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1.5rem 3rem;
  margin-block-end: 1.5rem;
  color: #34454e;
}
.products-header h1 {
  font-weight: 700;
}
.product-filter {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  max-inline-size: 100%;
}
.product-filter select {
  inline-size: 16rem;
  max-inline-size: 100%;
  min-inline-size: 0;
  min-block-size: 2.75rem;
}
.result-count {
  color: #425d6b;
  font-variant-numeric: tabular-nums;
}
</style>
