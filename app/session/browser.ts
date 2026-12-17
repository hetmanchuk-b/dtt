import {
  SessionClientError,
  type SessionDriver,
  type SessionSignal,
} from './controller'

const channelName = 'inventory:session'
const eventKey = 'inventory:session:event'
const lockName = 'inventory:session:mutation'

function lockApiDenied(error: unknown) {
  return (
    error instanceof DOMException &&
    ['SecurityError', 'NotAllowedError', 'NotSupportedError'].includes(
      error.name,
    )
  )
}

/** Browser-only factory; importing it does not touch browser globals. */
export function createBrowserSession(
  window: Window,
  navigator: Navigator,
): SessionDriver {
  let channel: BroadcastChannel | undefined
  let storage: Storage | undefined
  let closed = false
  const waiting = new Set<AbortController>()
  const seen = new Set<string>()
  try {
    channel = new BroadcastChannel(channelName)
  } catch {
    /* Use the event/poll fallback. */
  }
  try {
    storage = window.localStorage
    storage.setItem(`${eventKey}:probe`, '1')
    storage.removeItem(`${eventKey}:probe`)
  } catch {
    storage = undefined
  }

  return {
    async lock(operation, required) {
      if (closed) throw new SessionClientError('COORDINATION_UNAVAILABLE')
      let locks: LockManager | undefined
      try {
        locks = navigator.locks
      } catch (error) {
        if (!required && lockApiDenied(error)) return operation()
        throw new SessionClientError('COORDINATION_UNAVAILABLE')
      }
      if (!locks?.request) {
        if (required) throw new SessionClientError('COORDINATION_UNAVAILABLE')
        return operation()
      }
      const abort = new AbortController()
      waiting.add(abort)
      let acquired = false
      const timeout = setTimeout(() => abort.abort(), 10000)
      try {
        return await locks.request(
          lockName,
          { signal: abort.signal },
          async () => {
            acquired = true
            clearTimeout(timeout)
            return operation()
          },
        )
      } catch (error) {
        if (!acquired) {
          // A definite API denial is not a queued lock held by another tab.
          // Never bypass a live lock merely because its wait timed out.
          if (
            !required &&
            !closed &&
            !abort.signal.aborted &&
            lockApiDenied(error)
          )
            return operation()
          throw new SessionClientError('COORDINATION_UNAVAILABLE')
        }
        throw error
      } finally {
        clearTimeout(timeout)
        waiting.delete(abort)
      }
    },
    publish(kind) {
      if (closed) return
      const message = { kind, nonce: `${Date.now()}-${Math.random()}` }
      // Both transports allow a fallback-only peer to hear a normal peer.
      try {
        channel?.postMessage(message)
      } catch {
        /* Recheck on focus/poll. */
      }
      try {
        storage?.setItem(eventKey, JSON.stringify(message))
        storage?.removeItem(eventKey)
      } catch {
        /* Storage is optional; no credentials are ever written. */
      }
    },
    listen(receive, wake) {
      const message = (data: unknown) => {
        if (!data || typeof data !== 'object') return
        const value = data as { kind?: unknown; nonce?: unknown }
        if (
          !['changed', 'logout', 'expired'].includes(String(value.kind)) ||
          typeof value.nonce !== 'string' ||
          value.nonce.length > 80 ||
          seen.has(value.nonce)
        )
          return
        seen.add(value.nonce)
        if (seen.size > 100) seen.delete(seen.values().next().value!)
        receive(value.kind as SessionSignal)
      }
      const onMessage = (event: MessageEvent) => message(event.data)
      const onStorage = (event: StorageEvent) => {
        if (
          event.key !== eventKey ||
          !event.newValue ||
          event.newValue.length > 512
        )
          return
        try {
          message(JSON.parse(event.newValue))
        } catch {
          /* Ignore malformed signals. */
        }
      }
      const onVisible = () => {
        if (window.document.visibilityState === 'visible') wake()
      }
      const onPageShow = (event: PageTransitionEvent) => {
        if (event.persisted) wake()
      }
      channel?.addEventListener('message', onMessage)
      window.addEventListener('storage', onStorage)
      window.addEventListener('focus', wake)
      window.addEventListener('pageshow', onPageShow)
      window.document.addEventListener('visibilitychange', onVisible)
      // Even if a peer loses a transport after startup, authoritative polling
      // repairs missed notices. Anonymous polling without a cookie does not hit DB.
      const poll = setInterval(wake, channel || storage ? 60000 : 5000)
      return () => {
        closed = true
        for (const abort of waiting) abort.abort()
        waiting.clear()
        clearInterval(poll)
        channel?.removeEventListener('message', onMessage)
        channel?.close()
        window.removeEventListener('storage', onStorage)
        window.removeEventListener('focus', wake)
        window.removeEventListener('pageshow', onPageShow)
        window.document.removeEventListener('visibilitychange', onVisible)
        seen.clear()
      }
    },
  }
}
