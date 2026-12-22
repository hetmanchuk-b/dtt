// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import ProductDeletion from '../app/components/ProductDeletion.vue'
import { createAppStore } from '../app/store'
import { createInventoryController } from '../app/inventory/controller'
import { parseInventory } from '../app/inventory/state'

const hooks = vi.hoisted(() => ({
  leave: undefined as (() => void) | undefined,
  update: undefined as (() => void) | undefined,
}))
vi.mock('vue-router', () => ({
  onBeforeRouteLeave: (callback: () => void) => {
    hooks.leave = callback
  },
  onBeforeRouteUpdate: (callback: () => void) => {
    hooks.update = callback
  },
}))
const product = parseInventory('products', {
  products: [
    {
      id: 1,
      title: 'Target',
      type: 'Monitors',
      order: 1,
      orderTitle: 'Parent',
      isNew: 1,
      guarantee: { start: '2024-01-01', end: '2030-01-01' },
      price: [
        { value: '0.10', symbol: 'USD' },
        { value: '2600.05', symbol: 'UAH' },
      ],
    },
  ],
}).products[0]!
const order = {
  id: 1,
  title: 'Parent',
  date: '2024-01-01T00:00:00.000Z',
  productCount: 0,
  totals: { USD: '0.00', UAH: '0.00' },
}
const wrappers: ReturnType<typeof mount>[] = []
afterEach(() => {
  wrappers.forEach((wrapper) => wrapper.unmount())
  wrappers.length = 0
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})
function setup() {
  const store = createAppStore()
  store.commit('patchSession', {
    status: 'authenticated',
    expiresAt: '2030-01-01T00:00:00.000Z',
  })
  store.commit(
    'replaceInventory',
    parseInventory('products', { products: [product] }),
  )
  const callbacks = new Set<() => void>()
  const raw = vi.fn(async (_path: string, options: { method: string }) => ({
    status: 200,
    _data: options.method === 'GET' ? { product } : { deleted: true, order },
  }))
  const load = vi.fn(async () => true)
  const inventory = createInventoryController({
    state: () => store.state.inventory,
    authenticated: () => true,
    replace: (value) => store.commit('replaceInventory', value),
    unauthenticated: vi.fn(),
    send: vi.fn(),
  })
  vi.stubGlobal('useNuxtApp', () => ({
    $store: store,
    $inventory: { ...inventory, load },
    $session: {
      contextVersion: () => 0,
      unauthenticated: vi.fn(),
      onInvalidated: (callback: () => void) => {
        callbacks.add(callback)
        return () => callbacks.delete(callback)
      },
    },
  }))
  vi.stubGlobal('useRequestFetch', () => ({ raw }))
  const wrapper = mount(ProductDeletion, {
    attachTo: document.body,
    props: { resource: 'products', disabled: false },
  })
  wrappers.push(wrapper)
  const opener = document.createElement('button')
  document.body.append(opener)
  const open = async () => {
    wrapper.vm.open(product, { currentTarget: opener } as unknown as MouseEvent)
    await flushPromises()
  }
  return { wrapper, store, raw, load, opener, open, callbacks }
}
describe('shared product deletion workflow and native dialog', () => {
  it('opens a named modal with safe autofocus and translated parent-preservation warning; cancel sends no mutation', async () => {
    const h = setup()
    await h.open()
    const dialog = h.wrapper.get('dialog')
    expect(dialog.element.open).toBe(true)
    expect(dialog.attributes('role')).toBeUndefined()
    expect(dialog.attributes('aria-modal')).toBeUndefined()
    expect(dialog.get('h1').text()).toBe('Удалить этот продукт?')
    expect(dialog.get('button[autofocus]').text()).toBe('Отменить')
    expect(dialog.text()).toContain('Приход сохранится')
    for (const [locale, label] of [
      ['en', 'Delete this product?'],
      ['uk', 'Видалити цей продукт?'],
    ]) {
      h.store.commit('patchPreferences', { locale })
      await nextTick()
      expect(dialog.get('h1').text()).toBe(label)
      expect(dialog.get('.target-title').text()).toBe('Target')
    }
    dialog.element.close()
    await flushPromises()
    expect(h.raw.mock.calls.map((call) => call[1].method)).toEqual(['GET'])
    expect(h.store.state.inventory.products).toHaveLength(1)
  })
  it('blocks cancel/duplicate submit while pending, removes only the product and repairs focus if its button disappears', async () => {
    const h = setup()
    await h.open()
    let finish!: (value: unknown) => void
    h.raw.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }) as never,
    )
    await h.wrapper
      .get('[data-testid="confirm-product-delete"]')
      .trigger('click')
    const dialog = h.wrapper.get('dialog')
    const cancel = new Event('cancel', { cancelable: true })
    dialog.element.dispatchEvent(cancel)
    expect(cancel.defaultPrevented).toBe(true)
    expect(dialog.attributes('closedby')).toBe('none')
    expect(document.activeElement).toBe(h.wrapper.get('.dialog-status').element)
    await h.wrapper
      .get('[data-testid="confirm-product-delete"]')
      .trigger('click')
    expect(h.raw).toHaveBeenCalledTimes(2)
    h.opener.remove()
    finish({ status: 200, _data: { deleted: true, order } })
    await flushPromises()
    expect(dialog.element.open).toBe(false)
    expect(h.store.state.inventory.products).toEqual([])
    expect(h.wrapper.emitted('removed')?.[0]).toEqual([product, order])
    expect(h.wrapper.emitted('restoreFocus')).toHaveLength(1)
    expect(h.load).toHaveBeenCalledWith('products', { preserve: true })
    expect(h.raw.mock.calls[1]![1]).toMatchObject({
      method: 'DELETE',
      headers: { 'X-Inventory-Request': '1' },
      retry: 0,
    })
  })
  it('reports refresh failure separately and retries only the read', async () => {
    const h = setup()
    h.load.mockResolvedValueOnce(false)
    await h.open()
    await h.wrapper
      .get('[data-testid="confirm-product-delete"]')
      .trigger('click')
    await flushPromises()
    expect(h.wrapper.get('[role="alert"]').text()).toContain(
      'обновить данные не удалось',
    )
    h.wrapper.get<HTMLButtonElement>('.alert-warning button').element.focus()
    await h.wrapper.get('.alert-warning button').trigger('click')
    await flushPromises()
    expect(document.activeElement).toBe(
      h.wrapper.get('[data-testid="product-delete-notice"]').element,
    )
    expect(h.load).toHaveBeenCalledTimes(2)
    expect(h.raw.mock.calls.map((call) => call[1].method)).toEqual([
      'GET',
      'DELETE',
    ])
  })
  it.each(['leave', 'update', 'disabled', 'session'] as const)(
    'clears intent on %s and drops late GET results',
    async (mode) => {
      const h = setup()
      let finish!: (value: unknown) => void
      h.raw.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve
        }) as never,
      )
      const opening = h.open()
      await nextTick()
      if (mode === 'leave') hooks.leave!()
      if (mode === 'update') hooks.update!()
      if (mode === 'disabled') await h.wrapper.setProps({ disabled: true })
      if (mode === 'session') h.callbacks.forEach((callback) => callback())
      finish({ status: 200, _data: { product } })
      await opening
      await flushPromises()
      expect(h.wrapper.get('dialog').element.open).toBe(false)
      expect(h.raw.mock.calls.map((call) => call[1].method)).toEqual(['GET'])
    },
  )
})
