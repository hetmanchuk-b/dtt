export interface TabCounterState {
  status: 'idle' | 'connecting' | 'live' | 'unavailable'
  count: number | null
}

/** The SSR/hydration value is always unknown, never a process-global total. */
export function createTabCounterState(): TabCounterState {
  return { status: 'idle', count: null }
}

export function parseTabCount(payload: unknown): number | null {
  if (!payload || typeof payload !== 'object') return null
  const value = payload as { count?: unknown }
  return Object.keys(value).length === 1 &&
    typeof value.count === 'number' &&
    Number.isSafeInteger(value.count) &&
    value.count >= 0
    ? value.count
    : null
}
