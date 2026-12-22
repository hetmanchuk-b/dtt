// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { computed, nextTick, createSSRApp } from 'vue'
import { mount, flushPromises } from '@vue/test-utils'
import { renderToString } from 'vue/server-renderer'
import OverviewWorkspace from '../app/components/OverviewWorkspace.vue'
import ProductTypeChart from '../app/components/ProductTypeChart.vue'
import { overviewSummary } from '../app/inventory/overview'
import {
  createInventoryState,
  type InventoryState,
} from '../app/inventory/state'
import { createAppStore } from '../app/store'

const mocks = vi.hoisted(() => ({ create: vi.fn() }))
vi.mock('../app/inventory/product-type-chart', () => ({
  createProductTypeChart: mocks.create,
}))
vi.mock('../app/inventory/warehouse-map', () => ({
  createWarehouseMap: () => ({ update: vi.fn(), destroy: vi.fn() }),
}))
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  onBeforeRouteLeave: vi.fn(),
  useRoute: () => ({ path: '/overview' }),
  useRouter: () => ({ afterEach: () => () => {} }),
}))
const wrappers: ReturnType<typeof mount>[] = []
const ready = (types: string[] = ['Monitors', 'Laptops', 'Monitors']) =>
  ({
    ...createInventoryState(),
    resource: 'products',
    status: 'ready',
    products: types.map((type, i) => ({ id: i + 1, type })),
  }) as InventoryState
function environment(initial = ready()) {
  const store = createAppStore()
  store.commit('replaceInventory', initial)
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useNuxtApp', () => ({
    $store: store,
    $inventory: { load: vi.fn(), clear: vi.fn() },
    $session: {
      contextVersion: () => 0,
      onInvalidated: () => () => {},
      unauthenticated: vi.fn(),
    },
  }))
  vi.stubGlobal('useRequestFetch', () => ({ raw: vi.fn() }))
  const media = {
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }
  vi.stubGlobal('matchMedia', () => media)
  return { store, media }
}
function mountChart() {
  const env = environment()
  const instance = { update: vi.fn(), destroy: vi.fn() }
  mocks.create.mockReturnValue(instance)
  const wrapper = mount(ProductTypeChart, {
    props: { groups: [{ type: 'Monitors', count: 2 }] },
  })
  wrappers.push(wrapper)
  return { ...env, wrapper, instance }
}
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

