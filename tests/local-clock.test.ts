// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { renderToString } from 'vue/server-renderer'
import { createSSRApp } from 'vue'
import LocalClock from '../app/components/LocalClock.vue'
import { createAppStore } from '../app/store'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})
describe('local clock lifecycle', () => {
  it('renders the same placeholder on SSR without creating timers', async () => {
    const store = createAppStore()
    vi.stubGlobal('useNuxtApp', () => ({ $store: store }))
    const interval = vi.spyOn(globalThis, 'setInterval')
    const html = await renderToString(createSSRApp(LocalClock))
    expect(html).toContain('data-testid="clock-placeholder"')
    expect(html).not.toContain('<time')
    expect(interval).not.toHaveBeenCalled()
  })
  it('starts after mount, updates time/locale, and cleans timers/listeners', async () => {
    const store = createAppStore()
    vi.stubGlobal('useNuxtApp', () => ({ $store: store }))
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T08:00:00Z'))
    const windowRemove = vi.spyOn(window, 'removeEventListener')
    const documentRemove = vi.spyOn(document, 'removeEventListener')
    const wrapper = mount(LocalClock)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('time').attributes('datetime')).toBe(
      '2026-01-01T08:00:00.000Z',
    )
    expect(wrapper.find('[aria-live]').exists()).toBe(false)
    await vi.advanceTimersByTimeAsync(1000)
    expect(wrapper.find('time').attributes('datetime')).toBe(
      '2026-01-01T08:00:01.000Z',
    )
    store.commit('setLocale', 'en')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="clock-date"]').text()).toContain('Jan')
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
    expect(windowRemove).toHaveBeenCalledWith('pageshow', expect.any(Function))
    expect(documentRemove).toHaveBeenCalledWith(
      'visibilitychange',
      expect.any(Function),
    )
  })
})
