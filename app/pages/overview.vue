<script setup lang="ts">
import { useAppI18n } from '~/composables/useAppI18n'
const { message } = useAppI18n()
definePageMeta({
  layout: 'authenticated',
  middleware: ['session', 'inventory'],
  requiresAuth: true,
})
useHead(() => ({ title: message('OVERVIEW_TITLE') }))
</script>

<template>
  <OverviewWorkspace />
</template>
