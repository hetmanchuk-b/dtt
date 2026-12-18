// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import OrderDeleteDialog from '../app/components/OrderDeleteDialog.vue'
import {
  createOrderDeletionState,
  type OrderDeletionState,
} from '../app/inventory/order-deletion'
import { createAppStore } from '../app/store'
const order = {
  id: 1,
  title: 'Long target order',
  date: '2026-01-01T00:00:00.000Z',
  productCount: 0,
  totals: { USD: '0.00', UAH: '0.00' },
  products: [],
}
const initial: OrderDeletionState = {
  ...createOrderDeletionState(),
  id: 1,
  title: order.title,
  status: 'ready',
  order,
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
  vi.stubGlobal('useNuxtApp', () => ({ $store: store }))
  const wrapper = mount(OrderDeleteDialog, {
    props: { state: initial },
    attachTo: document.body,
  })
  wrappers.push(wrapper)
  return { store, wrapper, dialog: wrapper.find('dialog').element }
}
describe('native order deletion dialog', () => {
  it('opens modally with a labelled warning including zero and safe autofocus', () => {
    const { wrapper, dialog } = setup()
    expect(dialog.open).toBe(true)
    expect(wrapper.find('h1').text()).toBe('Удалить этот приход?')
    expect(wrapper.get('[data-testid="delete-product-count"]').text()).toBe('0')
    expect(wrapper.find('button[autofocus]').text()).toBe('Отменить')
    expect(wrapper.attributes('role')).toBeUndefined()
    expect(wrapper.attributes('aria-modal')).toBeUndefined()
  })
  it('blocks native cancellation and duplicate confirmation while pending, then allows cancel again', async () => {
    const { wrapper, dialog } = setup()
    await wrapper.setProps({ state: { ...initial, status: 'submitting' } })
    const cancel = new Event('cancel', { cancelable: true })
    dialog.dispatchEvent(cancel)
    expect(cancel.defaultPrevented).toBe(true)
    expect(dialog.getAttribute('closedby')).toBe('none')
    expect(wrapper.findAll('button[disabled]')).toHaveLength(3)
    expect(document.activeElement).toBe(wrapper.find('.dialog-status').element)
    await wrapper.find('[data-testid="confirm-order-delete"]').trigger('click')
    expect(wrapper.emitted('confirm')).toBeUndefined()
    await wrapper.setProps({
      state: {
        ...initial,
        status: 'error',
        order: null,
        errorCode: 'DELETE_FAILED',
      },
    })
    const readyCancel = new Event('cancel', { cancelable: true })
    dialog.dispatchEvent(readyCancel)
    expect(readyCancel.defaultPrevented).toBe(false)
    dialog.close()
    await nextTick()
    expect(wrapper.emitted('cancel')).toHaveLength(1)
    expect(wrapper.emitted('closed')).toHaveLength(1)
  })
  it.each(['error', 'uncertain'] as const)(
    'repairs keyboard focus when %s Retry disappears',
    async (phase) => {
      const { wrapper } = setup()
      await wrapper.setProps({
        state: {
          ...initial,
          status: phase,
          order: null,
          errorCode: phase === 'error' ? 'DELETE_FAILED' : 'DELETE_UNCERTAIN',
        },
      })
      wrapper.find<HTMLButtonElement>('.dialog-content button').element.focus()
      await wrapper.setProps({
        state: {
          ...initial,
          order: null,
          status: phase === 'error' ? 'loading' : 'checking',
        },
      })
      expect(document.activeElement).toBe(
        wrapper.find('.dialog-status').element,
      )
    },
  )
  it('does not enable uncertain retries as DELETE and translates labels without changing domain title', async () => {
    const { wrapper, store } = setup()
    await wrapper.setProps({
      state: {
        ...initial,
        status: 'uncertain',
        order: null,
        errorCode: 'DELETE_UNCERTAIN',
      },
    })
    expect(
      wrapper
        .find('[data-testid="confirm-order-delete"]')
        .attributes('disabled'),
    ).toBeDefined()
    expect(wrapper.find('[data-testid="delete-product-count"]').exists()).toBe(
      false,
    )
    for (const [locale, label] of [
      ['en', 'Check outcome'],
      ['uk', 'Перевірити результат'],
    ]) {
      store.commit('patchPreferences', { locale })
      await nextTick()
      expect(wrapper.find('.target-title').text()).toBe(order.title)
      expect(wrapper.find('.dialog-content button').text()).toBe(label)
    }
    await wrapper.find('.dialog-content button').trigger('click')
    expect(wrapper.emitted('retry')).toHaveLength(1)
    expect(wrapper.emitted('confirm')).toBeUndefined()
    await wrapper.setProps({ state: createOrderDeletionState() })
    expect(wrapper.find('dialog').element.open).toBe(false)
  })
})