describe('Overview read model', () => {
  it('groups the full ready product list deterministically without mutation, including arbitrary types', () => {
    const state = ready(['Z', '__proto__', 'A', 'Z', 'a', ''])
    const before = JSON.stringify(state)
    const model = overviewSummary(state)!
    expect(model).toEqual({
      total: 6,
      groups: [
        { type: '', count: 1 },
        { type: 'A', count: 1 },
        { type: 'Z', count: 2 },
        { type: '__proto__', count: 1 },
        { type: 'a', count: 1 },
      ],
    })
    expect(
      overviewSummary({ ...state, products: [...state.products].reverse() }),
    ).toEqual(model)
    expect(model.groups.reduce((sum, group) => sum + group.count, 0)).toBe(
      model.total,
    )
    expect(JSON.stringify(state)).toBe(before)
    expect(overviewSummary(ready(['New type']))).toEqual({
      total: 1,
      groups: [{ type: 'New type', count: 1 }],
    })
  })
  it('distinguishes empty success from idle/pending/error/unrelated data', () => {
    expect(overviewSummary(ready([]))).toEqual({ total: 0, groups: [] })
    for (const state of [
      createInventoryState(),
      { ...ready(), status: 'pending' },
      { ...ready(), status: 'error' },
      { ...ready(), resource: 'orders' },
    ] as InventoryState[])
      expect(overviewSummary(state)).toBeNull()
  })
})
describe('Overview workspace', () => {
  it('renders a complete semantic SSR summary in every locale without importing the chart', async () => {
    const { store } = environment()
    for (const [locale, title] of [
      ['ru', 'Продукты по типам'],
      ['en', 'Products by type'],
      ['uk', 'Продукти за типами'],
    ]) {
      store.commit('patchPreferences', { locale, productType: 'Laptops' })
      const html = await renderToString(createSSRApp(OverviewWorkspace))
      expect(html).toContain(title)
      expect(html).toContain('data-testid="overview-total"')
      expect(html).toContain('Monitors')
      expect(html).toContain('Laptops')
      expect(html).toContain('scope="row"')
      expect(html).toContain('aria-hidden="true"')
    }
    expect(mocks.create).not.toHaveBeenCalled()
  })
  it('ignores the Products filter, updates changed types, and never calls an empty loading/error read current', async () => {
    const { store } = environment()
    const wrapper = mount(OverviewWorkspace, {
      global: { stubs: { ProductTypeChart: true } },
    })
    wrappers.push(wrapper)
    store.commit('patchPreferences', { productType: 'Laptops' })
    await nextTick()
    expect(wrapper.find('[data-testid="overview-total"]').text()).toContain('3')
    expect(wrapper.findAll('[data-product-type]')).toHaveLength(2)
    store.commit('replaceInventory', ready(['Other']))
    await nextTick()
    expect(
      wrapper.find('[data-product-type]').attributes('data-product-type'),
    ).toBe('Other')
    for (const state of [
      { ...ready([]), status: 'pending' },
      { ...ready([]), status: 'error' },
      { ...ready([]), resource: 'orders' },
    ] as InventoryState[]) {
      store.commit('replaceInventory', state)
      await nextTick()
      expect(wrapper.find('[data-testid="overview-summary"]').exists()).toBe(
        false,
      )
      expect(wrapper.text()).not.toContain('Продуктов пока нет.')
    }
    store.commit('replaceInventory', ready([]))
    await nextTick()
    expect(wrapper.text()).toContain('Количество продуктов: 0')
    expect(wrapper.text()).toContain('Продуктов пока нет.')
    expect(wrapper.findComponent(ProductTypeChart).exists()).toBe(false)
  })
})
describe('Lazy chart lifecycle', () => {
  it('creates once, updates the same instance for data/locale/motion and cleans up listeners', async () => {
    const { wrapper, instance, store, media } = mountChart()
    await flushPromises()
    expect(mocks.create).toHaveBeenCalledTimes(1)
    expect(wrapper.attributes('data-chart-status')).toBe('ready')
    expect(wrapper.find('canvas').attributes('aria-hidden')).toBe('true')
    await wrapper.setProps({ groups: [{ type: 'Changed', count: 4 }] })
    store.commit('patchPreferences', { locale: 'en' })
    await nextTick()
    expect(instance.update).toHaveBeenLastCalledWith(
      expect.objectContaining({
        locale: 'en',
        label: 'Products',
        groups: [{ type: 'Changed', count: 4 }],
      }),
    )
    media.matches = true
    media.addEventListener.mock.calls[0]![1]()
    await nextTick()
    expect(instance.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ reducedMotion: true }),
    )
    wrapper.unmount()
    expect(instance.destroy).toHaveBeenCalledTimes(1)
    expect(media.removeEventListener).toHaveBeenCalledWith(
      'change',
      media.addEventListener.mock.calls[0]![1],
    )
  })
  it('keeps failures local and retries creation and failed updates', async () => {
    const { wrapper, instance, store } = mountChart()
    mocks.create.mockImplementationOnce(() => {
      throw new Error('render unavailable')
    })
    await flushPromises()
    expect(wrapper.attributes('data-chart-status')).toBe('error')
    await wrapper.find('[data-testid="chart-retry"]').trigger('click')
    await flushPromises()
    expect(wrapper.attributes('data-chart-status')).toBe('ready')
    instance.update.mockImplementationOnce(() => {
      throw new Error('update failed')
    })
    store.commit('patchPreferences', { locale: 'uk' })
    await nextTick()
    expect(instance.destroy).toHaveBeenCalledTimes(1)
    expect(wrapper.attributes('data-chart-status')).toBe('error')
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(wrapper.attributes('data-chart-status')).toBe('ready')
  })
  it('ignores late library resolution after disposal and uses latest props while loading', async () => {
    const { wrapper } = mountChart()
    wrapper.unmount()
    await flushPromises()
    expect(mocks.create).not.toHaveBeenCalled()
    const next = mountChart()
    await next.wrapper.setProps({ groups: [{ type: 'Latest', count: 9 }] })
    await flushPromises()
    expect(mocks.create).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ groups: [{ type: 'Latest', count: 9 }] }),
    )
  })
  it('skips identical updates and defers updates while leaving until leaving resets', async () => {
    const { wrapper, instance } = mountChart()
    await flushPromises()
    expect(mocks.create).toHaveBeenCalledTimes(1)
    await wrapper.setProps({ groups: [{ type: 'Monitors', count: 2 }] })
    await nextTick()
    expect(instance.update).not.toHaveBeenCalled()
    await wrapper.setProps({ leaving: true })
    await wrapper.setProps({ groups: [{ type: 'Laptops', count: 5 }] })
    await nextTick()
    expect(instance.update).not.toHaveBeenCalled()
    await wrapper.setProps({ leaving: false })
    await nextTick()
    expect(instance.update).toHaveBeenCalledTimes(1)
    expect(instance.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ groups: [{ type: 'Laptops', count: 5 }] }),
    )
  })
})
