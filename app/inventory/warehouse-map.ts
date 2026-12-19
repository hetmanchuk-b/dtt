// Imported only from the mounted widget; Leaflet and its CSS never execute in SSR.
import * as L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import {
  demonstrationWarehouse as warehouse,
  type WarehouseMap,
  type WarehouseMapLabels,
  type WarehouseMapStatus,
} from './warehouse'

export function createWarehouseMap(
  element: HTMLElement,
  labels: WarehouseMapLabels,
  onStatus: (status: WarehouseMapStatus) => void,
): WarehouseMap {
  let map: L.Map | undefined
  let tiles: L.TileLayer | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let disposed = false
  const clearDeadline = () => clearTimeout(timer)
  const destroy = () => {
    if (disposed) return
    disposed = true
    clearDeadline()
    tiles?.off()
    map?.remove()
    map?.off()
    // Leaflet 1.9.4 remove() leaves its container's scroll handler attached.
    L.DomEvent.off(element)
  }
  try {
    map = L.map(element, {
      zoomControl: false,
      scrollWheelZoom: false,
      // On touch devices, preserve normal one-finger page scrolling.
      dragging: !window.matchMedia('(pointer: coarse)').matches,
      touchZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    })
    map.setView(warehouse.coordinates, warehouse.zoom)
    const zoom = L.control.zoom().addTo(map)
    const marker = L.marker(warehouse.coordinates, {
      // A CSS pin avoids Leaflet's default image-path detection and extra assets.
      icon: L.divIcon({
        className: 'warehouse-pin',
        html: '<span aria-hidden="true">●</span>',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      }),
      keyboard: false,
      interactive: false,
      title: labels.marker,
      alt: labels.marker,
    }).addTo(map)
    const update = (text: WarehouseMapLabels) => {
      const pin = marker.getElement()
      pin?.setAttribute('title', text.marker)
      pin?.setAttribute('role', 'img')
      pin?.setAttribute('aria-label', text.marker)
      const controls = zoom.getContainer()
      for (const [selector, title] of [
        ['.leaflet-control-zoom-in', text.zoomIn],
        ['.leaflet-control-zoom-out', text.zoomOut],
      ]) {
        const control = controls?.querySelector(selector!)
        control?.setAttribute('title', title!)
        control?.setAttribute('aria-label', title!)
      }
    }
    update(labels)
    tiles = L.tileLayer(warehouse.tileUrl, {
      maxZoom: 19,
      // Native browser cache/UA; no app cookie, fetch wrapper, proxy or secret.
      crossOrigin: 'anonymous',
      referrerPolicy: 'strict-origin-when-cross-origin',
      keepBuffer: 0,
      updateWhenIdle: true,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    })
    tiles.on('loading', () => {
      if (disposed) return
      clearDeadline()
      onStatus('loading')
      timer = setTimeout(() => {
        if (!disposed) onStatus('error')
      }, 15_000)
    })
    tiles.on('load', () => {
      if (disposed) return
      clearDeadline()
      onStatus('ready')
    })
    tiles.on('tileerror', () => {
      if (!disposed) onStatus('error')
    })
    tiles.addTo(map)
    return { update, destroy }
  } catch (error) {
    destroy()
    throw error
  }
}
