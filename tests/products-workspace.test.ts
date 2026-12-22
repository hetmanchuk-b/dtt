// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, nextTick } from 'vue'
import ProductsWorkspace from '../app/components/ProductsWorkspace.vue'
import ProductTable from '../app/components/ProductTable.vue'
import { createAppStore } from '../app/store'
import { createPreferencesController } from '../app/preferences/controller'
import { productTypeStorageKey } from '../app/preferences/state'
import {
  availableProductTypes,
  filterProducts,
  reconcileProductType,
} from '../app/inventory/product-filter'
import {
  createInventoryState,
  parseInventory,
  type InventoryState,
} from '../app/inventory/state'

vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  onBeforeRouteLeave: vi.fn(),
  onBeforeRouteUpdate: vi.fn(),
  useRouter: () => ({ afterEach: () => () => {} }),
}))

const products = ['Monitors', 'Laptops', 'Keyboards'].map((type, index) => ({
  id: index + 1,
  title: `Long ${type} product title`,
  isNew: index % 2,
  type,
  order: 4,
  orderTitle: 'Long unchanged order title',
  guarantee: { start: '2024-02-29', end: '2030-01-01' },
  price: [
    { symbol: 'USD', value: '0.10' },
    { symbol: 'UAH', value: '99999999999999.99' },
  ],
}))
const ready = (rows = products) =>
  parseInventory('products', { products: rows })
const wrappers: ReturnType<typeof mount>[] = []
afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount())
  wrappers.length = 0
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})
function setup(
  initial: InventoryState = ready(),
  mode: 'available' | 'missing' | 'denied' = 'available',
) {
  const store = createAppStore()
  store.commit('patchSession', { status: 'authenticated' })
  store.commit('replaceInventory', initial)
  const storage = new Map<string, string>()
  const load = vi.fn()
  const preferences = createPreferencesController({
    state: () => store.state.preferences,
    patch: (patch) => store.commit('patchPreferences', patch),
    cookie: () => {},
    storage: () => {
      if (mode === 'missing') return undefined as never
      if (mode === 'denied') throw new DOMException('denied', 'SecurityError')
      return {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => {
          storage.set(key, value)
        },
      }
    },
  })
  vi.stubGlobal('useRequestFetch', () => ({ raw: vi.fn() }))
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useNuxtApp', () => ({
    $store: store,
    $preferences: preferences,
    $inventory: { load },
    $session: { onInvalidated: () => () => {}, contextVersion: () => 0 },
  }))
  const wrapper = mount(ProductsWorkspace, {
    attachTo: document.body,
    global: {
      stubs: {
        NuxtLink: {
          props: ['to', 'prefetch'],
          template: '<a :href="to"><slot /></a>',
        },
      },
    },
  })
  wrappers.push(wrapper)
  return { store, storage, preferences, wrapper, load }
}

