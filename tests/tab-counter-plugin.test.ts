import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { createAppStore } from '../app/store'

const transport = vi.hoisted(() => ({ io: vi.fn() }))
vi.mock('socket.io-client', () => ({ io: transport.io }))

async function harness(hydrating = false) {
  const store = createAppStore()
  const sockets: {
    connect: ReturnType<typeof vi.fn>
    disconnect: ReturnType<typeof vi.fn>
    off: ReturnType<typeof vi.fn>
  }[] = []
  transport.io.mockReset().mockImplementation(() => {
    const socket = {
      connected: false,
      active: true,
      on: vi.fn(),
      off: vi.fn(),
      connect: vi.fn(),
      disconnect: vi.fn(),
    }
    sockets.push(socket)
    return socket
  })
  const hooks = new Map<string, () => void>()
  const router = {
    currentRoute: ref({ path: '/orders', meta: { requiresAuth: true } }),
  }
  let invalidated!: () => void
  let unmount!: () => void
  const stopInvalidation = vi.fn()
  const refresh = vi.fn(async () => {})
  vi.stubGlobal('defineNuxtPlugin', (plugin: unknown) => plugin)
  vi.stubGlobal('useRouter', () => router)
  const { default: plugin } = await import('../app/plugins/tab-counter.client')
  plugin.setup({
    $store: store,
    $session: {
      refresh,
      onInvalidated: (listener: () => void) => {
        invalidated = listener
        return stopInvalidation
      },
    },
    isHydrating: hydrating,
    hook: (name: string, callback: () => void) => hooks.set(name, callback),
    hooks: {
      hookOnce: (name: string, callback: () => void) =>
        hooks.set(name, callback),
    },
    vueApp: {
      onUnmount: (callback: () => void) => {
        unmount = callback
      },
    },
  } as never)
  const auth = () =>
    store.commit('patchSession', {
      status: 'authenticated',
      expiresAt: '2030-01-01T00:00:00.000Z',
    })
  return {
    store,
    sockets,
    router,
    hooks,
    auth,
    stopInvalidation,
    refresh,
    invalidated: () => invalidated(),
    unmount: () => unmount(),
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('client-only counter plugin integration', () => {
  it('waits for mount and suspended-route hydration, then retains one socket on protected navigation', async () => {
    const h = await harness(true)
    h.auth()
    expect(transport.io).not.toHaveBeenCalled()
    h.hooks.get('app:mounted')!()
    expect(transport.io).not.toHaveBeenCalled()
    h.hooks.get('app:suspense:resolve')!()
    expect(transport.io).toHaveBeenCalledTimes(1)
    expect(transport.io).toHaveBeenCalledWith({
      autoConnect: false,
      forceNew: true,
      transports: ['websocket'],
    })
    for (const path of ['/products', '/overview', '/orders'])
      h.router.currentRoute.value = { path, meta: { requiresAuth: true } }
    // Revalidation/temporary service errors are not logout or a second socket.
    h.store.commit('patchSession', { errorCode: 'SERVICE_UNAVAILABLE' })
    h.auth()
    expect(transport.io).toHaveBeenCalledTimes(1)
    expect(h.sockets[0]!.connect).toHaveBeenCalledTimes(1)
    h.unmount()
    expect(h.sockets[0]!.disconnect).toHaveBeenCalledTimes(1)
    expect(h.stopInvalidation).toHaveBeenCalledTimes(1)
  })

  it('does not connect anonymous/unknown or login pages, and clears immediately on invalidation', async () => {
    const h = await harness()
    h.hooks.get('app:mounted')!()
    expect(transport.io).not.toHaveBeenCalled()
    h.router.currentRoute.value = {
      path: '/login',
      meta: { requiresAuth: false },
    }
    h.auth()
    expect(transport.io).not.toHaveBeenCalled()
    h.router.currentRoute.value = {
      path: '/orders',
      meta: { requiresAuth: true },
    }
    expect(transport.io).toHaveBeenCalledTimes(1)
    h.store.commit('replaceTabCounter', { status: 'live', count: 3 })
    h.store.commit('clearProtectedState', 'SIGNED_OUT')
    h.invalidated()
    expect(h.store.state.tabCounter).toEqual({ status: 'idle', count: null })
    expect(h.sockets[0]!.disconnect).toHaveBeenCalledTimes(1)
    h.auth()
    expect(transport.io).toHaveBeenCalledTimes(2)
    h.router.currentRoute.value = {
      path: '/login',
      meta: { requiresAuth: false },
    }
    expect(h.sockets[1]!.disconnect).toHaveBeenCalledTimes(1)
    h.unmount()
  })

  it('replaces a changed session and cannot start from a late hydration hook after disposal', async () => {
    const h = await harness()
    h.auth()
    h.hooks.get('app:mounted')!()
    h.store.commit('patchSession', { expiresAt: '2030-01-01T01:00:00.000Z' })
    expect(transport.io).toHaveBeenCalledTimes(2)
    expect(h.sockets[0]!.disconnect).toHaveBeenCalledTimes(1)
    h.unmount()
    h.unmount()
    h.store.commit('patchSession', { expiresAt: '2030-01-01T02:00:00.000Z' })
    expect(transport.io).toHaveBeenCalledTimes(2)
    const late = await harness(true)
    late.auth()
    late.hooks.get('app:mounted')!()
    late.unmount()
    late.hooks.get('app:suspense:resolve')!()
    expect(transport.io).not.toHaveBeenCalled()
  })
})
