// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createSSRApp, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import TabCounter from '../app/components/TabCounter.vue'
import TopMenu from '../app/components/TopMenu.vue'
import { createAppStore } from '../app/store'

function app() {
  const store = createAppStore()
  vi.stubGlobal('useNuxtApp', () => ({
    $store: store,
    $session: { logout: vi.fn() },
  }))
  return store
}

afterEach(() => vi.unstubAllGlobals())

describe('tab counter presentation', () => {
  it('renders a stable unknown SSR placeholder, never a fabricated zero', async () => {
    app()
    const html = await renderToString(createSSRApp(TabCounter))
    expect(html).toContain('data-state="idle"')
    expect(html).toContain('Активные вкладки')
    expect(html).toContain('Подключение…')
    expect(html).not.toContain('data-testid="tab-count"')
  })

  it('distinguishes unavailable and connecting from live zero and translates reactively', async () => {
    const store = app()
    const wrapper = mount(TabCounter)
    for (const status of ['idle', 'connecting', 'unavailable'] as const) {
      store.commit('replaceTabCounter', { status, count: null })
      await nextTick()
      expect(wrapper.find('[data-testid="tab-count"]').exists()).toBe(false)
      expect(wrapper.text()).toContain(
        status === 'unavailable' ? 'Нет связи' : 'Подключение…',
      )
    }
    store.commit('replaceTabCounter', { status: 'live', count: 0 })
    await nextTick()
    expect(wrapper.get('[data-testid="tab-count"]').text()).toBe('0')
    for (const [locale, label, unavailable] of [
      ['ru', 'Активные вкладки', 'Нет связи'],
      ['en', 'Active tabs', 'Disconnected'],
      ['uk', 'Активні вкладки', 'Немає з’єднання'],
    ]) {
      store.commit('setLocale', locale)
      store.commit('replaceTabCounter', { status: 'live', count: 3 })
      await nextTick()
      expect(wrapper.text()).toContain(label)
      expect(wrapper.get('[data-testid="tab-count"]').text()).toBe('3')
      store.commit('replaceTabCounter', { status: 'unavailable', count: null })
      await nextTick()
      expect(wrapper.text()).toContain(unavailable)
    }
    // Passive information does not become an extra focus target/live-region spam.
    expect(
      wrapper.find('[tabindex], [aria-live], [role="status"]').exists(),
    ).toBe(false)
    wrapper.unmount()
  })

  it('shows the shell counter only for authenticated sessions', async () => {
    const store = app()
    const wrapper = mount(TopMenu, {
      global: {
        stubs: {
          NuxtLink: true,
          LocalClock: true,
          LanguageSelect: true,
          TabCounter,
        },
      },
    })
    expect(wrapper.findComponent(TabCounter).exists()).toBe(false)
    store.commit('patchSession', {
      status: 'authenticated',
      user: { username: 'demo' },
    })
    await nextTick()
    expect(wrapper.findComponent(TabCounter).exists()).toBe(true)
    store.commit('clearProtectedState', 'SIGNED_OUT')
    await nextTick()
    expect(wrapper.findComponent(TabCounter).exists()).toBe(false)
    expect(store.state.tabCounter).toEqual({ status: 'idle', count: null })
    wrapper.unmount()
  })
})
