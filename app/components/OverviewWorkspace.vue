<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { useAppI18n } from '~/composables/useAppI18n'
import { useInventoryView } from '~/composables/useInventoryView'
import { overviewSummary } from '~/inventory/overview'
import InventoryContent from './InventoryContent.vue'
import ProductTypeChart from './ProductTypeChart.vue'
import WarehouseMap from './WarehouseMap.vue'
import DemoReset from './DemoReset.vue'

const { inventory } = useInventoryView()
const { message } = useAppI18n()
const route = useRoute()
const router = useRouter()
const leaving = ref(false)
const summary = computed(() => overviewSummary(inventory.value))

onBeforeRouteLeave(() => {
  leaving.value = true
})
const stopAfterEach = router.afterEach((to) => {
  if (to.path === route.path) leaving.value = false
})
onBeforeUnmount(stopAfterEach)
</script>

<template>
  <section data-testid="protected-overview">
    <h1 class="h3 mb-4">{{ message('OVERVIEW_TITLE') }}</h1>
    <DemoReset />
    <InventoryContent resource="products" :state="inventory">
      <section v-if="summary" class="overview-card border rounded bg-white p-3">
        <h2 class="h5 mb-3">{{ message('PRODUCT_TYPES_TITLE') }}</h2>
        <div data-testid="overview-summary">
          <p>
            {{ message('INVENTORY_COUNT_LABEL') }}:
            <span data-testid="overview-total">{{ summary.total }}</span>
          </p>
          <p v-if="summary.total === 0" role="status">
            {{ message('EMPTY_PRODUCTS') }}
          </p>
          <table v-else class="table summary-table">
            <caption class="visually-hidden">
              {{
                message('PRODUCT_TYPES_TITLE')
              }}
            </caption>
            <thead>
              <tr>
                <th scope="col">{{ message('TYPE_LABEL') }}</th>
                <th scope="col">{{ message('PRODUCT_COUNT_LABEL') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="group in summary.groups"
                :key="group.type"
                :data-product-type="group.type"
              >
                <th scope="row">{{ group.type }}</th>
                <td data-testid="type-count">{{ group.count }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <ProductTypeChart
          v-if="summary.total > 0"
          :groups="summary.groups"
          :leaving="leaving"
        />
      </section>
    </InventoryContent>
    <WarehouseMap />
  </section>
</template>

<style scoped>
.overview-card {
  max-inline-size: 55rem;
  min-inline-size: 0;
}
.summary-table {
  table-layout: fixed;
}
.summary-table th {
  overflow-wrap: anywhere;
}
.summary-table th:last-child,
.summary-table td {
  text-align: end;
  font-variant-numeric: tabular-nums;
}
</style>
