import type { ProductTypePreference } from '../preferences/state'
import type { InventoryProduct, InventoryState } from './state'

type ProductType = Exclude<ProductTypePreference, 'all'>
const knownTypes: ProductType[] = ['Monitors', 'Laptops', 'Keyboards']

export function availableProductTypes(
  products: InventoryProduct[],
): ProductType[] {
  const present = new Set(products.map((product) => product.type))
  return knownTypes.filter((type) => present.has(type))
}

export function filterProducts(
  products: InventoryProduct[],
  type: ProductTypePreference,
): InventoryProduct[] {
  return type === 'all'
    ? products
    : products.filter((product) => product.type === type)
}

// A cleared/pending/failed list is not evidence that a saved type disappeared.
export function reconcileProductType(
  inventory: InventoryState,
  type: ProductTypePreference,
): ProductTypePreference {
  if (
    inventory.resource !== 'products' ||
    inventory.status !== 'ready' ||
    inventory.activity !== undefined ||
    type === 'all'
  )
    return type
  return availableProductTypes(inventory.products).includes(type) ? type : 'all'
}
