<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useId,
  useTemplateRef,
  watch,
} from 'vue'
import { useAppI18n } from '~/composables/useAppI18n'
import {
  demonstrationWarehouse as warehouse,
  type WarehouseMap,
  type WarehouseMapStatus,
} from '~/inventory/warehouse'

const { message, locale } = useAppI18n()
const headingId = useId()
const hintId = useId()
const element = useTemplateRef('map')
const status = ref<WarehouseMapStatus>('loading')
const labels = computed(() => ({
  marker: message('WAREHOUSE_TEST_DATA'),
  zoomIn: message('MAP_ZOOM_IN'),
  zoomOut: message('MAP_ZOOM_OUT'),
}))
let instance: WarehouseMap | undefined
let disposed = false
let generation = 0
function destroy() {
  instance?.destroy()
  instance = undefined
}
async function load() {
  const current = ++generation
  destroy()
  status.value = 'loading'
  try {
    const { createWarehouseMap } = await import('~/inventory/warehouse-map')
    if (disposed || current !== generation || !element.value) return
    let failed = false
    instance = createWarehouseMap(element.value, labels.value, (value) => {
      if (disposed || current !== generation || failed) return
      status.value = value
      if (value === 'error') {
        failed = true
        // Also handles an implementation failing synchronously during construction.
        queueMicrotask(() => {
          if (!disposed && current === generation) destroy()
        })
      }
    })
  } catch {
    if (disposed || current !== generation) return
    destroy()
    status.value = 'error'
  }
}
watch(labels, (value) => instance?.update(value))
onMounted(() => void load())
onBeforeUnmount(() => {
  disposed = true
  generation++
  destroy()
})
</script>

<template>
  <section
    class="warehouse-card border rounded bg-white p-3 mt-4"
    data-testid="warehouse-map"
    :data-map-status="status"
    :aria-labelledby="headingId"
  >
    <h2 :id="headingId" class="h5">{{ message('WAREHOUSE_TITLE') }}</h2>
    <p class="mb-2" data-testid="warehouse-test-data">
      {{ message('WAREHOUSE_TEST_DATA') }}
    </p>
    <p data-testid="warehouse-location">
      {{ warehouse.location[locale] }} · {{ warehouse.coordinates.join(', ') }}
    </p>
    <p :id="hintId" class="small text-secondary">
      {{ message('MAP_KEYBOARD_HINT') }}
    </p>
    <div class="map-frame">
      <div
        ref="map"
        class="map-surface"
        role="region"
        :aria-label="message('WAREHOUSE_TITLE')"
        :aria-describedby="hintId"
        :style="{ visibility: status === 'error' ? 'hidden' : 'visible' }"
      />
      <p v-if="status === 'loading'" class="map-status" role="status">
        {{ message('MAP_LOADING') }}
      </p>
      <div v-else-if="status === 'error'" class="map-status">
        <p role="status">{{ message('MAP_UNAVAILABLE') }}</p>
        <button
          type="button"
          class="btn btn-outline-secondary"
          data-testid="map-retry"
          @click="load"
        >
          {{ message('MAP_RETRY') }}
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.warehouse-card {
  max-inline-size: 55rem;
  min-inline-size: 0;
}
.map-frame {
  position: relative;
  block-size: 22rem;
  isolation: isolate;
}
.map-surface {
  block-size: 100%;
  inline-size: 100%;
}
.map-status {
  position: absolute;
  z-index: 1000;
  inset: 0;
  margin: 0;
  padding: 1rem;
  background: #fff;
  display: grid;
  align-content: center;
  justify-items: start;
}
.map-surface :deep(.warehouse-pin) {
  border: 3px solid #fff;
  border-radius: 50%;
  background: #225b38;
  color: #fff;
  text-align: center;
  box-shadow: 0 1px 5px #333;
}
.map-surface :deep(:focus-visible) {
  outline: 3px solid #225b38;
  outline-offset: 3px;
}
</style>
