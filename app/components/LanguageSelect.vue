<script setup lang="ts">
import { useAppI18n } from '~/composables/useAppI18n'
const { locale, message } = useAppI18n()
const { $preferences } = useNuxtApp()
const id = useId()
function change(event: Event) {
  $preferences.setLocale((event.target as HTMLSelectElement).value)
}
</script>

<template>
  <div class="language-select">
    <label :for="id" class="form-label mb-0">{{ message('LANGUAGE') }}</label>
    <select
      :id="id"
      :value="locale"
      class="form-select form-select-sm"
      data-testid="locale-select"
      @change="change"
    >
      <option value="ru" lang="ru">Русский</option>
      <option value="en" lang="en">English</option>
      <option value="uk" lang="uk">Українська</option>
    </select>
  </div>
</template>

<style scoped>
.language-select {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}
select {
  inline-size: auto;
  min-block-size: 2.75rem;
}
</style>
