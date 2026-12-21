import {
  createOrderDetailController,
  createOrderDetailState,
  type InitialOrderSelection,
} from './order-detail'

type DetailOptions = Parameters<typeof createOrderDetailController>[0]

// A short-lived initial reader, separate from the mounted workspace lifecycle.
export async function loadInitialOrderSelection(
  options: Pick<DetailOptions, 'authenticated' | 'unauthenticated' | 'send'> & {
    id: number | null
    context: () => number
    onInvalidated: (callback: () => void) => () => void
    signal: AbortSignal
  },
): Promise<InitialOrderSelection> {
  const empty = (): InitialOrderSelection => ({
    state: createOrderDetailState(),
    missing: false,
  })
  const result = empty()
  const context = options.context()
  const current = () =>
    options.authenticated() &&
    options.context() === context &&
    !options.signal.aborted
  if (options.id === null || !current()) return result
  const controller = createOrderDetailController({
    authenticated: current,
    replace: (state) => {
      result.state = state
    },
    missing: () => {
      result.missing = true
    },
    unauthenticated: options.unauthenticated,
    send: options.send,
  })
  const stop = options.onInvalidated(controller.clear)
  options.signal.addEventListener('abort', controller.clear, { once: true })
  try {
    await controller.load(options.id)
    return current() ? { ...result } : empty()
  } finally {
    stop()
    options.signal.removeEventListener('abort', controller.clear)
    controller.dispose()
  }
}
