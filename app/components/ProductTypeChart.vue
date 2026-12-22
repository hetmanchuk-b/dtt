<script setup lang="ts">
import {
  computed,
  onMounted,
  onBeforeUnmount,
  ref,
  useTemplateRef,
  watch,
} from 'vue'
import type { ProductTypeCount } from '~/inventory/overview'
import type { ProductChart, ChartInput } from '~/inventory/product-type-chart'
import { useAppI18n } from '~/composables/useAppI18n'

const props = defineProps<{ groups: ProductTypeCount[]; leaving?: boolean }>()
const { message, locale } = useAppI18n()
const canvas = useTemplateRef('canvas')
const status = ref<'loading' | 'ready' | 'error'>('loading')
const reducedMotion = ref(true)
const input = computed<ChartInput>(() => ({
  groups: props.groups,
  label: message('PRODUCT_COUNT_LABEL'),
  locale: locale.value,
  reducedMotion: reducedMotion.value,
}))
let chart: ProductChart | undefined
let disposed = false
let generation = 0
let lastInputKey: string | undefined
let stopMedia: (() => void) | undefined
function chartInputKey(value: ChartInput) {
  return JSON.stringify([
    value.locale,
    value.label,
    value.reducedMotion,
    value.groups.map((group) => [group.type, group.count]),
  ])
}
function destroy() {
  chart?.destroy()
  chart = undefined
  lastInputKey = undefined
}
function syncChart(value: ChartInput) {
  if (!chart || props.leaving) return
  const key = chartInputKey(value)
  if (key === lastInputKey) return
  try {
    chart.update(value)
    lastInputKey = key
  } catch {
    destroy()
    status.value = 'error'
  }
}
async function load() {
  const current = ++generation
  status.value = 'loading'
  try {
    const { createProductTypeChart } =
      await import('~/inventory/product-type-chart')
    if (disposed || current !== generation || !canvas.value) return
    const initial = input.value
    chart = createProductTypeChart(canvas.value, initial)
    lastInputKey = chartInputKey(initial)
    status.value = 'ready'
  } catch {
    if (disposed || current !== generation) return
    destroy()
    status.value = 'error'
  }
}
watch(input, syncChart)
watch(
  () => props.leaving,
  (leaving) => {
    if (!leaving) syncChart(input.value)
  },
)
onMounted(() => {
  const media = window.matchMedia('(prefers-reduced-motion: reduce)')
  const change = () => {
    reducedMotion.value = media.matches
  }
  change()
  media.addEventListener('change', change)
  stopMedia = () => media.removeEventListener('change', change)
  void load()
})
onBeforeUnmount(() => {
  disposed = true
  generation++
  stopMedia?.()
  destroy()
})
</script>

<template>
  <div data-testid="product-type-chart" :data-chart-status="status">
    <div class="chart-frame">
      <canvas
        ref="canvas"
        aria-hidden="true"
        :style="{ visibility: status === 'ready' ? 'visible' : 'hidden' }"
      />
      <p v-if="status === 'loading'" class="chart-status text-secondary">
        {{ message('CHART_LOADING') }}
      </p>
      <div v-else-if="status === 'error'" class="chart-status">
        <p role="status">{{ message('CHART_UNAVAILABLE') }}</p>
        <button
          type="button"
          class="btn btn-outline-secondary"
          data-testid="chart-retry"
          @click="load"
        >
          {{ message('CHART_RETRY') }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.chart-frame {
  position: relative;
  block-size: 20rem;
  min-inline-size: 0;
}
.chart-status {
  position: absolute;
  inset: 0;
  display: grid;
  align-content: center;
  justify-items: start;
  padding: 1rem;
}
</style>
