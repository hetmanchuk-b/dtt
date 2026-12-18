<script setup lang="ts">
definePageMeta({ middleware: 'session' })
const { $store } = useNuxtApp()
await navigateTo(
  $store.state.session.status === 'authenticated' ? '/orders' : '/login',
  { replace: true },
)
</script>

<template><div /></template>
