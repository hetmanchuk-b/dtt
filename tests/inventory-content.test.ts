// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createSSRApp, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import InventoryContent from '../app/components/InventoryContent.vue'
import { createAppStore } from '../app/store'
import {
  createInventoryState,
  type InventoryState,
} from '../app/inventory/state'

type ViewState = InventoryState
const ready = (activity?: ViewState['activity']): ViewState => ({
  ...createInventoryState(),
  resource: 'orders',
  status: 'ready',
  ...(activity ? { activity } : {}),
})
const pending = (navigation = false): ViewState =>
  ready({
    resource: navigation ? 'products' : 'orders',
    status: 'pending',
    navigation,
  })
const failed = (): ViewState =>
  ready({ resource: 'orders', status: 'error', navigation: false })
const wrappers: ReturnType<typeof mount>[] = []
beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.clearAllTimers()
  vi.restoreAllMocks()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})
function environment(initial: InventoryState = ready()) {
  const store = createAppStore()
  store.commit('patchSession', { status: 'authenticated' })
  store.commit('replaceInventory', initial)
  const load = vi.fn()
  vi.stubGlobal('useNuxtApp', () => ({ $store: store, $inventory: { load } }))
  return { store, load }
}
function setup(initial: InventoryState = ready(), state?: InventoryState) {
  const env = environment(initial)
  const wrapper = mount(InventoryContent, {
    attachTo: document.body,
    props: { resource: 'orders', ...(state ? { state } : {}) },
    slots: {
      default: () => h('input', { 'aria-label': 'Retained list control' }),
    },
  })
  wrappers.push(wrapper)
  return { ...env, wrapper }
}
async function advance(milliseconds: number) {
  vi.advanceTimersByTime(milliseconds)
  await nextTick()
}

