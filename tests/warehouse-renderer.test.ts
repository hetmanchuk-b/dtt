// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest'
import * as L from 'leaflet'
import { createWarehouseMap } from '../app/inventory/warehouse-map'

const labels = {
  marker: 'Fictional warehouse',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
}
const cleanups: (() => void)[] = []
afterEach(() => {
  cleanups.splice(0).forEach((destroy) => destroy())
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.useRealTimers()
})
function render(coarse = false) {
  vi.spyOn(window, 'matchMedia').mockReturnValue({
    matches: coarse,
  } as MediaQueryList)
  const add = vi.spyOn(L.Map.prototype, 'addLayer')
  const remove = vi.spyOn(L.Map.prototype, 'remove')
  const element = document.createElement('div')
  document.body.append(element)
  const status = vi.fn()
  const instance = createWarehouseMap(element, labels, status)
  cleanups.push(instance.destroy)
  const tiles = add.mock.calls
    .map(([layer]) => layer)
    .find((layer) => layer instanceof L.TileLayer) as L.TileLayer
  return {
    element,
    status,
    instance,
    tiles,
    remove,
    map: add.mock.contexts[0] as L.Map,
  }
}
it('creates one noninteractive pin, accessible controls and policy-compliant native tile requests', () => {
  const { element, instance, tiles } = render()
  expect(element.querySelectorAll('.warehouse-pin')).toHaveLength(1)
  expect(
    element.querySelector('.warehouse-pin')?.getAttribute('role'),
  ).not.toBe('button')
  expect(
    element.querySelector('.warehouse-pin')?.getAttribute('tabindex'),
  ).toBeNull()
  expect(
    element.querySelector('.leaflet-control-attribution')?.textContent,
  ).toContain('OpenStreetMap')
  expect(tiles.options).toMatchObject({
    crossOrigin: 'anonymous',
    referrerPolicy: 'strict-origin-when-cross-origin',
    keepBuffer: 0,
  })
  const tile = tiles.createTile(
    { x: 1, y: 1, z: 1 } as L.Coords,
    () => {},
  ) as HTMLImageElement
  expect(tile.crossOrigin).toBe('anonymous')
  expect(tile.referrerPolicy).toBe('strict-origin-when-cross-origin')
  expect(tile.src).toBe('https://tile.openstreetmap.org/14/1/1.png')
  instance.update({ ...labels, zoomIn: 'Приблизить' })
  expect(
    element
      .querySelector('.leaflet-control-zoom-in')
      ?.getAttribute('aria-label'),
  ).toBe('Приблизить')
})
it('preserves touch scrolling and disables wheel zoom without disabling keyboard navigation', () => {
  const { map } = render(true)
  expect(map.dragging.enabled()).toBe(false)
  expect(map.touchZoom.enabled()).toBe(false)
  expect(map.scrollWheelZoom.enabled()).toBe(false)
  expect(map.keyboard.enabled()).toBe(true)
})
it('reports tile load/failure/deadline and removes native Leaflet resources idempotently', () => {
  vi.useFakeTimers()
  const { element, status, instance, tiles, remove } = render()
  tiles.fire('loading')
  expect(status).toHaveBeenLastCalledWith('loading')
  tiles.fire('load')
  expect(status).toHaveBeenLastCalledWith('ready')
  vi.advanceTimersByTime(15_000)
  expect(status).toHaveBeenLastCalledWith('ready')
  tiles.fire('loading')
  vi.advanceTimersByTime(15_000)
  expect(status).toHaveBeenLastCalledWith('error')
  tiles.fire('tileerror')
  expect(status).toHaveBeenLastCalledWith('error')
  instance.destroy()
  instance.destroy()
  expect(remove).toHaveBeenCalledTimes(1)
  expect(element.querySelector('.warehouse-pin')).toBeNull()
  expect(tiles.listens('loading')).toBe(false)
  expect(tiles.listens('tileerror')).toBe(false)
  status.mockClear()
  tiles.fire('load')
  vi.runAllTimers()
  expect(status).not.toHaveBeenCalled()
})
it('cleans a partial initialization failure so the same container can be reused', () => {
  vi.spyOn(window, 'matchMedia').mockReturnValue({
    matches: false,
  } as MediaQueryList)
  const element = document.createElement('div')
  document.body.append(element)
  const original = L.Marker.prototype.onAdd
  const marker = vi
    .spyOn(L.Marker.prototype, 'onAdd')
    .mockImplementationOnce(function (map) {
      original.call(this, map)
      throw new Error('render failed')
    })
  expect(() => createWarehouseMap(element, labels, vi.fn())).toThrow(
    'render failed',
  )
  marker.mockRestore()
  const instance = createWarehouseMap(element, labels, vi.fn())
  cleanups.push(instance.destroy)
  expect(element.querySelectorAll('.warehouse-pin')).toHaveLength(1)
})
