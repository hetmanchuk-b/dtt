// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { defineComponent, h, nextTick } from 'vue'
import { useInventoryView } from '../app/composables/useInventoryView'
import { createAppStore } from '../app/store'
import { parseInventory } from '../app/inventory/state'

const hooks = vi.hoisted(() => ({
  leave: undefined as undefined | ((to: object) => void),
  after: undefined as
    undefined | ((to: object, from: object, failure?: object) => void),
  stopped: vi.fn(),
}))
vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  onBeforeRouteLeave: (callback: typeof hooks.leave) => {
    hooks.leave = callback
  },
  useRouter: () => ({
    afterEach: (callback: typeof hooks.after) => {
      hooks.after = callback
      return hooks.stopped
    },
  }),
}))
const order = {
  id: 1,
  title: 'Outgoing order',
  date: '2026-01-01T00:00:00Z',
  productCount: 0,
  totals: { USD: '0.00', UAH: '0.00' },
}
let wrapper: ReturnType<typeof mount> | undefined
function setup() {
  const store = createAppStore()
  store.commit('patchSession', { status: 'authenticated', expiresAt: 10000 })
  store.commit(
    'replaceInventory',
    parseInventory('orders', { orders: [order] }),
  )
  const invalidated = new Set<() => void>()
  vi.stubGlobal('useNuxtApp', () => ({
    $store: store,
    $session: {
      onInvalidated: (callback: () => void) => {
        invalidated.add(callback)
        return () => invalidated.delete(callback)
      },
    },
  }))
  let view!: ReturnType<typeof useInventoryView>
  wrapper = mount(
    defineComponent({
      setup() {
        view = useInventoryView()
        return () =>
          h(
            'section',
            { 'data-leaving': view.leaving.value },
            view.inventory.value.orders.map((row) =>
              h('input', { key: row.id, value: row.title }),
            ),
          )
      },
    }),
    { attachTo: document.body },
  )
  return { store, invalidated, view, wrapper }
}
afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  hooks.leave = hooks.after = undefined
  hooks.stopped.mockClear()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('temporary outgoing inventory view', () => {
  it('keeps outgoing rows across destination commit and out-in leave without becoming a cache', async () => {
    const f = setup()
    const input = f.wrapper.get('input').element
    input.focus()
    const to = {}
    hooks.leave!(to)
    f.store.commit(
      'replaceInventory',
      parseInventory('products', { products: [] }),
    )
    hooks.after!(to, {})
    await nextTick()
    expect(f.view.inventory.value.resource).toBe('orders')
    expect(f.wrapper.get('input').element).toBe(input)
    expect(document.activeElement).toBe(input)
    f.wrapper.unmount()
    wrapper = undefined
    expect(f.invalidated.size).toBe(0)
    expect(hooks.stopped).toHaveBeenCalledOnce()
    const next = setup()
    expect(next.view.leaving.value).toBe(false)
    expect(next.view.inventory.value).toBe(next.store.state.inventory)
  })

  it('only unlocks the matching failed departure and preserves current activity while frozen', async () => {
    const f = setup()
    const first = {},
      latest = {}
    hooks.leave!(first)
    hooks.leave!(latest)
    f.store.commit('replaceInventory', {
      ...f.store.state.inventory,
      activity: { resource: 'products', status: 'pending', navigation: true },
    })
    hooks.after!(first, {}, {})
    await nextTick()
    expect(f.view.leaving.value).toBe(true)
    expect(f.view.inventory.value.activity?.navigation).toBe(true)
    hooks.after!(latest, {}, {})
    await nextTick()
    expect(f.view.leaving.value).toBe(false)
    expect(f.view.inventory.value).toBe(f.store.state.inventory)
  })

  it.each(['logout', 'expiry-change'])(
    'drops the protected outgoing snapshot on %s',
    async (operation) => {
      const f = setup()
      hooks.leave!({})
      if (operation === 'logout') {
        f.store.commit('clearProtectedState', 'SIGNED_OUT')
        f.invalidated.forEach((callback) => callback())
      } else {
        f.store.commit(
          'replaceInventory',
          parseInventory('orders', { orders: [] }),
        )
        f.store.commit('patchSession', { expiresAt: 20000 })
      }
      await nextTick()
      expect(f.view.inventory.value.orders).toEqual([])
      expect(f.wrapper.find('input').exists()).toBe(false)
    },
  )
})
