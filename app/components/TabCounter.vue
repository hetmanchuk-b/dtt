<script setup lang="ts">
import { computed } from 'vue'
import { useAppI18n } from '~/composables/useAppI18n'
const { message } = useAppI18n()
const { $store } = useNuxtApp()
const counter = computed(() => $store.state.tabCounter)
</script>

<template>
  <!-- Passive information, not a focus target or a noisy live announcement. -->
  <p
    class="tab-counter m-0 small"
    data-testid="tab-counter"
    :data-state="counter.status"
  >
    {{ message('TAB_COUNT_LABEL') }}:
    <span v-if="counter.status === 'live'" data-testid="tab-count">{{
      counter.count
    }}</span>
    <span v-else>{{
      message(
        counter.status === 'unavailable'
          ? 'TAB_COUNT_UNAVAILABLE'
          : 'TAB_COUNT_PENDING',
      )
    }}</span>
  </p>
</template>

<style scoped>
.tab-counter {
  max-inline-size: 16rem;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}
</style>
