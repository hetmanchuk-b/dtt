<script setup lang="ts">
import { ref, useTemplateRef, watch, onMounted, onBeforeUnmount } from 'vue'
import { useAppI18n } from '~/composables/useAppI18n'
const { message } = useAppI18n()
const expanded = ref(false)
const toggle = useTemplateRef('toggle')
const list = useTemplateRef('list')
function closeWithEscape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !expanded.value) return
  expanded.value = false
  toggle.value?.focus()
  event.preventDefault()
}
let stopMedia: (() => void) | undefined
onMounted(() => {
  const media = window.matchMedia('(max-width: 47.99rem)')
  const resized = () => {
    // A user may open the disclosure after CSS has narrowed but before this
    // queued event runs. Do not undo that action or move its keyboard focus.
    if (!media.matches) expanded.value = false
    else if (!expanded.value && list.value?.contains(document.activeElement))
      toggle.value?.focus()
  }
  media.addEventListener('change', resized)
  stopMedia = () => media.removeEventListener('change', resized)
})
onBeforeUnmount(() => stopMedia?.())
const route = useRoute()
watch(
  () => route.path,
  () => {
    expanded.value = false
  },
)
const links = [
  { to: '/orders', label: 'ORDERS_TITLE' },
  { to: '/products', label: 'PRODUCTS_TITLE' },
  { to: '/overview', label: 'OVERVIEW_TITLE' },
]
</script>

<template>
  <nav
    class="navigation bg-white p-3"
    :aria-label="message('MAIN_NAVIGATION')"
    @keydown="closeWithEscape"
  >
    <button
      ref="toggle"
      type="button"
      class="navigation-toggle btn btn-outline-secondary"
      aria-controls="application-navigation"
      :aria-expanded="expanded"
      @click="expanded = !expanded"
    >
      {{ message('NAVIGATION') }}
    </button>
    <ul
      id="application-navigation"
      ref="list"
      class="navigation-links list-unstyled mb-0"
      :class="{ expanded }"
    >
      <li v-for="link in links" :key="link.to">
        <NuxtLink :to="link.to" class="navigation-link">
          {{ message(link.label) }}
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
