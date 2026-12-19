// A public square, not an actual warehouse or a private/user address.
export const demonstrationWarehouse = {
  coordinates: [51.508, -0.128] as [number, number],
  location: {
    ru: 'Трафальгарская площадь, Лондон, Великобритания',
    en: 'Trafalgar Square, London, United Kingdom',
    uk: 'Трафальгарська площа, Лондон, Велика Британія',
  },
  zoom: 14,
  tileUrl: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
} as const

export type WarehouseMapStatus = 'loading' | 'ready' | 'error'
export interface WarehouseMapLabels {
  marker: string
  zoomIn: string
  zoomOut: string
}
export interface WarehouseMap {
  update: (labels: WarehouseMapLabels) => void
  destroy: () => void
}
