<script setup lang="ts">
import { computed } from 'vue'
import { useAppI18n } from '~/composables/useAppI18n'
const { message } = useAppI18n()
const { $store, $session } = useNuxtApp()
const session = computed(() => $store.state.session)
</script>

<template>
  <header class="top-menu border-bottom bg-white px-3 px-lg-4 py-3">
    <NuxtLink to="/orders" class="brand text-decoration-none">
      <span class="brand-mark" aria-hidden="true">I</span>
      INVENTORY
    </NuxtLink>
    <div class="top-menu-right">
      <LanguageSelect />
      <div v-if="session.status === 'authenticated'" class="account">
        <span data-testid="session-user">{{ session.user?.username }}</span>
        <button
          type="button"
          class="btn btn-outline-secondary btn-sm"
          :disabled="session.pending !== null"
          @click="$session.logout()"
        >
          {{
            message(session.pending === 'logout' ? 'SIGNING_OUT' : 'SIGN_OUT')
          }}
        </button>
      </div>
      <div class="top-menu-status">
        <LocalClock />
        <TabCounter v-if="session.status === 'authenticated'" />
      </div>
    </div>
  </header>
</template>

<style scoped>
.top-menu,
.top-menu-right,
.top-menu-status,
.account {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 1rem;
}
.top-menu {
  justify-content: space-between;
  min-block-size: 4.5rem;
}
.top-menu-right {
  margin-inline-start: auto;
  justify-content: flex-end;
  gap: 1rem 1.25rem;
}
.top-menu-status {
  gap: 1rem;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
  color: #497f20;
  font-size: 0.875rem;
  font-weight: 700;
}
.brand-mark {
  display: grid;
  place-items: center;
  inline-size: 2rem;
  block-size: 2.5rem;
  border-radius: 0.5rem 0.5rem 1rem 1rem;
  background: #497f20;
  color: white;
  font-size: 1.25rem;
}
</style>
