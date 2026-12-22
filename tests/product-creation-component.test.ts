// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ProductCreation from '../app/components/ProductCreation.vue'
import { createAppStore } from '../app/store'
const wrappers: ReturnType<typeof mount>[] = []
afterEach(() => {
  wrappers.forEach((w) => w.unmount())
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
  const callbacks = new Set<() => void>()
  const load = vi.fn(async () => true)
  const inventory = { load, invalidate: vi.fn() }
  const raw = vi.fn(async () => ({ status: 201, _data: {} }))
  const stop = vi.fn()
  vi.stubGlobal('useNuxtApp', () => ({
    $store: store,
    $inventory: inventory,
    $session: {
      contextVersion: () => 0,
      unauthenticated: vi.fn(),
      onInvalidated: (cb: () => void) => {
        callbacks.add(cb)
        return () => {
          callbacks.delete(cb)
          stop()
        }
      },
    },
  }))
  vi.stubGlobal('useRequestFetch', () => ({ raw }))
  vi.stubGlobal(
    'withSessionDeadline',
    (_signal: AbortSignal, fn: (signal: AbortSignal) => Promise<unknown>) =>
      fn(_signal),
  )
  const wrapper = mount(ProductCreation, {
    attachTo: document.body,
    props: { disabled: false, orderId: 4 },
  })
  wrappers.push(wrapper)
  return { wrapper, store, load, raw, callbacks, stop }
}
describe('product creation component orchestration', () => {
  it('emits the authoritative acknowledged order before a preserving read, then retries only that read', async () => {
    const h = setup()
    const product = {
      id: 21,
      title: 'Created',
      type: 'Monitors',
      serialNumber: '001-AB',
      isNew: 1,
      order: 4,
      orderTitle: 'Order',
      guarantee: { start: '2024-02-29', end: '2024-02-29' },
      price: [
        { symbol: 'USD', value: '0.10' },
        { symbol: 'UAH', value: '0.00' },
      ],
    }
    const order = {
      id: 4,
      title: 'Order',
      date: '2024-01-01T00:00:00.000Z',
      productCount: 1,
      totals: { USD: '0.10', UAH: '0.00' },
      products: [product],
    }
    h.raw.mockResolvedValue({ status: 201, _data: { product, order } })
    h.load.mockImplementation(async () => {
      expect(h.wrapper.emitted('created')).toEqual([[order]])
      return false
    })
    const opener = document.createElement('button')
    document.body.append(opener)
    h.wrapper.vm.open(order, { currentTarget: opener } as unknown as MouseEvent)
    await flushPromises()
    for (const [name, value] of Object.entries({
      title: 'Created',
      type: 'Monitors',
      serialNumber: '001-AB',
      guaranteeStart: '2024-02-29',
      guaranteeEnd: '2024-02-29',
      USD: '0.1',
      UAH: '0',
    }))
      await h.wrapper.get(`[name="${name}"]`).setValue(value)
    await h.wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(h.raw).toHaveBeenCalledOnce()
    expect(h.load).toHaveBeenCalledWith('orders', { preserve: true })
    expect(
      h.wrapper.get('[data-testid="product-create-refresh-warning"]').exists(),
    ).toBe(true)
    expect(
      h.wrapper.get('[data-testid="product-create-notice"]').exists(),
    ).toBe(true)
    h.load.mockResolvedValue(true)
    await h.wrapper
      .get('[data-testid="product-create-refresh-warning"] button')
      .trigger('click')
    await flushPromises()
    expect(h.raw).toHaveBeenCalledOnce()
    expect(
      h.wrapper.find('[data-testid="product-create-refresh-warning"]').exists(),
    ).toBe(false)
  })
  it('opens the fixed-parent form without sending a mutation', async () => {
    const h = setup()
    const opener = document.createElement('button')
    document.body.append(opener)
    h.wrapper.vm.open({ id: 4, title: 'Order' }, {
      currentTarget: opener,
    } as unknown as MouseEvent)
    await flushPromises()
    expect(h.wrapper.get('dialog').element.open).toBe(true)
    expect(h.wrapper.get('form').attributes('action')).toBe(
      '/api/orders/4/products',
    )
    expect(h.wrapper.get('dialog').attributes('closedby')).toBe('closerequest')
    h.wrapper.vm.clear()
    expect(h.raw).not.toHaveBeenCalled()
  })
  it('clears on disabled/order change and unsubscribes on unmount', async () => {
    const h = setup()
    const opener = document.createElement('button')
    document.body.append(opener)
    h.wrapper.vm.open({ id: 4, title: 'Order' }, {
      currentTarget: opener,
    } as unknown as MouseEvent)
    await flushPromises()
    expect(h.wrapper.get('dialog').element.open).toBe(true)
    await h.wrapper.setProps({ orderId: 5 })
    expect(h.wrapper.get('dialog').element.open).toBe(false)
    await h.wrapper.setProps({ orderId: 4 })
    h.wrapper.vm.open({ id: 4, title: 'Order' }, {
      currentTarget: opener,
    } as unknown as MouseEvent)
    await h.wrapper.setProps({ disabled: true })
    expect(h.wrapper.get('dialog').element.open).toBe(false)
    h.wrapper.unmount()
    expect(h.stop).toHaveBeenCalledOnce()
  })
})
