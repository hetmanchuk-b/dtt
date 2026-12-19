// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { computed, useId } from 'vue'
import { createAppStore } from '../app/store'
import LoginPage from '../app/pages/login.vue'
import LoginForm from '../app/components/LoginForm.vue'
import LanguageSelect from '../app/components/LanguageSelect.vue'
import type { SessionState } from '../app/session/state'

let wrapper: ReturnType<typeof mount> | undefined
let store: ReturnType<typeof createAppStore>
beforeEach(() => {
  store = createAppStore()
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useId', useId)
  vi.stubGlobal('definePageMeta', vi.fn())
  vi.stubGlobal('useHead', vi.fn())
  vi.stubGlobal('useNuxtApp', () => ({
    $store: store,
    $session: { login: vi.fn(), clearError: vi.fn(), refresh: vi.fn() },
    $preferences: {
      setLocale: (locale: string) => store.commit('setLocale', locale),
    },
  }))
})
afterEach(() => {
  wrapper?.unmount()
  vi.unstubAllGlobals()
})

describe('login page session notice', () => {
  it.each([
    {
      code: 'SESSION_EXPIRED',
      ru: 'Сессия истекла. Войдите снова.',
      en: 'Your session expired. Sign in again.',
      uk: 'Термін дії сесії завершився. Увійдіть знову.',
    },
    {
      code: 'SIGNED_OUT',
      ru: 'Вы вышли из приложения.',
      en: 'You have signed out.',
      uk: 'Ви вийшли із застосунку.',
    },
  ] satisfies {
    code: NonNullable<SessionState['notice']>
    ru: string
    en: string
    uk: string
  }[])(
    'announces $code outside LoginForm and retranslates it on language selection',
    async (expected) => {
      wrapper = mount(LoginPage, {
        global: { components: { LoginForm, LanguageSelect } },
      })
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
      store.commit('patchSession', { notice: expected.code })
      await wrapper.vm.$nextTick()
      for (const locale of ['ru', 'en', 'uk', 'ru'] as const) {
        await wrapper.get('[data-testid="locale-select"]').setValue(locale)
        expect(store.state.preferences.locale).toBe(locale)
        const notice = wrapper.get('[role="status"]')
        expect(notice.text()).toBe(expected[locale])
        expect(notice.classes()).toContain('alert-info')
        const form = wrapper.getComponent(LoginForm)
        expect(form.props('errorCode')).toBeNull()
        expect(form.get('[role="alert"]').text()).toBe('')
        expect(form.text()).not.toContain(expected[locale])
      }
      store.commit('patchSession', { notice: null })
      await wrapper.vm.$nextTick()
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
    },
  )
})
