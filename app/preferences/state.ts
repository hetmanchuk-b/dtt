export type Locale = 'ru' | 'en' | 'uk'
export type ProductTypePreference = 'all' | 'Monitors' | 'Laptops' | 'Keyboards'
export interface PreferencesState {
  locale: Locale
  productType: ProductTypePreference
}
export const localeCookieName = 'inventory_locale'
export const localeStorageKey = 'inventory:locale'
export const productTypeStorageKey = 'inventory:product-type'

export function parseLocale(value: unknown): Locale | null {
  return value === 'ru' || value === 'en' || value === 'uk' ? value : null
}
export function parseProductType(value: unknown): ProductTypePreference | null {
  return value === 'all' ||
    value === 'Monitors' ||
    value === 'Laptops' ||
    value === 'Keyboards'
    ? value
    : null
}
export function createPreferencesState(): PreferencesState {
  return { locale: 'ru', productType: 'all' }
}
