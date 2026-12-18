<script setup lang="ts">
const expanded = ref(false)
const route = useRoute()
watch(
  () => route.path,
  () => {
    expanded.value = false
  },
)
const links = [
  { to: '/orders', label: 'Приходы' },
  { to: '/products', label: 'Продукты' },
  { to: '/overview', label: 'Обзор' },
]
</script>

<template>
  <nav class="navigation bg-white p-3" aria-label="Основная навигация">
    <button
      type="button"
      class="navigation-toggle btn btn-outline-secondary"
      aria-controls="application-navigation"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      Навигация
    </button>
    <ul
      id="application-navigation"
      class="navigation-links list-unstyled mb-0"
      :class="{ expanded }"
    >
      <li v-for="link in links" :key="link.to">
        <NuxtLink :to="link.to" class="navigation-link">
          {{ link.label }}
        </NuxtLink>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.navigation-links {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding-block: 3rem;
  text-align: center;
}
.navigation-link {
  display: inline-block;
  padding: 0.5rem 0.25rem;
  color: #34454e;
  font-size: 0.875rem;
  font-weight: 700;
  text-decoration: none;
  text-transform: uppercase;
  border-block-end: 3px solid transparent;
}
.navigation-link[aria-current='page'] {
  border-block-end-color: #497f20;
}
.navigation-link:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
}
.navigation-toggle {
  display: none;
}
@media (max-width: 47.99rem) {
  .navigation-toggle {
    display: inline-block;
  }
  .navigation-links {
    display: none;
    padding-block: 1rem 0;
    gap: 0.25rem;
    text-align: start;
  }
  .navigation-links.expanded {
    display: flex;
  }
}
@media (forced-colors: active) {
  .navigation-link[aria-current='page'] {
    border-block-end-color: LinkText;
  }
}
</style>
