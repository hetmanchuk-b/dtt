import { placeholderPhoto } from '../../shared/product-photo.mjs'
export { placeholderPhoto } from '../../shared/product-photo.mjs'

/** Single, deterministic baseline for explicit initial seed and future demo reset.
 * Money is integer minor-unit text; timestamps are UTC instants, warranties dates.
 */
export const baselineVersion = 1

export const baselineOrders = [
  {
    id: 1,
    title: 'Order 1',
    date: '2017-06-29T12:09:33Z',
    description: 'Office displays',
  },
  {
    id: 2,
    title: 'Order 2',
    date: '2018-01-15T08:30:00Z',
    description: 'Workstations',
  },
  {
    id: 3,
    title: 'Order 3',
    date: '2020-02-29T14:05:00Z',
    description: 'Input devices',
  },
  {
    id: 4,
    title:
      'Order 4 — Equipment for the demonstration warehouse and remote workstations',
    date: '2024-10-27T00:30:00Z',
    description: 'Mixed equipment',
  },
  {
    id: 5,
    title: 'Order 5',
    date: '2025-12-31T23:59:59Z',
    description: 'Replacement inventory',
  },
  {
    id: 6,
    title: 'Order 6 — Empty receipt',
    date: '2026-01-01T00:00:00Z',
    description: 'Intentionally empty demonstration order',
  },
]

const types = ['Monitors', 'Laptops', 'Keyboards']
const names = [
  'Dell UltraSharp 27',
  'Lenovo ThinkPad T14',
  'Logitech MX Keys',
  'Samsung ViewFinity',
  'HP EliteBook 840',
  'Keychron K8',
  'LG UltraWide — Extended desktop display for the demonstration warehouse inventory and monitoring station',
  'Dell Latitude 5440',
  'Microsoft Ergonomic',
  'ASUS ProArt',
  'Framework Laptop 13',
  'Logitech K380',
  'BenQ DesignVue',
  'Acer Swift 3',
  'Ducky One 3',
  'Philips Brilliance',
  'Apple MacBook Air',
  'Cherry Stream',
  'EIZO FlexScan',
  'ASUS Zenbook 14',
]

export const baselineProducts = names.map((title, index) => ({
  id: index + 1,
  serialNumber: String(1234 + index),
  isNew: index % 4 === 0 ? 0 : 1,
  photo: placeholderPhoto,
  title,
  type: types[index % types.length],
  specification: `Demonstration specification ${index + 1}`,
  guarantee: {
    start: ['2024-01-01', '2024-02-29', '2025-06-29', '2026-12-31'][index % 4],
    end: ['2025-01-01', '2026-02-28', '2028-06-29', '2029-12-31'][index % 4],
  },
  price: [
    {
      minor: String(10000 + index * 137 + (index % 2 ? 99 : 10)),
      symbol: 'USD',
      isDefault: 0,
    },
    {
      minor: String(260000 + index * 2371 + (index % 3 ? 25 : 5)),
      symbol: 'UAH',
      isDefault: 1,
    },
  ],
  order: Math.floor(index / 4) + 1,
  date: baselineOrders[Math.floor(index / 4)].date,
}))
