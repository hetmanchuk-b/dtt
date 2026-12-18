import {
  localeStorageKey,
  productTypeStorageKey,
  parseLocale,
  parseProductType,
  type PreferencesState,
} from './state'

export function createPreferencesController(options: {
  state: () => PreferencesState
  patch: (patch: Partial<PreferencesState>) => void
  storage: () => Pick<Storage, 'getItem' | 'setItem'>
  cookie: (locale: PreferencesState['locale']) => void
}) {
  function read(key: string): string | null {
    try {
      return options.storage().getItem(key)
    } catch {
      return null
    }
  }
  function persist() {
    const state = options.state()
    try {
      options.cookie(state.locale)
    } catch {
      /* Cookies may also be blocked. */
    }
    // Separate attempts: a per-key failure must not prevent the other preference.
    for (const [key, value] of [
      [localeStorageKey, state.locale],
      [productTypeStorageKey, state.productType],
    ]) {
      try {
        options.storage().setItem(key!, value!)
      } catch {
        /* In-memory choices still work. */
      }
    }
  }
  return {
    restore() {
      options.patch({
        locale: parseLocale(read(localeStorageKey)) ?? options.state().locale,
        productType: parseProductType(read(productTypeStorageKey)) ?? 'all',
      })
      persist()
    },
    setLocale(value: unknown) {
      const locale = parseLocale(value)
      if (!locale) return
      options.patch({ locale })
      persist()
    },
    setProductType(value: unknown) {
      const productType = parseProductType(value)
      if (!productType) return
      options.patch({ productType })
      persist()
    },
  }
}
