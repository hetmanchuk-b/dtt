// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { computed, nextTick } from 'vue'
import OrdersWorkspace from '../app/components/OrdersWorkspace.vue'
import { createAppStore } from '../app/store'
import { parseInventory } from '../app/inventory/state'

const routeHooks = vi.hoisted(() => ({
  leave: undefined as undefined | ((to: object) => void),
}))
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  onBeforeRouteLeave: (callback: typeof routeHooks.leave) => {
    routeHooks.leave = callback
  },
  useRouter: () => ({ afterEach: () => () => {} }),
}))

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
  const removeOrder = vi.fn((id: number) =>
    store.commit('replaceInventory', {
      ...store.state.inventory,
      orders: store.state.inventory.orders.filter((order) => order.id !== id),
      products: store.state.inventory.products.filter(
        (product) => product.order !== id,
      ),
    }),
  )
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
    $inventory: { load, removeOrder },
    $session: {
      unauthenticated,
      contextVersion: () => 0,
      onInvalidated: (callback: () => void) => {
        invalidated.add(callback)
        return () => invalidated.delete(callback)
      },
    },
  }))
  vi.stubGlobal('useRequestFetch', () => ({ raw }))
  const wrapper = mount(OrdersWorkspace, { attachTo: document.body })
  wrappers.push(wrapper)
  return {
    wrapper,
    store,
    raw,
    load,
    removeOrder,
    unauthenticated,
    invalidated,
  }
}
describe('Orders workspace', () => {
  it('shows both product conditions in opened details and translates them without changing titles', async () => {
    const { wrapper, store, raw } = setup()
    raw.mockResolvedValueOnce({
      status: 200,
      _data: {
        order: {
          ...first,
          productCount: 2,
          products: [0, 1].map((isNew) => ({
            id: isNew + 1,
            title: `Product ${isNew}`,
            isNew,
            type: 'Monitors',
            order: 1,
            orderTitle: first.title,
            serialNumber: isNew + 100,
            guarantee: { start: '2024-02-29', end: '2030-01-01' },
            price: [
              { value: '0.00', symbol: 'USD' },
              { value: '0.00', symbol: 'UAH' },
            ],
          })),
        },
      },
    } as never)
    await wrapper.get('[data-order-id="1"] .order-select').trigger('click')
    await flushPromises()
    for (const [locale, used, fresh] of [
      ['ru', 'Б/У', 'Новый'],
      ['en', 'Used', 'New'],
      ['uk', 'Вживаний', 'Новий'],
    ]) {
      store.commit('patchPreferences', { locale })
      await nextTick()
      const panel = wrapper.get('[data-testid="order-details"]')
      expect(
        panel
          .findAll('[data-testid="product-condition"]')
          .map((node) => node.text()),
      ).toEqual([used, fresh])
      expect(panel.findAll('h3').map((node) => node.text())).toEqual([
        'Product 0',
        'Product 1',
      ])
      expect(panel.text()).toContain('SN-100')
    }
  })
  it('keeps selected outgoing details while disabling old mutation actions', async () => {
    const { wrapper, store, raw } = setup()
    await wrapper.find('[data-order-id="1"] .order-select').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(true)
    const to = {}
    routeHooks.leave!(to)
    store.commit('replaceInventory', {
      ...store.state.inventory,
      activity: { resource: 'products', status: 'pending', navigation: true },
    })
    await nextTick()
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(true)
    expect(
      wrapper
        .find('[data-order-id="1"] .order-select')
        .attributes('aria-expanded'),
    ).toBe('true')
    expect(
      wrapper.find('[data-delete-order-id="1"]').attributes('disabled'),
    ).toBeDefined()
    expect(wrapper.find('.close-details').attributes('disabled')).toBeDefined()
    await wrapper
      .get('[data-testid="order-details"]')
      .trigger('keydown', { key: 'Escape' })
    await wrapper.get('.close-details').trigger('click')
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(true)
    const calls = raw.mock.calls.length
    await wrapper.find('[data-delete-order-id="1"]').trigger('click')
    expect(raw.mock.calls).toHaveLength(calls)
  })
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
  it('clears selected deleted content and retains local removal when reconciliation fails', async () => {
    const { wrapper, raw, load, removeOrder, store } = setup()
    await wrapper.find('[data-order-id="1"] .order-select').trigger('click')
    await flushPromises()
    await wrapper.find('[data-delete-order-id="1"]').trigger('click')
    await flushPromises()
    load.mockResolvedValue(false)
    raw.mockResolvedValueOnce({
      status: 200,
      _data: { deleted: true },
    } as never)
    await wrapper.find('[data-testid="confirm-order-delete"]').trigger('click')
    await flushPromises()
    expect(removeOrder).toHaveBeenCalledExactlyOnceWith(1)
    expect(store.state.inventory.orders.map((order) => order.id)).toEqual([2])
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Подтверждённые удаления сохранены')
    expect(load).toHaveBeenCalledWith('orders', { preserve: true })
    const retry = wrapper.find<HTMLButtonElement>('.alert-warning button')
    retry.element.focus()
    load.mockResolvedValue(true)
    await retry.trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(wrapper.find('h1').element)
  })
  it('offers modal retry when a background list failure interrupts confirmation loading', async () => {
    const { wrapper, store } = setup()
    await wrapper.find('[data-delete-order-id="1"]').trigger('click')
    await flushPromises()
    store.commit('replaceInventory', {
      resource: 'orders',
      status: 'pending',
      orders: [],
      products: [],
    })
    store.commit('replaceInventory', {
      resource: 'orders',
      status: 'error',
      orders: [],
      products: [],
    })
    await nextTick()
    const dialog = wrapper.find('dialog')
    expect(dialog.find('[role="alert"]').text()).toContain(
      'Не удалось загрузить состав',
    )
    expect(dialog.find('.dialog-content button').text()).toBe(
      'Повторить загрузку',
    )
    await dialog.find('.dialog-content button').trigger('click')
    await flushPromises()
    expect(
      dialog
        .find('[data-testid="confirm-order-delete"]')
        .attributes('disabled'),
    ).toBeUndefined()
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
