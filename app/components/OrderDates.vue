<script setup lang="ts">
import { useAppI18n } from '~/composables/useAppI18n'
defineProps<{ date: string }>()
const { message, orderDate, orderDateCompact } = useAppI18n()
</script>

<template>
  <div class="order-dates">
    <span class="visually-hidden">{{ message('CREATED_LABEL') }}: </span>
    <time class="compact-date" :datetime="date">{{
      orderDateCompact(date)
    }}</time>
    <time :datetime="date">{{ orderDate(date) }} <small>(UTC)</small></time>
  </div>
</template>

<style scoped>
.order-dates {
  display: grid;
  gap: 0.125rem;
  font-variant-numeric: tabular-nums;
}
.compact-date {
  font-size: 0.75rem;
  color: #617783;
}
</style>
