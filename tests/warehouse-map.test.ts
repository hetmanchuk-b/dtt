// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import { computed, createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { flushPromises, mount } from '@vue/test-utils'
import WarehouseMap from '../app/components/WarehouseMap.vue'
import { createAppStore } from '../app/store'
import { demonstrationWarehouse } from '../app/inventory/warehouse'

const mocks = vi.hoisted(() => ({ create: vi.fn() }))
vi.mock('../app/inventory/warehouse-map', () => ({
  createWarehouseMap: mocks.create,
}))
const wrappers: ReturnType<typeof mount>[] = []
function environment() {
  const store = createAppStore()
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useNuxtApp', () => ({ $store: store }))
  return store
}
afterEach(() => {
  wrappers.splice(0).forEach((wrapper) => wrapper.unmount())
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})
it('keeps the configured public location and fictional label in SSR in all locales without map APIs', async () => {
  const store = environment()
  expect(demonstrationWarehouse.coordinates).toEqual([51.508, -0.128])
  expect(demonstrationWarehouse.tileUrl).toBe(
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  )
  for (const locale of ['ru', 'en', 'uk'] as const) {
    store.commit('setLocale', locale)
    const html = await renderToString(createSSRApp(WarehouseMap))
    expect(html).toContain(demonstrationWarehouse.location[locale])
    expect(html).toContain('51.508, -0.128')
    expect(html).toContain('warehouse-test-data')
    expect(html).toContain('role="region"')
  }
  expect(mocks.create).not.toHaveBeenCalled()
})
it('isolates render/tile failures, retries, updates locale and removes every instance on repeated entry', async () => {
  const store = environment()
  mocks.create.mockImplementationOnce(() => {
    throw new Error('unavailable')
  })
  const wrapper = mount(WarehouseMap)
  wrappers.push(wrapper)
  await flushPromises()
  expect(wrapper.attributes('data-map-status')).toBe('error')
  expect(wrapper.get('[data-testid="warehouse-location"]').text()).toContain(
    '51.508',
  )
  const instance = { destroy: vi.fn(), update: vi.fn() }
  mocks.create.mockReturnValue(instance)
  await wrapper.get('[data-testid="map-retry"]').trigger('click')
  await flushPromises()
  const status = mocks.create.mock.calls[1]![2]
  status('ready')
  await flushPromises()
  expect(wrapper.attributes('data-map-status')).toBe('ready')
  store.commit('setLocale', 'en')
  await flushPromises()
  expect(instance.update).toHaveBeenCalledWith(
    expect.objectContaining({ zoomIn: 'Zoom in' }),
  )
  status('error')
  status('ready') // A later tile must not hide the failed batch.
  await flushPromises()
  expect(wrapper.attributes('data-map-status')).toBe('error')
  expect(instance.destroy).toHaveBeenCalledTimes(1)
  await wrapper.get('[data-testid="map-retry"]').trigger('click')
  await flushPromises()
  wrapper.unmount()
  expect(instance.destroy).toHaveBeenCalledTimes(2)
  status('ready')
  const next = mount(WarehouseMap)
  wrappers.push(next)
  await flushPromises()
  expect(mocks.create).toHaveBeenCalledTimes(4)
})
it('ignores an import completing after route leave/logout', async () => {
  environment()
  const wrapper = mount(WarehouseMap)
  wrapper.unmount()
  await flushPromises()
  expect(mocks.create).not.toHaveBeenCalled()
})
