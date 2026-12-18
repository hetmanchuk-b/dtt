// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { reactive, nextTick } from 'vue'
import AppNavigation from '../app/components/AppNavigation.vue'
import { createAppStore } from '../app/store'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})
describe('navigation disclosure lifecycle', () => {
  it('preserves keyboard intent during queued resize and removes the media listener', async () => {
    const store = createAppStore()
    const route = reactive({ path: '/orders' })
    vi.stubGlobal('useNuxtApp', () => ({ $store: store }))
    vi.stubGlobal('useRoute', () => route)
    const media = {
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }
    vi.spyOn(window, 'matchMedia').mockReturnValue(
      media as unknown as MediaQueryList,
    )
    const wrapper = mount(AppNavigation, {
      attachTo: document.body,
      global: {
        stubs: {
          NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
        },
      },
    })
    const change = media.addEventListener.mock.calls[0]![1] as () => void
    await wrapper.find('button').trigger('click')
    const link = wrapper.find('a').element as HTMLAnchorElement
    link.focus()
    media.matches = true
    change()
    await nextTick()
    expect(wrapper.find('button').attributes('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(link)
    await wrapper.find('a').trigger('keydown', { key: 'Escape' })
    expect(wrapper.find('button').attributes('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(wrapper.find('button').element)
    await wrapper.find('button').trigger('click')
    route.path = '/products'
    await nextTick()
    expect(wrapper.find('button').attributes('aria-expanded')).toBe('false')
    wrapper.unmount()
    expect(media.removeEventListener).toHaveBeenCalledWith('change', change)
  })
})
