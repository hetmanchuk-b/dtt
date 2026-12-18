<script setup lang="ts">
import { useAppI18n } from '~/composables/useAppI18n'
const { message } = useAppI18n()
definePageMeta({
  layout: 'authenticated',
  middleware: ['session', 'inventory'],
  requiresAuth: true,
})
useHead(() => ({ title: message('PRODUCTS_TITLE') }))
</script>

<template>
  <ProductsWorkspace />
</template>
