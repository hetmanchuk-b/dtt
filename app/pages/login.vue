<script setup lang="ts">
import { sessionMessage as message } from '~/session/messages'

definePageMeta({ middleware: 'session' })
useHead({ title: message('LOGIN_TITLE') })
const { $store, $session } = useNuxtApp()
const session = computed(() => $store.state.session)
</script>

<template>
  <main class="container py-4">
    <section class="login-panel mx-auto border rounded p-4">
      <p v-if="session.notice" role="status" class="alert alert-info">
        {{ message(session.notice) }}
      </p>
      <LoginForm
        :pending="session.pending !== null"
        :error-code="session.errorCode"
        @submit="$session.login($event)"
        @clear-error="$session.clearError()"
      />
      <button
        v-if="session.errorCode === 'SERVICE_UNAVAILABLE'"
        type="button"
        class="btn btn-outline-secondary mt-3"
        @click="$session.refresh()"
      >
        {{ message('RETRY') }}
      </button>
      <aside class="mt-4 border-top pt-3" aria-label="Демонстрационный аккаунт">
        <p class="mb-1">{{ message('DEMO_ACCOUNT') }}:</p>
        <p class="mb-0"><code>demo</code> / <code>demo-inventory-2026</code></p>
      </aside>
    </section>
  </main>
</template>

<style scoped>
.login-panel {
  max-inline-size: 28rem;
}
</style>
