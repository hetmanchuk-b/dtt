// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import LoginForm from '../app/components/LoginForm.vue'

let wrapper: ReturnType<typeof mount> | undefined
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
})

describe('login form', () => {
  it('uses labelled native controls, password autofill and explicit submission', async () => {
    wrapper = mount(LoginForm, { props: { pending: false, errorCode: null } })
    expect(wrapper.find('label[for="username"]').exists()).toBe(true)
    expect(wrapper.find('#username').attributes()).toMatchObject({
      name: 'username',
      required: '',
      autocomplete: 'username',
    })
    expect(wrapper.find('#password').attributes()).toMatchObject({
      name: 'password',
      type: 'password',
      required: '',
      autocomplete: 'current-password',
    })
    expect(wrapper.find('#password').attributes('aria-invalid')).toBe('false')
    await wrapper.find('#username').setValue('demo')
    await wrapper.find('#password').setValue('demo-inventory-2026')
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('submit')).toEqual([
      [{ username: 'demo', password: 'demo-inventory-2026' }],
    ])
    await wrapper.setProps({ pending: true })
    expect(
      wrapper.find('button[type="submit"]').attributes('disabled'),
    ).toBeDefined()
    await wrapper.find('form').trigger('submit')
    expect(wrapper.emitted('submit')).toHaveLength(1)
    await wrapper.setProps({ pending: false })
    expect((wrapper.find('#password').element as HTMLInputElement).value).toBe(
      '',
    )
  })

  it('marks native validation errors after interaction and clears them on input', async () => {
    wrapper = mount(LoginForm, { props: { pending: false, errorCode: null } })
    await wrapper.find('#username').trigger('invalid')
    expect(wrapper.find('#username').attributes('aria-invalid')).toBe('true')
    expect(wrapper.find('#username').attributes('aria-describedby')).toBe(
      'username-error',
    )
    await wrapper.find('#username').setValue('demo')
    expect(wrapper.find('#username').attributes('aria-invalid')).toBe('false')
    expect(
      wrapper.find('#username').attributes('aria-describedby'),
    ).toBeUndefined()
  })

  it('announces safe error text and focuses the summary', async () => {
    wrapper = mount(LoginForm, {
      attachTo: document.body,
      props: { pending: false, errorCode: null },
    })
    await wrapper.setProps({ errorCode: 'INVALID_CREDENTIALS' })
    await Promise.resolve()
    expect(wrapper.find('[role="alert"]').text()).toContain('Неверное имя')
    expect(document.activeElement).toBe(wrapper.find('[role="alert"]').element)
    await wrapper.setProps({ errorCode: 'unexpected private diagnostic' })
    expect(wrapper.text()).not.toContain('unexpected private diagnostic')
  })
})
