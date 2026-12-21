<script setup lang="ts">
import { useAppI18n } from '~/composables/useAppI18n'
import { selectedOrderId } from '~/inventory/order-selection'
import { loadInitialOrderSelection } from '~/inventory/initial-order-selection'
import { withSessionDeadline } from '~/session/deadline'
const { message } = useAppI18n()
definePageMeta({
  layout: 'authenticated',
  middleware: ['session', 'inventory'],
  requiresAuth: true,
})
useHead(() => ({ title: message('ORDERS_TITLE') }))
const route = useRoute()
const { $store, $session } = useNuxtApp()
const request = useRequestFetch()
// Initial selection is request-local AsyncData, serialized once for hydration.
// Subsequent query/history changes are owned by the mounted workspace controller.
const { data: initialSelection } = await useAsyncData(
  'initial-order-selection',
  (_nuxtApp, { signal }) =>
    loadInitialOrderSelection({
      id: selectedOrderId(route.query.order),
      signal,
      authenticated: () => $store.state.session.status === 'authenticated',
      context: () => $session.contextVersion(),
      onInvalidated: (callback) => $session.onInvalidated(callback),
      unauthenticated: () => $session.unauthenticated(),
      send: (id, signal) =>
        withSessionDeadline(signal, async (signal) => {
          const response = await request.raw<unknown>(`/api/orders/${id}`, {
            signal,
            credentials: 'same-origin',
            cache: 'no-store',
            ignoreResponseError: true,
            retry: 0,
          })
          return { status: response.status, body: response._data }
        }),
    }),
)
</script>

<template>
  <OrdersWorkspace :initial-selection="initialSelection ?? undefined" />
</template>
