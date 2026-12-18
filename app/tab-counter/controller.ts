import type { Socket } from 'socket.io-client'
import {
  createTabCounterState,
  parseTabCount,
  type TabCounterState,
} from './state'

interface ServerEvents {
  'tabs:count': (payload: unknown) => void
}
export type CounterSocket = Pick<
  Socket<ServerEvents>,
  'connected' | 'active' | 'on' | 'off' | 'connect' | 'disconnect'
>

/** One socket per eligible tab, not per page/component. No credentials or DOM. */
export function createTabCounterController(options: {
  replace: (state: TabCounterState) => void
  createSocket: () => CounterSocket
  // Reuse the existing authoritative session check, not a new auth mechanism.
  revalidate: () => Promise<boolean>
}) {
  let disposed = false
  let connection:
    | {
        key: string
        stop: () => void
      }
    | undefined

  function clear() {
    const previous = connection
    connection = undefined // invalidate callbacks before disconnecting
    previous?.stop()
    options.replace(createTabCounterState())
  }

  function sync(key: string | null) {
    if (disposed || connection?.key === key) return
    if (!key) {
      clear()
      return
    }
    clear()
    const socket = options.createSocket()
    let retry: ReturnType<typeof setTimeout> | undefined
    let checking = false
    let failures = 0
    const entry = { key, stop }
    connection = entry
    const current = () => !disposed && connection === entry
    const replace = (state: TabCounterState) => {
      if (current()) options.replace(state)
    }

    function scheduleRecheck() {
      if (!current() || retry || checking) return
      // Socket.IO retries transport failures itself. Middleware denials and
      // server-forced disconnects require an explicit connect, after validation.
      const delay = Math.min(1000 * 2 ** Math.min(failures++, 5), 30000)
      retry = setTimeout(() => {
        retry = undefined
        checking = true
        void options
          .revalidate()
          .catch(() => false)
          .then((valid) => {
            checking = false
            if (!current()) return
            if (valid) {
              replace({ status: 'connecting', count: null })
              socket.connect()
            } else scheduleRecheck()
          })
      }, delay)
    }
    function connected() {
      if (!current()) return
      clearTimeout(retry)
      retry = undefined
      replace({ status: 'connecting', count: null })
    }
    function unavailable() {
      replace({ status: 'unavailable', count: null })
      if (!socket.active) scheduleRecheck()
    }
    function counted(payload: unknown) {
      if (!current() || !socket.connected) return
      const count = parseTabCount(payload)
      if (count === null) replace({ status: 'unavailable', count: null })
      else {
        failures = 0
        replace({ status: 'live', count })
      }
    }
    function stop() {
      clearTimeout(retry)
      socket.off('connect', connected)
      socket.off('disconnect', unavailable)
      socket.off('connect_error', unavailable)
      socket.off('tabs:count', counted)
      socket.disconnect()
    }
    // Register once, never inside connect/reconnect handlers.
    socket.on('connect', connected)
    socket.on('disconnect', unavailable)
    socket.on('connect_error', unavailable)
    socket.on('tabs:count', counted)
    replace({ status: 'connecting', count: null })
    socket.connect()
  }
  return {
    sync,
    clear,
    dispose() {
      if (disposed) return
      disposed = true
      clear()
    },
  }
}
