<script setup lang="ts">
import { sessionMessage as message } from '~/session/messages'

definePageMeta({ middleware: 'session', requiresAuth: true })
useHead({ title: message('ORDERS_TITLE') })
const { $store, $session } = useNuxtApp()
const session = computed(() => $store.state.session)
</script>

<template>
  <main class="container py-4">
    <h1>{{ message('ORDERS_TITLE') }}</h1>
    <p v-if="session.errorCode" role="alert" class="alert alert-danger">
      {{ message(session.errorCode) }}
    </p>
    <section
      v-if="session.status === 'authenticated'"
      data-testid="protected-orders"
    >
      <p>
        {{ message('SESSION_CONFIRMED') }}
        <span data-testid="session-user">{{ session.user?.username }}</span>
      </p>
      <p>{{ message('ORDERS_NEXT') }}</p>
      <button
        type="button"
        class="btn btn-outline-secondary"
        :disabled="session.pending !== null"
        @click="$session.logout()"
      >
        {{ message(session.pending === 'logout' ? 'SIGNING_OUT' : 'SIGN_OUT') }}
      </button>
    </section>
    <p v-else-if="!session.errorCode" role="status">
      {{ message('CHECKING_SESSION') }}
    </p>
    <button
      v-if="session.errorCode"
      type="button"
      class="btn btn-primary mt-3"
      :disabled="session.pending !== null"
      @click="$session.refresh()"
    >
      {{ message('RETRY') }}
    </button>
  </main>
</template>
