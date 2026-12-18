<script setup lang="ts">
import { useAppI18n } from '~/composables/useAppI18n'
const { locale } = useAppI18n()
useHead(() => ({ htmlAttrs: { lang: locale.value } }))
function focusPage() {
  document.querySelector('main')?.focus({ preventScroll: true })
}
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtLayout>
    <NuxtPage
      :transition="{ name: 'page', mode: 'out-in', onAfterEnter: focusPage }"
    />
  </NuxtLayout>
</template>
