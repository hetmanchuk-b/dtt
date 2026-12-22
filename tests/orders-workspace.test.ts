// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { computed, nextTick, reactive } from 'vue'
import type { LocationQuery } from 'vue-router'
import type { InitialOrderSelection } from '../app/inventory/order-detail'
import OrdersWorkspace from '../app/components/OrdersWorkspace.vue'
import { createAppStore } from '../app/store'
import { parseInventory } from '../app/inventory/state'

const routeHooks = vi.hoisted(() => ({
  leave: undefined as undefined | ((to: object) => void),
}))
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  onBeforeRouteUpdate: vi.fn(),
  onBeforeRouteLeave: (callback: typeof routeHooks.leave) => {
    const previous = routeHooks.leave
    routeHooks.leave = (to) => {
      previous?.(to)
      callback?.(to)
    }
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
function setup(
  query: LocationQuery = {},
  initialSelection?: InitialOrderSelection,
) {
  routeHooks.leave = undefined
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
  const addOrder = vi.fn((order: typeof first) =>
    store.commit('replaceInventory', {
      ...store.state.inventory,
      orders: [
        ...store.state.inventory.orders.filter((item) => item.id !== order.id),
        order,
      ],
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
  const route = reactive({ path: '/orders', query, hash: '' })
  const navigate = vi.fn(async (to: { query: LocationQuery }) => {
    route.query = to.query
    await nextTick()
  })
  let completeNavigation: ((to: object) => void) | undefined
  const router = {
    push: navigate,
    replace: navigate,
    afterEach: (callback: (to: object) => void) => {
      completeNavigation = callback
      return vi.fn()
    },
  }
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => router)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useNuxtApp', () => ({
    $store: store,
    $inventory: { load, removeOrder, addOrder },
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
  const revokeNavigation = vi.fn()
  let navigationIntent!: (to: object) => void
  const destination = {}
  vi.stubGlobal(
    'addRouteMiddleware',
    (_name: string, callback: (to: object) => void) => {
      navigationIntent = callback
      return revokeNavigation
    },
  )
  const wrapper = mount(OrdersWorkspace, {
    attachTo: document.body,
    props: { initialSelection },
  })
  wrappers.push(wrapper)
  return {
    wrapper,
    route,
    router,
    store,
    raw,
    load,
    removeOrder,
    addOrder,
    unauthenticated,
    invalidated,
    navigationIntent: () => navigationIntent(destination),
    completeNavigation: () => completeNavigation?.(destination),
    revokeNavigation,
  }
}
describe('Orders workspace', () => {
  it('creates a product in the opened order without changing its URL and retains acknowledged contents after a list read failure', async () => {
    const h = setup(
      { order: '1', keep: 'yes' },
      {
        state: { id: 1, status: 'ready', order: { ...first, products: [] } },
        missing: false,
      },
    )
    await flushPromises()
    const product = {
      id: 21,
      title: 'Manual product',
      serialNumber: '001-AB',
      isNew: 0,
      type: 'Monitors',
      order: 1,
      orderTitle: first.title,
      guarantee: { start: '2024-02-29', end: '2030-01-01' },
      price: [
        { symbol: 'USD', value: '0.10' },
        { symbol: 'UAH', value: '9.99' },
      ],
    }
    const order = {
      ...first,
      productCount: 1,
      totals: { USD: '0.10', UAH: '9.99' },
      products: [product],
    }
    h.raw.mockImplementation(async (path) =>
      path.endsWith('/products')
        ? ({ status: 201, _data: { product, order } } as never)
        : ({ status: 503, _data: {} } as never),
    )
    h.load.mockImplementation(async () => {
      h.store.commit('replaceInventory', {
        ...h.store.state.inventory,
        activity: { resource: 'orders', status: 'error', navigation: false },
      })
      return false
    })
    await h.wrapper.get('[data-testid="add-product"]').trigger('click')
    const dialog = h.wrapper.get('[data-testid="product-create-dialog"]')
    for (const [name, value] of Object.entries({
      title: product.title,
      type: 'Monitors',
      serialNumber: '001-AB',
      isNew: '0',
      guaranteeStart: '2024-02-29',
      guaranteeEnd: '2030-01-01',
      USD: '0.1',
      UAH: '9.99',
    }))
      await dialog.get(`[name="${name}"]`).setValue(value)
    await dialog.get('form').trigger('submit')
    await flushPromises()
    expect(h.addOrder).toHaveBeenCalledOnce()
    expect(h.route.query).toEqual({ order: '1', keep: 'yes' })
    expect(h.router.push).not.toHaveBeenCalled()
    expect(h.wrapper.get('[data-detail-product-id="21"]').text()).toContain(
      'Manual product',
    )
    expect(h.wrapper.get('[data-testid="order-details"]').text()).toContain(
      '0.10 USD',
    )
    expect(
      h.wrapper.get('[data-testid="product-create-refresh-warning"]').exists(),
    ).toBe(true)
    expect(
      h.wrapper.get('[data-testid="product-create-detail-warning"]').exists(),
    ).toBe(true)
    expect(
      h.store.state.inventory.orders.find((item) => item.id === 1)
        ?.productCount,
    ).toBe(1)
    expect((dialog.element as HTMLDialogElement).open).toBe(false)
    const detailRetry = h.wrapper.get<HTMLButtonElement>(
      '[data-testid="product-create-detail-warning"] button',
    )
    detailRetry.element.focus()
    h.raw.mockResolvedValueOnce({ status: 200, _data: { order } } as never)
    await detailRetry.trigger('click')
    await flushPromises()
    expect(
      h.wrapper.find('[data-testid="product-create-detail-warning"]').exists(),
    ).toBe(false)
    expect(document.activeElement).toBe(
      h.wrapper.get('[data-testid="order-details"] h2').element,
    )
    expect(h.wrapper.get('[data-detail-product-id="21"]').text()).toContain(
      'Manual product',
    )
  })
  it('recovers a missing parent after product POST without leaving focus on the body', async () => {
    const h = setup(
      { order: '1', keep: 'yes' },
      {
        state: { id: 1, status: 'ready', order: { ...first, products: [] } },
        missing: false,
      },
    )
    await flushPromises()
    await h.wrapper.get('[data-testid="add-product"]').trigger('click')
    const dialog = h.wrapper.get('[data-testid="product-create-dialog"]')
    for (const [name, value] of Object.entries({
      title: 'Created',
      type: 'Monitors',
      serialNumber: '0',
      guaranteeStart: '2024-02-29',
      guaranteeEnd: '2024-02-29',
      USD: '0',
      UAH: '0',
    }))
      await dialog.get(`[name="${name}"]`).setValue(value)
    h.raw.mockResolvedValueOnce({ status: 404, _data: {} } as never)
    await dialog.get('form').trigger('submit')
    await flushPromises()
    expect(h.wrapper.find('[data-testid="order-details"]').exists()).toBe(false)
    expect(h.route.query).toEqual({ keep: 'yes' })
    expect(h.removeOrder).toHaveBeenCalledWith(1)
    expect(h.wrapper.text()).toContain('Приход больше недоступен.')
    expect(document.activeElement).toBe(h.wrapper.get('.orders-title').element)
  })
  it('early navigation intent closes a product form and blocks opening another while session validation waits', async () => {
    const h = setup(
      { order: '1' },
      {
        state: { id: 1, status: 'ready', order: { ...first, products: [] } },
        missing: false,
      },
    )
    await flushPromises()
    await h.wrapper.get('[data-testid="add-product"]').trigger('click')
    expect(
      h.wrapper.get<HTMLDialogElement>('[data-testid="product-create-dialog"]')
        .element.open,
    ).toBe(true)
    h.navigationIntent()
    await nextTick()
    expect(
      h.wrapper.get<HTMLDialogElement>('[data-testid="product-create-dialog"]')
        .element.open,
    ).toBe(false)
    expect(
      h.wrapper.get('[data-testid="add-product"]').attributes('disabled'),
    ).toBeDefined()
    expect(h.raw).not.toHaveBeenCalled()
    h.completeNavigation()
    await nextTick()
    expect(
      h.wrapper.get('[data-testid="add-product"]').attributes('disabled'),
    ).toBeUndefined()
  })
  it('creates once, retains a known empty order on read failure and opens its query preserving other intent', async () => {
    const h = setup({ keep: 'yes' })
    h.route.hash = '#content'
    await flushPromises()
    const created = { ...first, id: 42, title: 'Created' }
    h.raw.mockResolvedValueOnce({
      status: 201,
      _data: { order: created },
    } as never)
    h.load.mockResolvedValue(false)
    await h.wrapper.get('[data-testid="add-order"]').trigger('click')
    const dialog = h.wrapper.get('[data-testid="order-create-dialog"]')
    await dialog.get('[name="title"]').setValue('Created')
    await dialog.get('[name="date"]').setValue('2024-02-29')
    await dialog.get('form').trigger('submit')
    await flushPromises()
    expect(h.addOrder).toHaveBeenCalledExactlyOnceWith(created)
    expect(h.router.push).toHaveBeenCalledWith({
      path: '/orders',
      query: { keep: 'yes', order: '42' },
      hash: '#content',
    })
    expect(h.store.state.inventory.orders).toContainEqual(created)
    expect(h.wrapper.text()).toContain(
      'Приход создан, но обновить список не удалось.',
    )
    expect(h.load).toHaveBeenCalledWith('orders', { preserve: true })
    const warning = h.wrapper.get('.alert-warning')
    h.load.mockResolvedValue(true)
    await warning.get('button').trigger('click')
    await flushPromises()
    expect(h.wrapper.find('.alert-warning').exists()).toBe(false)
    expect(document.activeElement).toBe(h.wrapper.get('.orders-title').element)
  })
  it('revokes pending creation after same-page query updates and session invalidation', async () => {
    const h = setup()
    await flushPromises()
    let release!: (value: unknown) => void
    h.raw.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve
      }) as never,
    )
    await h.wrapper.get('[data-testid="add-order"]').trigger('click')
    let dialog = h.wrapper.get('[data-testid="order-create-dialog"]')
    await dialog.get('[name="title"]').setValue('Created')
    await dialog.get('[name="date"]').setValue('2024-02-29')
    await dialog.get('form').trigger('submit')
    // Intent must be revoked before an asynchronous session guard commits URL.
    h.navigationIntent()
    h.route.query = { keep: 'new' }
    await nextTick()
    release({
      status: 201,
      _data: { order: { ...first, id: 42, title: 'Created' } },
    })
    await flushPromises()
    expect(h.addOrder).not.toHaveBeenCalled()
    expect(h.route.query).toEqual({ keep: 'new' })
    expect(
      h.wrapper.get('[data-testid="add-order"]').attributes('disabled'),
    ).toBeDefined()
    h.completeNavigation()
    await nextTick()
    await h.wrapper.get('[data-testid="add-order"]').trigger('click')
    h.unauthenticated()
    await nextTick()
    dialog = h.wrapper.get('[data-testid="order-create-dialog"]')
    expect((dialog.element as HTMLDialogElement).open).toBe(false)
  })
  it('opens initial query intent, switches and closes through URL without dropping other query or hash', async () => {
    const { wrapper, route, router, raw } = setup({ order: '1', keep: 'yes' })
    route.hash = '#details'
    await flushPromises()
    expect(wrapper.get('[data-testid="order-details"] h2').text()).toBe(
      first.title,
    )
    await wrapper.get('[data-order-id="2"] .order-select').trigger('click')
    await flushPromises()
    expect(router.push).toHaveBeenCalledWith({
      path: '/orders',
      query: { order: '2', keep: 'yes' },
      hash: '#details',
    })
    expect(wrapper.get('[data-testid="order-details"] h2').text()).toBe(
      second.title,
    )
    await wrapper.get('.close-details').trigger('click')
    await flushPromises()
    expect(route.query).toEqual({ keep: 'yes' })
    expect(route.hash).toBe('#details')
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(false)
    const reads = raw.mock.calls.length
    route.query = { order: '1', keep: 'yes' }
    await flushPromises()
    expect(wrapper.get('[data-testid="order-details"] h2').text()).toBe(
      first.title,
    )
    expect(raw.mock.calls.length).toBeGreaterThan(reads)
  })
  it('hydrates server-loaded details without refetching or sharing the initial object', async () => {
    const initial = {
      id: 1,
      status: 'ready' as const,
      order: { ...first, products: [] },
    }
    const { wrapper, raw, route } = setup(
      { order: '1' },
      { state: initial, missing: false },
    )
    await flushPromises()
    expect(raw).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="order-details"] h2').text()).toBe(
      first.title,
    )
    route.query = {}
    await flushPromises()
    expect(initial.id).toBe(1)
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(false)
  })
  it('cleans invalid and SSR-missing selections without detail reads or repeated notices', async () => {
    const invalid = setup({ order: ['1', '2'], keep: 'yes' })
    await flushPromises()
    expect(invalid.route.query).toEqual({ keep: 'yes' })
    expect(invalid.raw).not.toHaveBeenCalled()
    const missing = setup(
      { order: '999', keep: 'yes' },
      { state: { id: null, status: 'idle', order: null }, missing: true },
    )
    await flushPromises()
    expect(missing.route.query).toEqual({ keep: 'yes' })
    expect(missing.wrapper.text()).toContain('Приход больше недоступен.')
    expect(missing.raw).not.toHaveBeenCalled()
  })
  it('discards delayed details after URL switch/close and clears missing selections with replace', async () => {
    const { wrapper, route, raw, router } = setup()
    let release!: (value: unknown) => void
    raw.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve
      }) as never,
    )
    route.query = { order: '1' }
    await nextTick()
    route.query = { order: '2' }
    await flushPromises()
    expect(wrapper.get('[data-testid="order-details"] h2').text()).toBe(
      second.title,
    )
    release({ status: 200, _data: { order: { ...first, products: [] } } })
    await flushPromises()
    expect(wrapper.get('[data-testid="order-details"] h2').text()).toBe(
      second.title,
    )
    raw.mockResolvedValueOnce({ status: 404, _data: {} } as never)
    route.query = { order: '999', keep: 'yes' }
    await flushPromises()
    expect(router.replace).toHaveBeenCalledWith({
      path: '/orders',
      query: { keep: 'yes' },
      hash: '',
    })
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('Приход больше недоступен.')
  })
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
            serialNumber: String(isNew + 100),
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
    const dialog = wrapper.get('[data-testid="order-delete-dialog"]')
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
  it('renders order details as a modal overlay on narrow screens and restores scroll on close', async () => {
    const media = {
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }
    vi.stubGlobal('matchMedia', () => media)
    document.body.style.overflow = 'auto'
    const { wrapper } = setup()
    await wrapper.find('[data-order-id="1"] button').trigger('click')
    await flushPromises()
    const details = wrapper.get('[data-testid="order-details"]')
    expect(details.attributes('role')).toBe('dialog')
    expect(details.attributes('aria-modal')).toBe('true')
    expect(document.body.style.overflow).toBe('hidden')
    await wrapper.get('[data-testid="order-details-overlay"]').trigger('click')
    await flushPromises()
    expect(wrapper.find('[data-testid="order-details"]').exists()).toBe(false)
    expect(document.body.style.overflow).toBe('auto')
  })
})
