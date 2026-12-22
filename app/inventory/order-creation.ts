import { parseInventory, type OrderSummary } from './state'

export interface OrderCreationInput {
  title: string
  description: string
  date: string
}
export interface OrderCreationState {
  open: boolean
  status: 'ready' | 'submitting' | 'rejected' | 'uncertain' | 'checking'
  errorCode: string | null
}
export const createOrderCreationState = (): OrderCreationState => ({
  open: false,
  status: 'ready',
  errorCode: null,
})

// Use local calendar fields, not toISOString(): the form asks for today's day,
// while the API maps the chosen calendar string to UTC midnight unchanged.
export function localCalendarDay(now = new Date()): string {
  return `${String(now.getFullYear()).padStart(4, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
export function validCreationDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000'))
    return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  )
}
export function createOrderCreationController(options: {
  authenticated: () => boolean
  context: () => number
  replace: (state: OrderCreationState) => void
  unauthenticated: () => void
  created: (order: OrderSummary) => void
  refresh: () => Promise<boolean>
  send: (
    input: OrderCreationInput,
    signal: AbortSignal,
  ) => Promise<{ status: number; body: unknown }>
}) {
  let state = createOrderCreationState()
  let revision = 0
  let active: AbortController | undefined
  let disposed = false
  function publish(next: OrderCreationState) {
    state = next
    options.replace(next)
  }
  function clear() {
    revision++
    active?.abort()
    active = undefined
    publish(createOrderCreationState())
  }
  function valid(version: number, context: number) {
    return (
      !disposed &&
      version === revision &&
      options.authenticated() &&
      context === options.context()
    )
  }
  return {
    clear,
    open() {
      if (disposed || state.open || !options.authenticated()) return
      clear()
      publish({ ...state, open: true })
    },
    async submit(input: OrderCreationInput) {
      if (
        disposed ||
        !state.open ||
        !['ready', 'rejected'].includes(state.status) ||
        !options.authenticated()
      )
        return
      const body = {
        title: input.title.trim(),
        description: input.description.trim(),
        date: input.date,
      }
      if (
        !body.title ||
        body.title.length > 255 ||
        body.description.length > 2000 ||
        !validCreationDay(body.date)
      ) {
        publish({
          ...state,
          status: 'rejected',
          errorCode: 'INVALID_ORDER_INPUT',
        })
        return
      }
      const version = ++revision
      const context = options.context()
      const request = new AbortController()
      active = request
      publish({ ...state, status: 'submitting', errorCode: null })
      try {
        const response = await options.send(body, request.signal)
        if (!valid(version, context)) return
        if (response.status === 401) {
          clear()
          options.unauthenticated()
          return
        }
        if ([400, 403, 413, 415].includes(response.status)) {
          publish({
            ...state,
            status: 'rejected',
            errorCode:
              response.status === 403
                ? 'ORIGIN_FORBIDDEN'
                : 'INVALID_ORDER_INPUT',
          })
          return
        }
        if (response.status !== 201) throw new Error('Unknown creation result')
        const order = parseInventory('orders', {
          orders: [(response.body as { order?: unknown } | null)?.order],
        }).orders[0]!
        if (
          order.title !== body.title ||
          order.date !== `${body.date}T00:00:00.000Z` ||
          order.productCount !== 0 ||
          order.totals.USD !== '0.00' ||
          order.totals.UAH !== '0.00'
        )
          throw new Error('Unknown creation result')
        clear()
        options.created(order)
      } catch {
        if (valid(version, context))
          publish({
            ...state,
            status: 'uncertain',
            errorCode: 'ORDER_CREATE_UNCERTAIN',
          })
      } finally {
        if (active === request) active = undefined
      }
    },
    async check() {
      if (
        disposed ||
        !state.open ||
        state.status !== 'uncertain' ||
        !options.authenticated()
      )
        return
      const version = ++revision
      const context = options.context()
      publish({
        ...state,
        status: 'checking',
        errorCode: 'ORDER_CREATE_CHECKING',
      })
      let success = false
      try {
        success = await options.refresh()
      } catch {
        /* Remain uncertain. */
      }
      if (valid(version, context))
        publish({
          ...state,
          status: 'uncertain',
          errorCode: success
            ? 'ORDER_CREATE_CHECKED_UNKNOWN'
            : 'ORDER_CREATE_CHECK_FAILED',
        })
    },
    dispose() {
      disposed = true
      clear()
    },
  }
}
