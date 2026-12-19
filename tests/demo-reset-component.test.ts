// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { computed, createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { mount, flushPromises } from '@vue/test-utils'
import DemoReset from '../app/components/DemoReset.vue'
import { createAppStore } from '../app/store'
const hooks = vi.hoisted(() => ({
  leave: undefined as ((to?: object) => void) | undefined,
  after: undefined as
    ((to: object, from: object, failure?: object) => void) | undefined,
}))
vi.mock('vue-router', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vue-router')>()),
  onBeforeRouteLeave: (callback: (to?: object) => void) => {
    hooks.leave = callback
  },
  useRouter: () => ({
    currentRoute: { value: { name: 'overview' } },
    afterEach: (callback: typeof hooks.after) => {
      hooks.after = callback
      return () => {}
    },
  }),
}))
const wrappers: ReturnType<typeof mount>[] = []
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.unstubAllGlobals()
  vi.useRealTimers()
  document.body.replaceChildren()
})
function setup(mounted = true) {
  const store = createAppStore()
  store.commit('patchSession', { status: 'authenticated' })
  const invalidated = new Set<() => void>()
  const raw = vi
    .fn()
    .mockResolvedValue({ status: 200, _data: { restored: true } })
  const load = vi.fn().mockResolvedValue(true)
  const clear = vi.fn()
  const unauthenticated = vi.fn(() => {
    store.commit('clearProtectedState')
    invalidated.forEach((callback) => callback())
  })
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useNuxtApp', () => ({
    $store: store,
    $inventory: { clear, load },
    $session: {
      contextVersion: () => 0,
      unauthenticated,
      onInvalidated: (callback: () => void) => {
        invalidated.add(callback)
        return () => invalidated.delete(callback)
      },
    },
  }))
  vi.stubGlobal('useRequestFetch', () => ({ raw }))
  const wrapper = mounted
    ? mount(DemoReset, { attachTo: document.body })
    : undefined
  if (wrapper) wrappers.push(wrapper)
  return {
    wrapper: wrapper!,
    store,
    raw,
    load,
    clear,
    unauthenticated,
    invalidated,
  }
}
it('renders a safe SSR action and translated shared warning without POST; cancel sends nothing', async () => {
  const { store, raw } = setup(false)
  const html = await renderToString(createSSRApp(DemoReset))
  expect(html).toContain('open-demo-reset')
  expect(html).not.toContain('confirm-demo-reset')
  expect(raw).not.toHaveBeenCalled()
  const wrapper = mount(DemoReset, { attachTo: document.body })
  wrappers.push(wrapper)
  for (const [locale, warning] of [
    ['ru', 'для всех вкладок и всех пользователей'],
    ['en', 'for every tab and every user'],
    ['uk', 'для всіх вкладок і всіх користувачів'],
  ] as const) {
    store.commit('setLocale', locale)
    await wrapper.get('[data-testid="open-demo-reset"]').trigger('click')
    const dialog = wrapper.get('dialog').element as HTMLDialogElement
    expect(dialog.open).toBe(true)
    expect(wrapper.get('dialog').text()).toContain(warning)
    expect(wrapper.get('button[autofocus]').text()).toMatch(
      /Отменить|Cancel|Скасувати/,
    )
    expect(dialog.hasAttribute('role')).toBe(false)
    await wrapper.get('[data-testid="cancel-demo-reset"]').trigger('click')
    await flushPromises()
    expect(dialog.open).toBe(false)
  }
  expect(raw).not.toHaveBeenCalled()
})
it('uses the established JSON/header/deadline contract once, blocks dismissal and keeps pending focus stable', async () => {
  const { wrapper, raw, clear, load } = setup()
  let finish!: (value: unknown) => void
  raw.mockReturnValueOnce(
    new Promise((resolve) => {
      finish = resolve
    }),
  )
  await wrapper.get('[data-testid="open-demo-reset"]').trigger('click')
  await wrapper.get('[data-testid="confirm-demo-reset"]').trigger('click')
  await flushPromises()
  expect(raw).toHaveBeenCalledExactlyOnceWith(
    '/api/demo/reset',
    expect.objectContaining({
      method: 'POST',
      body: { confirm: true },
      credentials: 'same-origin',
      retry: 0,
      headers: { 'X-Inventory-Request': '1' },
      signal: expect.any(AbortSignal),
    }),
  )
  const dialog = wrapper.get('dialog').element as HTMLDialogElement
  const cancel = new Event('cancel', { cancelable: true })
  dialog.dispatchEvent(cancel)
  expect(cancel.defaultPrevented).toBe(true)
  expect(dialog.getAttribute('closedby')).toBe('none')
  expect(document.activeElement).toBe(wrapper.get('.dialog-status').element)
  await wrapper.get('[data-testid="confirm-demo-reset"]').trigger('click')
  expect(raw).toHaveBeenCalledTimes(1)
  finish({ status: 200, _data: { restored: true } })
  await flushPromises()
  expect(clear).toHaveBeenCalledBefore(load)
  expect(wrapper.attributes('data-reset-outcome')).toBe('restored')
  expect(dialog.open).toBe(false)
})
it('keeps confirmed success separate from refresh failure and read Retry sends no POST', async () => {
  const { wrapper, raw, load } = setup()
  load.mockResolvedValueOnce(false)
  await wrapper.get('[data-testid="open-demo-reset"]').trigger('click')
  await wrapper.get('[data-testid="confirm-demo-reset"]').trigger('click')
  await flushPromises()
  expect(wrapper.get('[data-testid="reset-notice"]').text()).toContain(
    'Демоданные восстановлены, но',
  )
  const read = wrapper.get<HTMLButtonElement>('[data-testid="reset-refresh"]')
  read.element.focus()
  await read.trigger('click')
  await flushPromises()
  expect(raw).toHaveBeenCalledTimes(1)
  expect(load).toHaveBeenCalledTimes(2)
  expect(wrapper.attributes('data-reset-refresh')).toBe('ready')
  expect(document.activeElement).toBe(wrapper.get('h2').element)
})
it('bounds a hung POST and never claims its uncertain outcome from a successful read', async () => {
  vi.useFakeTimers()
  const { wrapper, raw } = setup()
  raw.mockImplementationOnce(() => new Promise(() => {}))
  await wrapper.get('[data-testid="open-demo-reset"]').trigger('click')
  await wrapper.get('[data-testid="confirm-demo-reset"]').trigger('click')
  await vi.advanceTimersByTimeAsync(8000)
  await flushPromises()
  expect(wrapper.attributes('data-reset-outcome')).toBe('unknown')
  expect(raw.mock.calls[0]![1].signal.aborted).toBe(true)
  const check = wrapper.get<HTMLButtonElement>(
    '[data-testid="reset-check-inventory"]',
  )
  check.element.focus()
  await check.trigger('click')
  await flushPromises()
  expect(document.activeElement).toBe(wrapper.get('.dialog-status').element)
  expect(wrapper.attributes('data-reset-outcome')).toBe('unknown')
  expect(
    wrapper.get('[data-testid="confirm-demo-reset"]').attributes('disabled'),
  ).toBeDefined()
  expect(wrapper.get('.dialog-status').text()).toContain(
    'может завершиться позже',
  )
  expect(raw).toHaveBeenCalledTimes(1)
  await wrapper.get('[data-testid="cancel-demo-reset"]').trigger('click')
  await wrapper.get('[data-testid="open-demo-reset"]').trigger('click')
  expect(
    wrapper.get('[data-testid="confirm-demo-reset"]').attributes('disabled'),
  ).toBeUndefined()
  expect(wrapper.get('.dialog-status').text()).toContain(
    'может завершиться позже',
  )
  expect(wrapper.get('.dialog-status').text()).not.toContain(
    'Сначала загрузите',
  )
})
it('disables new reset during destination middleware and only unlocks the latest cancelled navigation', async () => {
  const { wrapper, raw, load } = setup()
  const first = {},
    latest = {}
  hooks.leave!(first)
  await flushPromises()
  expect(
    wrapper.get('[data-testid="open-demo-reset"]').attributes('disabled'),
  ).toBeDefined()
  await wrapper.get('[data-testid="open-demo-reset"]').trigger('click')
  expect(wrapper.find('[data-testid="confirm-demo-reset"]').exists()).toBe(
    false,
  )
  hooks.leave!(latest)
  hooks.after!(first, {}, {})
  await flushPromises()
  expect(
    wrapper.get('[data-testid="open-demo-reset"]').attributes('disabled'),
  ).toBeDefined()
  hooks.after!(latest, {}, {})
  await flushPromises()
  expect(
    wrapper.get('[data-testid="open-demo-reset"]').attributes('disabled'),
  ).toBeUndefined()
  expect(load).toHaveBeenCalledExactlyOnceWith('products', { preserve: true })
  await wrapper.get('[data-testid="open-demo-reset"]').trigger('click')
  await wrapper.get('[data-testid="confirm-demo-reset"]').trigger('click')
  await flushPromises()
  expect(raw).toHaveBeenCalledTimes(1)
})
it.each(['logout', 'expiry', 'unmount', 'route-leave'] as const)(
  'clears protected dialog and ignores a late POST after %s',
  async (operation) => {
    const { wrapper, raw, load, invalidated, store } = setup()
    let finish!: (value: unknown) => void
    raw.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    store.commit('patchSession', { expiresAt: '2026-12-19T20:00:00Z' })
    await wrapper.get('[data-testid="open-demo-reset"]').trigger('click')
    await wrapper.get('[data-testid="confirm-demo-reset"]').trigger('click')
    await flushPromises()
    if (operation === 'logout') invalidated.forEach((callback) => callback())
    else if (operation === 'expiry')
      store.commit('patchSession', { expiresAt: '2026-12-20T00:00:00Z' })
    else if (operation === 'route-leave') hooks.leave!()
    else wrapper.unmount()
    finish({ status: 200, _data: { restored: true } })
    await flushPromises()
    expect(load).not.toHaveBeenCalled()
    expect(invalidated.size).toBe(operation === 'unmount' ? 0 : 1)
    if (operation !== 'unmount')
      expect((wrapper.get('dialog').element as HTMLDialogElement).open).toBe(
        false,
      )
  },
)
