// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { computed, nextTick } from 'vue'
import OrdersWorkspace from '../app/components/OrdersWorkspace.vue'
import { createAppStore } from '../app/store'
import { parseInventory } from '../app/inventory/state'

const first = {
  id: 1,
  title: 'Long order title',
  date: '2024-02-29T00:00:00.000Z',
  productCount: 0,
  totals: { USD: '0.00', UAH: '0.00' },
}
const second = { ...first, id: 2, title: 'Another order' }
const wrappers: ReturnType<typeof mount>[] = []
afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount())
  wrappers.length = 0
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})
function setup() {
  const store = createAppStore()
  store.commit('patchSession', { status: 'authenticated' })
  store.commit(
    'replaceInventory',
    parseInventory('orders', { orders: [first, second] }),
  )
  const invalidated = new Set<() => void>()
  const load = vi.fn()
  const unauthenticated = vi.fn(() => {
    store.commit('clearProtectedState', null)
    invalidated.forEach((callback) => callback())
  })
  const raw = vi.fn(async (path: string) => ({
    status: 200,
    _data: {
      order: { ...(path.endsWith('/1') ? first : second), products: [] },
    },
  }))
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useNuxtApp', () => ({
    $store: store,
    $inventory: { load },
    $session: {
      unauthenticated,
      onInvalidated: (callback: () => void) => {
        invalidated.add(callback)
        return () => invalidated.delete(callback)
      },
    },
  }))
  vi.stubGlobal('useRequestFetch', () => ({ raw }))
  const wrapper = mount(OrdersWorkspace, { attachTo: document.body })
  wrappers.push(wrapper)
  return { wrapper, store, raw, load, unauthenticated, invalidated }
}
describe('Orders workspace', () => {
  it('opens details independently, returns focus on close and translates reactively', async () => {
    const { wrapper, store } = setup()
    const trigger = wrapper.find('[data-order-id="1"] button')
    expect(trigger.attributes('aria-expanded')).toBe('false')
    await trigger.trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-order-id]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="order-details"]').text()).toContain(
      'В этом приходе нет продуктов.',
    )
    expect(document.activeElement).toBe(
      wrapper.find('[data-testid="order-details"] h2').element,
    )
    expect(trigger.attributes('aria-expanded')).toBe('true')
    for (const [locale, text] of [
      ['en', 'This order has no products.'],
      ['uk', 'У цьому надходженні немає продуктів.'],
    ]) {
      store.commit('patchPreferences', { locale })
      await nextTick()
      expect(wrapper.text()).toContain(text)
    }
    await wrapper
      .find('[data-testid="order-details"]')
      .trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(false)
    expect(document.activeElement).toBe(trigger.element)
  })
  it('preserves the list on detail failure and retries without a list reload', async () => {
    const { wrapper, raw, load } = setup()
    raw.mockResolvedValueOnce({ status: 503, _data: {} } as never)
    await wrapper.find('[data-order-id="1"] button').trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').text()).toContain(
      'Не удалось загрузить состав',
    )
    expect(wrapper.findAll('[data-order-id]')).toHaveLength(2)
    expect(load).not.toHaveBeenCalled()
    const retry = wrapper.find<HTMLButtonElement>(
      '[data-testid="order-details"] .p-4 button',
    )
    retry.element.focus()
    await retry.trigger('click')
    await flushPromises()
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    expect(document.activeElement).toBe(
      wrapper.find('[data-testid="order-details"] h2').element,
    )
  })
  it('repairs focus when background refresh removes a focused Retry button', async () => {
    const { wrapper, store, raw } = setup()
    raw.mockResolvedValueOnce({ status: 503, _data: {} } as never)
    await wrapper.find('[data-order-id="1"] button').trigger('click')
    await flushPromises()
    wrapper
      .find<HTMLButtonElement>('[data-testid="order-details"] .p-4 button')
      .element.focus()
    store.commit('replaceInventory', {
      resource: 'orders',
      status: 'pending',
      orders: [],
      products: [],
    })
    await nextTick()
    expect(document.activeElement).toBe(
      wrapper.find('[data-testid="order-details"] h2').element,
    )
  })
  it('revalidates selection after list refresh and clears a vanished order', async () => {
    const { wrapper, store, raw } = setup()
    await wrapper.find('[data-order-id="1"] button').trigger('click')
    await flushPromises()
    store.commit('replaceInventory', {
      resource: null,
      status: 'idle',
      orders: [],
      products: [],
    })
    store.commit('replaceInventory', {
      resource: 'orders',
      status: 'pending',
      orders: [],
      products: [],
    })
    store.commit(
      'replaceInventory',
      parseInventory('orders', { orders: [first, second] }),
    )
    await flushPromises()
    expect(raw).toHaveBeenCalledTimes(2)
    store.commit(
      'replaceInventory',
      parseInventory('orders', { orders: [second] }),
    )
    await nextTick()
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Приход больше недоступен.')
    expect(document.activeElement).toBe(wrapper.find('h1').element)
  })
  it('recovers from detail 404, invalidates 401 and cleans up subscriptions', async () => {
    const { wrapper, raw, load, unauthenticated, invalidated } = setup()
    raw.mockResolvedValueOnce({ status: 404, _data: {} } as never)
    await wrapper.find('[data-order-id="1"] button').trigger('click')
    await flushPromises()
    expect(load).toHaveBeenCalledWith('orders')
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(false)
    raw.mockResolvedValueOnce({ status: 401, _data: {} } as never)
    await wrapper.find('[data-order-id="2"] button').trigger('click')
    await flushPromises()
    expect(unauthenticated).toHaveBeenCalledOnce()
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-order-id]')).toHaveLength(0)
    wrapper.unmount()
    wrappers.pop()
    expect(invalidated.size).toBe(0)
  })
})
