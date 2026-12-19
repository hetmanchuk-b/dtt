// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAppStore } from '../app/store'
import { mount } from '@vue/test-utils'
import LoginForm from '../app/components/LoginForm.vue'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'

let wrapper: ReturnType<typeof mount> | undefined
let store: ReturnType<typeof createAppStore>
beforeEach(() => {
  store = createAppStore()
  vi.stubGlobal('useNuxtApp', () => ({ $store: store }))
})
afterEach(() => {
  vi.unstubAllGlobals()
  wrapper?.unmount()
  document.body.innerHTML = ''
})

describe('login form', () => {
  it.each([
    {
      code: 'INVALID_CREDENTIALS',
      ru: 'Неверное имя пользователя или пароль.',
      en: 'Incorrect username or password.',
      uk: 'Неправильне ім’я користувача або пароль.',
    },
    {
      code: 'LOGIN_RATE_LIMITED',
      ru: 'Слишком много попыток входа. Повторите через минуту.',
      en: 'Too many sign-in attempts. Try again in one minute.',
      uk: 'Забагато спроб входу. Спробуйте ще раз за хвилину.',
    },
    {
      code: 'LOGIN_SESSION_CHANGED',
      ru: 'Сессия изменилась в другой вкладке. Повторите вход.',
      en: 'The session changed in another tab. Try signing in again.',
      uk: 'Сесія змінилася в іншій вкладці. Спробуйте увійти ще раз.',
    },
    {
      code: 'ORIGIN_FORBIDDEN',
      ru: 'Запрос отклонён. Откройте приложение по настроенному адресу.',
      en: 'Request rejected. Open the app at its configured address.',
      uk: 'Запит відхилено. Відкрийте застосунок за налаштованою адресою.',
    },
    {
      code: 'INVALID_BODY',
      ru: 'Проверьте введённые данные.',
      en: 'Check the information you entered.',
      uk: 'Перевірте введені дані.',
    },
    {
      code: 'COORDINATION_UNAVAILABLE',
      ru: 'Для безопасного входа нужен браузер с Web Locks и HTTPS (или localhost). Проверьте настройки браузера.',
      en: 'Secure sign-in requires a browser with Web Locks and HTTPS (or localhost). Check your browser settings.',
      uk: 'Для безпечного входу потрібен браузер із Web Locks і HTTPS (або localhost). Перевірте налаштування браузера.',
    },
    {
      code: 'SERVICE_UNAVAILABLE',
      ru: 'Не удалось проверить сессию. Проверьте подключение и повторите попытку.',
      en: 'Could not verify the session. Check your connection and try again.',
      uk: 'Не вдалося перевірити сесію. Перевірте з’єднання та спробуйте ще раз.',
    },
  ])(
    'renders controller error $code and retranslates it without remounting',
    async (expected) => {
      wrapper = mount(LoginForm, {
        props: { pending: false, errorCode: expected.code },
      })
      for (const locale of ['ru', 'en', 'uk', 'ru'] as const) {
        store.commit('setLocale', locale)
        await wrapper.vm.$nextTick()
        const summary = wrapper.get('[role="alert"]')
        expect(summary.text()).toBe(expected[locale])
        expect(summary.classes()).toContain('alert-danger')
        expect(summary.text()).not.toContain(expected.code)
      }
    },
  )

  it.each(['unexpected private diagnostic', '__proto__', 'constructor'])(
    'renders a localized safe fallback for unknown error %s',
    async (errorCode) => {
      wrapper = mount(LoginForm, { props: { pending: false, errorCode } })
      const expected = {
        ru: 'Не удалось проверить сессию. Проверьте подключение и повторите попытку.',
        en: 'Could not verify the session. Check your connection and try again.',
        uk: 'Не вдалося перевірити сесію. Перевірте з’єднання та спробуйте ще раз.',
      }
      for (const locale of ['ru', 'en', 'uk', 'ru'] as const) {
        store.commit('setLocale', locale)
        await wrapper.vm.$nextTick()
        expect(wrapper.get('[role="alert"]').text()).toBe(expected[locale])
        expect(wrapper.text()).not.toContain(errorCode)
      }
    },
  )

  it('keeps localized noscript content text-only for browser SSR hydration', async () => {
    store.commit('setLocale', 'en')
    const html = await renderToString(
      createSSRApp(LoginForm, { pending: false, errorCode: null }),
    )
    expect(html).toMatch(
      /<noscript[^>]*>JavaScript must be enabled to use this application\.<\/noscript>/,
    )
    expect(html).not.toMatch(/<noscript[^>]*>\s*<p/)
  })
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

  it('updates interface and existing native validation when locale changes', async () => {
    wrapper = mount(LoginForm, { props: { pending: false, errorCode: null } })
    await wrapper.find('#username').trigger('invalid')
    store.commit('setLocale', 'en')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('label[for="username"]').text()).toContain('Username')
    expect(wrapper.find('#username-error').text()).toBe(
      'This field is required.',
    )
    expect(
      (wrapper.find('#username').element as HTMLInputElement).validationMessage,
    ).toBe('This field is required.')
    store.commit('setLocale', 'uk')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('button[type="submit"]').text()).toBe('Увійти')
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
