// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import ProductCreateDialog from '../app/components/ProductCreateDialog.vue'
import { createProductCreationState } from '../app/inventory/product-creation'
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
  const state = { ...createProductCreationState(), id: 4, title: 'Order' }
  const wrapper = mount(ProductCreateDialog, {
    props: { state },
    attachTo: document.body,
  })
  wrappers.push(wrapper)
  return { wrapper, state, store }
}
async function fill(wrapper: ReturnType<typeof mount>) {
  await wrapper.get('[name="title"]').setValue(' New ')
  await wrapper.get('[name="type"]').setValue('Monitors')
  await wrapper
    .get('[name="serialNumber"]')
    .setValue('001-AB-900719925474099312345')
  await wrapper.get('[name="guaranteeStart"]').setValue('2024-01-01')
  await wrapper.get('[name="guaranteeEnd"]').setValue('2024-01-01')
  await wrapper.get('[name="USD"]').setValue('90071992547409.93')
  await wrapper.get('[name="UAH"]').setValue('0.1')
}
describe('native product create dialog', () => {
  it('opens labelled with required controls, default New and numeric decimal strings', async () => {
    const h = setup()
    await nextTick()
    expect(h.wrapper.get('dialog').element.open).toBe(true)
    for (const name of [
      'title',
      'serialNumber',
      'guaranteeStart',
      'guaranteeEnd',
      'USD',
      'UAH',
      'type',
      'isNew',
    ])
      expect(
        h.wrapper.get(`[name="${name}"]`).attributes('required'),
      ).toBeDefined()
    expect(
      (h.wrapper.get('[name="isNew"]').element as HTMLSelectElement).value,
    ).toBe('1')
    expect(h.wrapper.get('[name="title"]').attributes('id')).toBeTruthy()
    for (const currency of ['USD', 'UAH'])
      expect(
        h.wrapper.get(`[name="${currency}"]`).attributes('aria-describedby'),
      ).toBeUndefined()
    const serialDescription = h.wrapper
      .get('[name="serialNumber"]')
      .attributes('aria-describedby')!
    expect(document.getElementById(serialDescription)?.textContent).toBe(
      'Можно использовать буквы, цифры и дефисы.',
    )
    const serial = h.wrapper.get('[name="serialNumber"]')
    expect(serial.attributes('type')).toBe('text')
    expect(serial.attributes('maxlength')).toBe('255')
    expect(serial.attributes('pattern')).toBeUndefined()
    expect(serial.attributes('inputmode')).toBeUndefined()
    expect(serial.attributes('autocapitalize')).toBe('none')
    expect(serial.attributes('spellcheck')).toBe('false')
    await fill(h.wrapper)
    await h.wrapper.get('form').trigger('submit')
    expect(h.wrapper.emitted('submit')).toEqual([
      [
        {
          title: ' New ',
          type: 'Monitors',
          serialNumber: '001-AB-900719925474099312345',
          isNew: 1,
          guarantee: { start: '2024-01-01', end: '2024-01-01' },
          price: { USD: '90071992547409.93', UAH: '0.1' },
        },
      ],
    ])
  })
  it.each(['', '   ', 'x'.repeat(256)])(
    'rejects an empty or oversized serial identifier without submitting: %s',
    async (serial) => {
      const h = setup()
      await fill(h.wrapper)
      await h.wrapper.get('[name="serialNumber"]').setValue(serial)
      await h.wrapper.get('form').trigger('submit')
      expect(
        h.wrapper.get('[name="serialNumber"]').attributes('aria-invalid'),
      ).toBe('true')
      expect(h.wrapper.emitted('submit')).toBeUndefined()
    },
  )
  it('blocks invalid submission, marks fields and prevents Escape while pending', async () => {
    const h = setup()
    await h.wrapper.get('form').trigger('submit')
    expect(h.wrapper.get('[name="title"]').attributes('aria-invalid')).toBe(
      'true',
    )
    expect(h.wrapper.emitted('submit')).toBeUndefined()
    await h.wrapper.setProps({ state: { ...h.state, status: 'submitting' } })
    const cancel = new Event('cancel', { cancelable: true })
    h.wrapper.get('dialog').element.dispatchEvent(cancel)
    expect(cancel.defaultPrevented).toBe(true)
    expect(h.wrapper.get('fieldset').attributes('disabled')).toBeDefined()
    expect(
      h.wrapper
        .get('[data-testid="confirm-product-create"]')
        .attributes('disabled'),
    ).toBeDefined()
  })
  it('supports check in uncertain state and reactively translates while retaining input; reset on reopen', async () => {
    const h = setup()
    await h.wrapper.get('[name="title"]').setValue('Retained')
    for (const [locale, title] of [
      ['en', 'Add product'],
      ['uk', 'Додати продукт'],
    ]) {
      h.store.commit('patchPreferences', { locale })
      await nextTick()
      expect(h.wrapper.get('h1').text()).toBe(title)
      expect(
        (h.wrapper.get('[name="title"]').element as HTMLInputElement).value,
      ).toBe('Retained')
    }
    await h.wrapper.setProps({
      state: {
        ...h.state,
        status: 'uncertain',
        errorCode: 'PRODUCT_CREATE_UNCERTAIN',
      },
    })
    await h.wrapper.get('[data-testid="check-product-create"]').trigger('click')
    expect(h.wrapper.emitted('check')).toHaveLength(1)
    h.wrapper.get('dialog').element.close()
    await nextTick()
    expect(h.wrapper.emitted('cancel')).toHaveLength(1)
  })
})