describe('InventoryContent retained ready view', () => {
  it('keeps exact slot/results DOM, control value and focus through fast refresh without an indicator', async () => {
    const { wrapper, store } = setup()
    const results = wrapper.get('.inventory-results').element
    const input = wrapper.get('input').element
    input.value = 'unsaved local UI state'
    input.focus()
    const schedule = vi.spyOn(globalThis, 'setTimeout')
    const cancel = vi.spyOn(globalThis, 'clearTimeout')
    store.commit('replaceInventory', pending())
    await nextTick()
    const timer = schedule.mock.results.find(
      (_, index) => schedule.mock.calls[index]?.[1] === 200,
    )!.value
    expect(wrapper.attributes('aria-busy')).toBe('true')
    await advance(199)
    expect(wrapper.find('.inventory-update-status').exists()).toBe(false)
    expect(wrapper.get('input').element).toBe(input)
    expect(wrapper.get('.inventory-results').element).toBe(results)
    expect(document.activeElement).toBe(input)
    store.commit('replaceInventory', ready())
    await nextTick()
    await advance(1000)
    expect(wrapper.attributes('aria-busy')).toBe('false')
    expect(wrapper.find('[role="status"]').exists()).toBe(false)
    expect(wrapper.get('input').element).toBe(input)
    expect(input.value).toBe('unsaved local UI state')
    expect(document.activeElement).toBe(input)
    expect(cancel).toHaveBeenCalledWith(timer)
  })

  it.each([false, true])(
    'shows a delayed non-blocking status for navigation=%s without replacing the slot',
    async (navigation) => {
      const { wrapper, store } = setup()
      const input = wrapper.get('input').element
      input.focus()
      store.commit('replaceInventory', pending(navigation))
      await nextTick()
      await advance(199)
      expect(wrapper.find('.inventory-update-status').exists()).toBe(false)
      await advance(1)
      expect(wrapper.get('.inventory-update-status').text()).toBe(
        navigation ? 'Загрузка следующей страницы…' : 'Обновление данных…',
      )
      expect(wrapper.get('.inventory-update-status').attributes('role')).toBe(
        'status',
      )
      expect(wrapper.get('input').element).toBe(input)
      expect(document.activeElement).toBe(input)
      store.commit('replaceInventory', ready())
      await nextTick()
      expect(wrapper.find('.inventory-update-status').exists()).toBe(false)
      expect(wrapper.get('input').element).toBe(input)
    },
  )

  it('keeps the indicator visible when one pending navigation advances from validation to its GET', async () => {
    const { wrapper, store } = setup(pending(true))
    await advance(200)
    expect(wrapper.find('.inventory-update-status').exists()).toBe(true)
    store.commit('replaceInventory', pending(true))
    await nextTick()
    expect(wrapper.find('.inventory-update-status').exists()).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('retains the list on refresh failure and moves focused Retry before loading removes it', async () => {
    const { wrapper, store, load } = setup(pending())
    const input = wrapper.get('input').element
    input.focus()
    await advance(200)
    store.commit('replaceInventory', failed())
    await nextTick()
    expect(wrapper.attributes('aria-busy')).toBe('false')
    expect(wrapper.get('.alert-warning [role="status"]').text()).toBe(
      'Не удалось обновить данные. Показанные данные сохранены и могут быть устаревшими.',
    )
    expect(wrapper.find('.inventory-update-status').exists()).toBe(false)
    expect(wrapper.get('input').element).toBe(input)
    expect(document.activeElement).toBe(input)
    const retry = wrapper.get('button')
    retry.element.focus()
    load.mockImplementation(() => {
      // Focus must be repaired before the synchronous controller mutation.
      expect(document.activeElement).toBe(wrapper.element)
      store.commit('replaceInventory', pending())
    })
    await retry.trigger('click')
    expect(load).toHaveBeenCalledExactlyOnceWith('orders', { preserve: true })
    expect(wrapper.find('button').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.element)
    expect(wrapper.attributes('tabindex')).toBe('-1')
    expect(wrapper.get('input').element).toBe(input)
    await advance(200)
    store.commit('replaceInventory', ready())
    await nextTick()
    expect(wrapper.get('input').element).toBe(input)
    expect(document.activeElement).toBe(wrapper.element)
  })

  it.each([true, false])(
    'repairs focus only when Retry owns it on external error removal (focused=%s)',
    async (focused) => {
      const { wrapper, store } = setup(failed())
      const input = wrapper.get('input').element
      const retry = wrapper.get('button').element
      ;(focused ? retry : input).focus()
      store.commit('replaceInventory', ready())
      await nextTick()
      expect(document.activeElement).toBe(focused ? wrapper.element : input)
      expect(wrapper.get('input').element).toBe(input)
    },
  )

  it('does not steal another control focus when Retry is clicked programmatically', async () => {
    const { wrapper, load } = setup(failed())
    const input = wrapper.get('input').element
    input.focus()
    await wrapper.get('button').trigger('click')
    expect(load).toHaveBeenCalledWith('orders', { preserve: true })
    expect(document.activeElement).toBe(input)
  })

  it('uses a supplied outgoing snapshot for both readiness and delayed navigation status', async () => {
    const { wrapper, store } = setup(ready(), ready())
    const input = wrapper.get('input').element
    input.focus()
    store.commit('replaceInventory', {
      ...createInventoryState(),
      resource: 'products',
      status: 'ready',
    })
    await wrapper.setProps({ state: pending(true) })
    await advance(200)
    expect(wrapper.get('input').element).toBe(input)
    expect(document.activeElement).toBe(input)
    expect(wrapper.get('.inventory-update-status').text()).toBe(
      'Загрузка следующей страницы…',
    )
    await wrapper.setProps({ state: ready() })
    expect(wrapper.find('.inventory-update-status').exists()).toBe(false)
    expect(wrapper.get('input').element).toBe(input)
  })

  it('reactively translates update, navigation, stale-data warning and Retry in RU/EN/UK', async () => {
    const { wrapper, store } = setup(pending())
    const input = wrapper.get('input').element
    await advance(200)
    store.commit('setLocale', 'en')
    await nextTick()
    expect(wrapper.get('.inventory-update-status').text()).toBe(
      'Updating data…',
    )
    expect(vi.getTimerCount()).toBe(0)
    for (const [locale, updating, navigating, warning, retry] of [
      [
        'ru',
        'Обновление данных…',
        'Загрузка следующей страницы…',
        'Не удалось обновить данные. Показанные данные сохранены и могут быть устаревшими.',
        'Повторить загрузку',
      ],
      [
        'en',
        'Updating data…',
        'Loading the next page…',
        'Could not update data. Displayed data has been retained and may be outdated.',
        'Retry loading',
      ],
      [
        'uk',
        'Оновлення даних…',
        'Завантаження наступної сторінки…',
        'Не вдалося оновити дані. Показані дані збережено й вони можуть бути застарілими.',
        'Повторити завантаження',
      ],
    ]) {
      store.commit('setLocale', locale)
      store.commit('replaceInventory', pending())
      await nextTick()
      await advance(200)
      expect(wrapper.get('.inventory-update-status').text()).toBe(updating)
      store.commit('replaceInventory', pending(true))
      await nextTick()
      await advance(200)
      expect(wrapper.get('.inventory-update-status').text()).toBe(navigating)
      store.commit('replaceInventory', failed())
      await nextTick()
      expect(wrapper.get('.alert-warning [role="status"]').text()).toBe(warning)
      expect(wrapper.get('button').text()).toBe(retry)
      expect(wrapper.get('input').element).toBe(input)
    }
    store.commit('setLocale', 'en')
    await nextTick()
    expect(wrapper.get('button').text()).toBe('Retry loading')
    expect(wrapper.get('.alert-warning').text()).toContain('may be outdated')
  })
})

describe('InventoryContent initial states and disposal', () => {
  it('keeps full pending/error branches and initial Retry without a retained snapshot', async () => {
    const initial = { ...createInventoryState(), status: 'pending' } as const
    const { wrapper, store, load } = setup(initial)
    expect(wrapper.attributes('aria-busy')).toBe('true')
    expect(wrapper.get('[role="status"]').text()).toBe('Загрузка данных…')
    expect(wrapper.find('input').exists()).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
    store.commit('replaceInventory', { ...initial, status: 'error' })
    await nextTick()
    expect(wrapper.attributes('aria-busy')).toBe('false')
    expect(wrapper.get('[role="alert"]').text()).toBe(
      'Не удалось загрузить данные. Попробуйте ещё раз.',
    )
    const retry = wrapper.get('button')
    retry.element.focus()
    load.mockImplementation(() => {
      expect(document.activeElement).toBe(wrapper.element)
      store.commit('replaceInventory', initial)
    })
    await retry.trigger('click')
    expect(load).toHaveBeenCalledExactlyOnceWith('orders')
    expect(wrapper.get('[role="status"]').text()).toBe('Загрузка данных…')
    expect(document.activeElement).toBe(wrapper.element)
  })

  it('does not render a mismatching resource snapshot or its background error', () => {
    const { wrapper } = setup({ ...failed(), resource: 'products' })
    expect(wrapper.find('input').exists()).toBe(false)
    expect(wrapper.find('.alert-warning').exists()).toBe(false)
    expect(wrapper.get('[role="status"]').text()).toBe('Загрузка данных…')
  })

  it('cancels delayed feedback on auth-clear and starts a fresh delay after re-entry', async () => {
    const { wrapper, store } = setup(pending())
    await advance(100)
    store.commit('clearProtectedState', 'SIGNED_OUT')
    await nextTick()
    expect(vi.getTimerCount()).toBe(0)
    await advance(1000)
    expect(wrapper.find('.inventory-update-status').exists()).toBe(false)
    expect(wrapper.find('input').exists()).toBe(false)
    store.commit('replaceInventory', pending())
    await nextTick()
    await advance(199)
    expect(wrapper.find('.inventory-update-status').exists()).toBe(false)
    await advance(1)
    expect(wrapper.get('.inventory-update-status').text()).toBe(
      'Обновление данных…',
    )
  })

  it('clears the pending timer on unmount and never schedules from later store updates', async () => {
    const { wrapper, store } = setup(pending())
    expect(vi.getTimerCount()).toBe(1)
    wrapper.unmount()
    wrappers.splice(wrappers.indexOf(wrapper), 1)
    expect(vi.getTimerCount()).toBe(0)
    store.commit('replaceInventory', pending(true))
    await nextTick()
    await advance(1000)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('does not schedule browser feedback during SSR with retained pending data', async () => {
    environment(pending())
    const schedule = vi.spyOn(globalThis, 'setTimeout')
    const html = await renderToString(
      createSSRApp({
        render: () =>
          h(InventoryContent, { resource: 'orders' }, () => h('p', 'Snapshot')),
      }),
    )
    expect(html).toContain('Snapshot')
    expect(html).toContain('aria-busy="true"')
    expect(html).not.toContain('Обновление данных…')
    expect(schedule).not.toHaveBeenCalledWith(expect.any(Function), 200)
  })
})
