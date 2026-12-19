export interface DemoResetState {
  open: boolean
  status:
    | 'idle'
    | 'ready'
    | 'submitting'
    | 'rejected'
    | 'uncertain'
    | 'checking'
    | 'checked'
  outcome: null | 'restored' | 'unknown'
  refresh: 'idle' | 'pending' | 'ready' | 'error'
  errorCode: string | null
}
export const createDemoResetState = (): DemoResetState => ({
  open: false,
  status: 'idle',
  outcome: null,
  refresh: 'idle',
  errorCode: null,
})

export function createDemoResetController(options: {
  authenticated: () => boolean
  available?: () => boolean
  context: () => number
  replace: (state: DemoResetState) => void
  unauthenticated: () => void
  invalidate: () => void
  read: () => Promise<boolean>
  send: (signal: AbortSignal) => Promise<{ status: number; body: unknown }>
}) {
  let state = createDemoResetState()
  let revision = 0
  let confirmationContext = options.context()
  let active: AbortController | undefined
  let disposed = false
  let needsCheck = false
  const available = () => !disposed && (options.available?.() ?? true)
  function publish(next: DemoResetState) {
    state = next
    options.replace(next)
  }
  function clear() {
    revision++
    active?.abort()
    active = undefined
    needsCheck = false
    publish(createDemoResetState())
  }
  function valid(version: number, session: number) {
    if (!available() || version !== revision) return false
    if (!options.authenticated() || session !== options.context()) {
      clear()
      return false
    }
    return true
  }
  async function refresh() {
    if (
      !available() ||
      state.status === 'submitting' ||
      state.refresh === 'pending' ||
      !state.outcome
    )
      return
    if (!options.authenticated()) {
      clear()
      return
    }
    const version = ++revision
    const session = options.context()
    const unknown = state.outcome === 'unknown'
    publish({
      ...state,
      status: unknown ? 'checking' : 'idle',
      refresh: 'pending',
      errorCode: null,
    })
    // Never join a read that predates the mutation or restore lastReady on failure.
    options.invalidate()
    let success = false
    try {
      success = await options.read()
    } catch {
      /* Read Retry stays explicit. */
    }
    if (!valid(version, session)) return
    if (success) needsCheck = false
    publish({
      ...state,
      status: unknown ? (success ? 'checked' : 'uncertain') : 'idle',
      refresh: success ? 'ready' : 'error',
    })
  }
  return {
    clear,
    open() {
      if (
        !available() ||
        state.status === 'submitting' ||
        state.refresh === 'pending'
      )
        return
      if (!options.authenticated()) {
        clear()
        return
      }
      confirmationContext = options.context()
      publish({
        ...state,
        open: true,
        status: needsCheck ? 'uncertain' : 'ready',
        errorCode: null,
      })
    },
    cancel() {
      if (state.status !== 'submitting') publish({ ...state, open: false })
    },
    refresh,
    async submit() {
      if (
        !available() ||
        !state.open ||
        state.status !== 'ready' ||
        needsCheck ||
        state.refresh === 'pending'
      )
        return
      if (
        !options.authenticated() ||
        confirmationContext !== options.context()
      ) {
        clear()
        return
      }
      const version = ++revision
      const session = confirmationContext
      const request = new AbortController()
      active = request
      publish({ ...state, status: 'submitting', errorCode: null })
      let restored = false
      try {
        const response = await options.send(request.signal)
        if (!valid(version, session)) return
        if (response.status === 401) {
          clear()
          options.unauthenticated()
          return
        }
        if (
          response.status === 200 &&
          (response.body as { restored?: unknown } | null)?.restored === true
        )
          restored = true
        else if ([400, 403, 413, 415, 429].includes(response.status)) {
          publish({
            ...state,
            status: 'rejected',
            errorCode:
              response.status === 403 ? 'ORIGIN_FORBIDDEN' : 'RESET_FAILED',
          })
          return
        } else throw new Error('Unknown reset outcome')
      } catch {
        if (!valid(version, session)) return
        needsCheck = true
        publish({
          ...state,
          status: 'uncertain',
          outcome: 'unknown',
          refresh: 'idle',
          errorCode: null,
        })
      } finally {
        if (active === request) active = undefined
      }
      if (!restored || !valid(version, session)) return
      needsCheck = false
      publish({
        ...state,
        open: false,
        status: 'idle',
        outcome: 'restored',
        refresh: 'idle',
        errorCode: null,
      })
      await refresh()
    },
    dispose() {
      disposed = true
      clear()
    },
  }
}