describe('product filtering and fallback', () => {
  it('keeps an explicit option for a restored absent type during a retained failed read', async () => {
    const initial = {
      ...ready(products.filter((product) => product.type === 'Monitors')),
      activity: {
        resource: 'products' as const,
        status: 'error' as const,
        navigation: false,
      },
    }
    const { wrapper, store } = setup(initial)
    store.commit('patchPreferences', { productType: 'Laptops' })
    await nextTick()
    expect(wrapper.get('select').element.value).toBe('Laptops')
    expect(wrapper.find('option[value="Laptops"]').exists()).toBe(true)
    expect(store.state.preferences.productType).toBe('Laptops')
    store.commit(
      'replaceInventory',
      ready(products.filter((product) => product.type === 'Monitors')),
    )
    await nextTick()
    expect(store.state.preferences.productType).toBe('all')
  })

  it('does not repair a missing saved type from a retained pending or failed snapshot', () => {
    const partial = ready(
      products.filter((product) => product.type === 'Monitors'),
    )
    for (const status of ['pending', 'error'] as const)
      expect(
        reconcileProductType(
          {
            ...partial,
            activity: { resource: 'products', status, navigation: false },
          },
          'Laptops',
        ),
      ).toBe('Laptops')
    expect(reconcileProductType(partial, 'Laptops')).toBe('all')
  })
  it('derives available types from the full inventory in stable order and never mutates it', () => {
    const inventory = ready()
    const before = JSON.stringify(inventory)
    expect(availableProductTypes([...inventory.products].reverse())).toEqual([
      'Monitors',
      'Laptops',
      'Keyboards',
    ])
    expect(filterProducts(inventory.products, 'all')).toBe(inventory.products)
    for (const type of ['Monitors', 'Laptops', 'Keyboards'] as const) {
      expect(
        filterProducts(inventory.products, type).map((product) => product.type),
      ).toEqual([type])
      expect(reconcileProductType(inventory, type)).toBe(type)
    }
    expect(filterProducts([], 'Monitors')).toEqual([])
    expect(JSON.stringify(inventory)).toBe(before)
  })
  it('repairs a missing type only with successful full product data', () => {
    for (const inventory of [
      createInventoryState(),
      { ...ready([]), status: 'pending' },
      { ...ready([]), status: 'error' },
      { ...ready([]), resource: 'orders' },
    ] as InventoryState[]) {
      expect(reconcileProductType(inventory, 'Monitors')).toBe('Monitors')
    }
    expect(reconcileProductType(ready([]), 'Monitors')).toBe('all')
    expect(reconcileProductType(ready(products.slice(1)), 'Monitors')).toBe(
      'all',
    )
    expect(reconcileProductType(ready(), 'all')).toBe('all')
  })
})
describe('Products workspace and table', () => {
  it('uses semantic headers, calendar dates and exact independent price strings', () => {
    const { wrapper } = setup()
    expect(wrapper.findAll('thead th[scope="col"]')).toHaveLength(7)
    expect(wrapper.findAll('thead th')[2]?.text()).toBe('Состояние')
    expect(
      wrapper.findAll('[data-testid="product-condition-cell"]'),
    ).toHaveLength(3)
    expect(
      wrapper.findAll('tbody th [data-testid="product-condition"]'),
    ).toHaveLength(0)
    expect(wrapper.findAll('tbody th[scope="row"]')).toHaveLength(3)
    expect(wrapper.find('caption').text()).toBe('Список продуктов')
    const scroll = wrapper.get('[data-testid="product-table-scroll"]')
    expect(scroll.attributes('aria-labelledby')).toBe(
      wrapper.get('caption').attributes('id'),
    )
    expect(scroll.attributes('aria-describedby')).toBeUndefined()
    expect(wrapper.find('.scroll-hint').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('Таблицу можно прокручивать')
    expect(
      wrapper
        .findAll('[data-testid="product-condition"]')
        .map((node) => node.text()),
    ).toEqual(['Б/У', 'Новый', 'Б/У'])
    expect(
      wrapper
        .find('[data-testid="product-table-scroll"]')
        .attributes('tabindex'),
    ).toBe('0')
    expect(wrapper.find('[data-product-id="1"]').text()).toContain('0.10 USD')
    expect(wrapper.find('[data-product-id="1"]').text()).toContain(
      '99999999999999.99 UAH',
    )
    expect(wrapper.find('time').attributes('datetime')).toBe('2024-02-29')
    expect(
      wrapper
        .findAll('[data-testid="product-title"]')
        .map((node) => node.text()),
    ).toEqual(products.map((product) => product.title))
    expect(wrapper.findAll('tbody a')).toHaveLength(products.length)
    expect(wrapper.get('[data-product-id="1"] a').attributes('href')).toBe(
      '/orders?order=4',
    )
    expect(wrapper.get('[data-product-id="1"] a').text()).toBe(
      products[0]!.orderTitle,
    )
    expect(wrapper.findAll('select')).toHaveLength(1)
  })
  it('filters locally, shows unambiguous counts and persists choices without API reads', async () => {
    const { wrapper, storage, store, load } = setup()
    const before = JSON.stringify(store.state.inventory)
    for (const type of ['Monitors', 'Laptops', 'Keyboards']) {
      await wrapper.find('select').setValue(type)
      expect(wrapper.findAll('[data-product-id]')).toHaveLength(1)
      expect(wrapper.find('[data-testid="product-result-count"]').text()).toBe(
        'Показано: 1 / Всего: 3',
      )
      expect(storage.get(productTypeStorageKey)).toBe(type)
      expect(wrapper.findAll('option')).toHaveLength(4)
    }
    await wrapper.find('select').setValue('all')
    expect(wrapper.findAll('[data-product-id]')).toHaveLength(3)
    expect(JSON.stringify(store.state.inventory)).toBe(before)
    expect(load).not.toHaveBeenCalled()
  })
  it('restores only after hydration, preserves pending/error intent, repairs removed types and keeps focus', async () => {
    const { wrapper, preferences, storage, store } = setup()
    storage.set(productTypeStorageKey, 'Monitors')
    expect(wrapper.find('select').element.value).toBe('all')
    preferences.restore()
    await nextTick()
    expect(wrapper.find('select').element.value).toBe('Monitors')
    wrapper
      .find<HTMLElement>('[data-testid="product-table-scroll"]')
      .element.focus()
    for (const inventory of [
      createInventoryState(),
      { ...ready([]), status: 'pending' },
      { ...ready([]), status: 'error' },
    ] as InventoryState[]) {
      store.commit('replaceInventory', inventory)
      await nextTick()
      expect(store.state.preferences.productType).toBe('Monitors')
      expect(storage.get(productTypeStorageKey)).toBe('Monitors')
      expect(wrapper.find('select').element.value).toBe('Monitors')
    }
    expect(document.activeElement).toBe(wrapper.find('select').element)
    store.commit('replaceInventory', ready(products.slice(1)))
    await nextTick()
    expect(wrapper.find('select').element.value).toBe('all')
    expect(storage.get(productTypeStorageKey)).toBe('all')
    expect(wrapper.findAll('[data-product-id]')).toHaveLength(2)
    expect(
      wrapper.findAll('option').map((option) => option.attributes('value')),
    ).toEqual(['all', 'Laptops', 'Keyboards'])
    store.commit('clearProtectedState', 'SIGNED_OUT')
    expect(store.state.preferences.productType).toBe('all')
    store.commit('replaceInventory', ready())
    await nextTick()
    expect(wrapper.findAll('option')).toHaveLength(4)
  })
  it('repairs a restored known-but-absent type against the ready SSR inventory', async () => {
    const { wrapper, storage, preferences, store } = setup(
      ready(products.slice(1)),
    )
    storage.set(productTypeStorageKey, 'Monitors')
    preferences.restore()
    await nextTick()
    expect(store.state.preferences.productType).toBe('all')
    expect(wrapper.find('select').element.value).toBe('all')
    expect(storage.get(productTypeStorageKey)).toBe('all')
    expect(wrapper.findAll('[data-product-id]')).toHaveLength(2)
  })
  it.each(['available', 'missing', 'denied'] as const)(
    'degrades safely with invalid/%s storage and preserves preferences on logout',
    async (mode) => {
      const { wrapper, storage, preferences, store } = setup(ready(), mode)
      storage.set(productTypeStorageKey, '__proto__')
      expect(() => preferences.restore()).not.toThrow()
      await nextTick()
      expect(wrapper.find('select').element.value).toBe('all')
      await wrapper.find('select').setValue('Laptops')
      expect(wrapper.findAll('[data-product-id]')).toHaveLength(1)
      store.commit('clearProtectedState', 'SIGNED_OUT')
      await nextTick()
      expect(store.state.preferences.productType).toBe('Laptops')
    },
  )
  it('distinguishes empty inventory from no matching rows and localizes interface only', async () => {
    const { wrapper, store } = setup(ready([]))
    expect(wrapper.find('[role="status"]').text()).toBe('Продуктов пока нет.')
    expect(wrapper.find('table').exists()).toBe(false)
    const noMatches = mount(ProductTable, { props: { products: [], total: 3 } })
    wrappers.push(noMatches)
    expect(noMatches.find('[role="status"]').text()).toBe(
      'Продуктов выбранного типа нет.',
    )
    store.commit('replaceInventory', ready())
    for (const [locale, column, used, fresh, condition] of [
      ['en', 'Product title', 'Used', 'New', 'Condition'],
      ['uk', 'Назва продукту', 'Вживаний', 'Новий', 'Стан'],
      ['ru', 'Название продукта', 'Б/У', 'Новый', 'Состояние'],
    ]) {
      store.commit('patchPreferences', { locale })
      await nextTick()
      expect(wrapper.find('thead th').text()).toBe(column)
      expect(wrapper.findAll('thead th')[2]?.text()).toBe(condition)
      expect(
        wrapper
          .findAll('[data-testid="product-condition-cell"]')
          .map((node) => node.text()),
      ).toEqual([used, fresh, used])
      expect(
        wrapper
          .findAll('[data-testid="product-condition"]')
          .map((node) => node.text()),
      ).toEqual([used, fresh, used])
      expect(
        wrapper
          .findAll('[data-testid="product-title"]')
          .map((node) => node.text()),
      ).toEqual(products.map((product) => product.title))
      expect(wrapper.find('[data-product-id="1"]').text()).toContain(
        'Long unchanged order title',
      )
      expect(wrapper.find('[data-product-id="1"]').text()).toContain('0.10 USD')
    }
  })
})
