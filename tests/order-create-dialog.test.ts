// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import OrderCreateDialog from '../app/components/OrderCreateDialog.vue'
import {
  createOrderCreationState,
  localCalendarDay,
} from '../app/inventory/order-creation'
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
  vi.stubGlobal('useNuxtApp', () => ({ $store: store }))
  const state = { ...createOrderCreationState(), open: true }
  const wrapper = mount(OrderCreateDialog, {
    props: { state },
    attachTo: document.body,
  })
  wrappers.push(wrapper)
  return { wrapper, store, state, dialog: wrapper.get('dialog').element }
}
describe('native create order form', () => {
  it('opens labelled with empty text, local current calendar day and native required controls', async () => {
    const h = setup()
    expect(h.dialog.open).toBe(true)
    expect(h.wrapper.attributes('role')).toBeUndefined()
    expect(h.wrapper.get('h1').text()).toBe('Добавить приход')
    expect(
      h.wrapper.get('input[name="title"]').attributes('required'),
    ).toBeDefined()
    expect(h.wrapper.get('textarea').attributes('required')).toBeUndefined()
    await nextTick()
    expect(h.wrapper.get<HTMLInputElement>('[name="date"]').element.value).toBe(
      localCalendarDay(),
    )
    await h.wrapper.get('form').trigger('submit')
    expect(h.wrapper.emitted('submit')).toBeUndefined()
    expect(h.wrapper.get('[name="title"]').attributes('aria-invalid')).toBe(
      'true',
    )
    await h.wrapper.get('[name="title"]').setValue('Мой приход')
    await h.wrapper.get('[name="date"]').setValue('2024-02-29')
    await h.wrapper.get('form').trigger('submit')
    expect(h.wrapper.emitted('submit')).toEqual([
      [{ title: 'Мой приход', description: '', date: '2024-02-29' }],
    ])
  })
  it('blocks pending dismissal, focuses stable status and permits only GET checking after uncertainty', async () => {
    const h = setup()
    await h.wrapper.setProps({ state: { ...h.state, status: 'submitting' } })
    const cancel = new Event('cancel', { cancelable: true })
    h.dialog.dispatchEvent(cancel)
    expect(cancel.defaultPrevented).toBe(true)
    expect(document.activeElement).toBe(h.wrapper.get('.dialog-status').element)
    expect(h.wrapper.get('fieldset').attributes('disabled')).toBeDefined()
    await h.wrapper.get('form').trigger('submit')
    expect(h.wrapper.emitted('submit')).toBeUndefined()
    await h.wrapper.setProps({
      state: {
        ...h.state,
        status: 'uncertain',
        errorCode: 'ORDER_CREATE_UNCERTAIN',
      },
    })
    expect(
      h.wrapper
        .get('[data-testid="confirm-order-create"]')
        .attributes('disabled'),
    ).toBeDefined()
    await h.wrapper.get('[data-testid="check-order-create"]').trigger('click')
    expect(h.wrapper.emitted('check')).toHaveLength(1)
    h.dialog.close()
    await nextTick()
    expect(h.wrapper.emitted('cancel')).toHaveLength(1)
  })
  it('translates form labels reactively, preserves user text and resets the next form', async () => {
    const h = setup()
    await h.wrapper.get('[name="title"]').setValue('Untouched domain title')
    for (const [locale, label] of [
      ['en', 'Add order'],
      ['uk', 'Додати надходження'],
    ]) {
      h.store.commit('patchPreferences', { locale })
      await nextTick()
      expect(h.wrapper.get('h1').text()).toBe(label)
      expect(
        h.wrapper.get<HTMLInputElement>('[name="title"]').element.value,
      ).toBe('Untouched domain title')
    }
    await h.wrapper.setProps({ state: createOrderCreationState() })
    expect(h.dialog.open).toBe(false)
    await h.wrapper.setProps({ state: h.state })
    expect(
      h.wrapper.get<HTMLInputElement>('[name="title"]').element.value,
    ).toBe('')
  })
})
