import type { InventoryState } from './state'

export interface ProductTypeCount {
  type: string
  count: number
}
export interface OverviewSummary {
  total: number
  groups: ProductTypeCount[]
}

// A null model is not an empty inventory. Never group an unrelated/unready read.
// Retained ready data during refresh is paired with activity/stale feedback by the UI.
export function overviewSummary(state: InventoryState): OverviewSummary | null {
  if (state.resource !== 'products' || state.status !== 'ready') return null
  const counts = new Map<string, number>()
  for (const product of state.products)
    counts.set(product.type, (counts.get(product.type) ?? 0) + 1)
  return {
    total: state.products.length,
    // Code-point ordering is independent of locale, input order and SSR ICU data.
    groups: [...counts]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([type, count]) => ({ type, count })),
  }
}
