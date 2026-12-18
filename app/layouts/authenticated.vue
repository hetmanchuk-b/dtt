<script setup lang="ts">
import { useAppI18n } from '~/composables/useAppI18n'
const { message } = useAppI18n()
const { $store, $session } = useNuxtApp()
const session = computed(() => $store.state.session)
</script>

<template>
  <div class="application-shell">
    <a class="visually-hidden-focusable skip-link" href="#main-content">
      {{ message('SKIP_CONTENT') }}
    </a>
    <TopMenu class="shell-header" />
    <AppNavigation
      v-if="session.status === 'authenticated'"
      class="shell-navigation"
    />
    <main id="main-content" class="shell-content p-3 p-lg-5" tabindex="-1">
      <div v-if="session.errorCode" class="mb-4">
        <p role="alert" class="alert alert-danger">
          {{ message(session.errorCode) }}
        </p>
        <button
          type="button"
          class="btn btn-outline-secondary"
          :disabled="session.pending !== null"
          @click="$session.refresh()"
        >
          {{ message('RETRY') }}
        </button>
      </div>
      <slot v-if="session.status === 'authenticated'" />
      <p v-else-if="!session.errorCode" role="status">
        {{ message('CHECKING_SESSION') }}
      </p>
    </main>
  </div>
</template>

<style scoped>
.application-shell {
  min-block-size: 100dvh;
  display: grid;
  grid-template-columns: 12.5rem minmax(0, 1fr);
  grid-template-rows: auto 1fr;
  grid-template-areas: 'header header' 'navigation content';
}
.shell-header {
  grid-area: header;
}
.shell-navigation {
  grid-area: navigation;
  box-shadow: 0.25rem 0 1rem #26364012;
}
.shell-content {
  grid-area: content;
  min-inline-size: 0;
  overflow-wrap: anywhere;
}
.skip-link {
  position: absolute;
  inset-block-start: 0.5rem;
  inset-inline-start: 0.5rem;
  z-index: 1;
  padding: 0.5rem;
  background: white;
}
@media (max-width: 47.99rem) {
  .application-shell {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto 1fr;
    grid-template-areas: 'header' 'navigation' 'content';
  }
}
</style>
