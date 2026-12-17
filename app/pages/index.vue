<script setup lang="ts">
const { $store } = useNuxtApp()
const route = useRoute()

if (import.meta.server) {
  const requestedLocale = route.query.ssrLocale

  const initialLocale =
    requestedLocale === 'ru' ||
    requestedLocale === 'en' ||
    requestedLocale === 'uk'
      ? requestedLocale
      : 'uk'

  $store.commit('setLocale', initialLocale)

  // Даємо паралельним запитам час змінити спільний store,
  // якщо він помилково використовується між запитами.
  await new Promise((resolve) => setTimeout(resolve, 30))
}

const locale = computed(() => $store.state.preferences.locale)
</script>

<template>
  <main class="container py-5">
    <h1 class="mb-4">Hello</h1>
    <p>
      Locale: <span data-testid="ssr-locale">{{ locale }}</span>
    </p>
    <button
      class="btn btn-primary"
      type="button"
      @click="$store.commit('setLocale', 'en')"
    >
      Switch to english
    </button>
  </main>
</template>
