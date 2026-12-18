<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, shallowRef } from 'vue'
import { useAppI18n } from '~/composables/useAppI18n'
import { formatClock } from '~/i18n/dates'
const { locale, message } = useAppI18n()
const now = shallowRef<Date | null>(null)
const display = computed(() =>
  now.value ? formatClock(now.value, locale.value) : null,
)
let timer: ReturnType<typeof setInterval> | undefined
const tick = () => {
  now.value = new Date()
}
onMounted(() => {
  tick()
  timer = setInterval(tick, 1000)
  window.addEventListener('pageshow', tick)
  document.addEventListener('visibilitychange', tick)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  window.removeEventListener('pageshow', tick)
  document.removeEventListener('visibilitychange', tick)
})
</script>

<template>
  <div
    class="local-clock"
    :aria-label="message('CLOCK_LABEL')"
    data-testid="local-clock"
  >
    <time v-if="display && now" :datetime="now.toISOString()">
      <span data-testid="clock-date">{{ display.date }}</span>
      <span data-testid="clock-time">{{ display.time }}</span>
    </time>
    <span v-else data-testid="clock-placeholder">{{
      message('CLOCK_PENDING')
    }}</span>
  </div>
</template>

<style scoped>
.local-clock {
  min-inline-size: 12rem;
  font-size: 0.875rem;
  font-variant-numeric: tabular-nums;
}
time {
  display: grid;
}
</style>
