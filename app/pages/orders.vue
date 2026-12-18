<script setup lang="ts">
import { useTemplateRef } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useAppI18n } from '~/composables/useAppI18n'
const { message } = useAppI18n()
definePageMeta({
  layout: 'authenticated',
  middleware: ['session', 'inventory'],
  requiresAuth: true,
})
useHead(() => ({ title: message('ORDERS_TITLE') }))
const workspace = useTemplateRef('workspace')
onBeforeRouteLeave(() => workspace.value?.clear())
</script>

<template>
  <OrdersWorkspace ref="workspace" />
</template>
