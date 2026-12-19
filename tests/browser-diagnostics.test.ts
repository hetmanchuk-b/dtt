import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import {
  observeBrowserContext,
  expectResourceError,
  withExpectedDiagnostic,
  withSignedOutSessionDiagnostics,
  withServerOfflineDiagnostics,
} from '../scripts/browser-diagnostics.mjs'

const origin = 'http://127.0.0.1:3000'
function target() {
  return Object.assign(new EventEmitter(), {
    route: vi.fn(
      async (
        _pattern: string,
        _handler: (...args: unknown[]) => unknown,
        _options?: unknown,
      ) => {},
    ),
    unroute: vi.fn(async (_pattern: string, _handler?: unknown) => {}),
  })
}
function fixture() {
  const page = target()
  const context = Object.assign(target(), { pages: () => [page] })
  const errors: string[] = []
  let phase = 'fault scenario'
  observeBrowserContext(context, { errors, phase: () => phase })
  const emit = (
    text: string,
    type = 'error',
    source = `${origin}/api/products`,
  ) =>
    page.emit('console', {
      text: () => text,
      type: () => type,
      location: () => ({ url: source }),
    })
  return {
    page,
    context,
    errors,
    emit,
    phase: (name: string) => {
      phase = name
    },
  }
}
const failedHttp = (status: number) =>
  `Failed to load resource: the server responded with a status of ${status} (Service Unavailable)`

describe('strict focused-browser diagnostics', () => {
  it('observes existing and newly created pages before fixture scripts execute', () => {
    const f = fixture()
    observeBrowserContext(f.context, {
      errors: f.errors,
      phase: () => 'fault scenario',
    })
    expect(f.context.listenerCount('page')).toBe(1)
    f.emit('unexpected warning', 'warning')
    f.emit('unexpected error')
    f.emit('ordinary log', 'log')
    const early = target()
    f.context.emit('page', early)
    early.emit('pageerror', new Error('secret value'))
    expect(f.errors).toHaveLength(3)
    expect(f.errors[0]).toContain('warning')
    expect(f.errors[1]).toContain('error')
    expect(f.errors[2]).toContain('pageerror')
    expect(JSON.stringify(f.errors)).not.toContain('secret value')
  })

  it('allows only one exact resource diagnostic on its page and in its scenario', () => {
    const f = fixture()
    expectResourceError(f.page, `${origin}/api/products`, 503)
    const other = target()
    f.context.emit('page', other)
    other.emit('console', {
      type: () => 'error',
      text: () => failedHttp(503),
      location: () => ({ url: `${origin}/api/products` }),
    })
    f.emit(failedHttp(503), 'warning')
    f.emit(failedHttp(401))
    f.emit(failedHttp(503), 'error', `${origin}/api/orders`)
    expect(f.errors).toHaveLength(4)
    f.emit(failedHttp(503))
    expect(f.errors).toHaveLength(4)
    f.emit(failedHttp(503))
    expect(f.errors).toHaveLength(5)
    expectResourceError(f.page, `${origin}/api/products`, 503)
    f.phase('next scenario')
    f.emit(failedHttp(503))
    expect(f.errors).toHaveLength(6)
  })

  it('does not allow hydration or page errors even during an expected console failure', async () => {
    const f = fixture()
    await withExpectedDiagnostic(
      f.page,
      {
        type: 'error',
        source: `${origin}/api/products`,
        text: /^Hydration mismatch$/,
      },
      async () => {
        f.emit('Hydration mismatch')
        f.page.emit('pageerror', new Error('injected'))
      },
    )
    expect(f.errors).toHaveLength(2)
  })

  it('scopes the explicit anonymous session protocol outcome without suppressing other errors', async () => {
    const f = fixture()
    await withSignedOutSessionDiagnostics(
      'fault scenario',
      origin,
      async () => {
        f.emit(failedHttp(401), 'error', `${origin}/api/auth/session`)
        f.emit(failedHttp(503), 'error', `${origin}/api/auth/session`)
        f.emit(failedHttp(401))
        f.emit('application error', 'error', `${origin}/api/auth/session`)
        f.emit(failedHttp(401), 'warning', `${origin}/api/auth/session`)
        f.phase('another scenario')
        f.emit(failedHttp(401), 'error', `${origin}/api/auth/session`)
        f.phase('fault scenario')
      },
    )
    expect(f.errors).toHaveLength(5)
    f.emit(failedHttp(401), 'error', `${origin}/api/auth/session`)
    expect(f.errors).toHaveLength(6)
  })

  it('allows server-offline diagnostics only inside the deliberate restart and not unrelated network changes', async () => {
    const f = fixture()
    const text = 'Failed to load resource: net::ERR_CONNECTION_REFUSED'
    const url = `${origin}/api/auth/session`
    await withServerOfflineDiagnostics('fault scenario', origin, async () => {
      f.emit(text, 'error', url)
      f.emit(text, 'warning', url)
      f.emit(text, 'error', `${origin}/api/products`)
      f.emit('Failed to load resource: net::ERR_NETWORK_CHANGED', 'error', url)
      f.phase('different scenario')
      f.emit(text, 'error', url)
      f.phase('fault scenario')
    })
    expect(f.errors).toHaveLength(4)
    f.emit(text, 'error', url)
    expect(f.errors).toHaveLength(5)
  })

  it('revokes unused allowances after success or rejection and never prints raw text/query credentials', async () => {
    const f = fixture()
    const rule = {
      type: 'error',
      source: `${origin}/api/products`,
      text: /^expected chart failure$/,
    }
    await withExpectedDiagnostic(f.page, rule, async () => {})
    f.emit('expected chart failure')
    await expect(
      withExpectedDiagnostic(f.page, rule, async () => {
        throw new Error('operation failed')
      }),
    ).rejects.toThrow('operation failed')
    f.emit('expected chart failure')
    f.emit(
      'private token or database URL',
      'warning',
      `${origin}/api/products?token=secret`,
    )
    expect(f.errors).toHaveLength(3)
    expect(JSON.stringify(f.errors)).not.toMatch(
      /private token|secret|database URL/,
    )
  })

  it('instruments explicit route injections and preserves original handler-based unroute', async () => {
    const f = fixture()
    const rawContext = target()
    const rawRoute = rawContext.route
    const rawUnroute = rawContext.unroute
    const context = Object.assign(rawContext, { pages: () => [] })
    observeBrowserContext(context, {
      errors: f.errors,
      phase: () => 'fault scenario',
    })
    const handler = vi.fn(async (route) => {
      await route.fulfill({ status: 503, body: '{}' })
    })
    await context.route('**/api/products', handler)
    const wrapped = rawRoute.mock.calls[0]![1]
    const route = {
      request: () => ({
        url: () => `${origin}/api/products`,
        frame: () => ({ page: () => f.page }),
      }),
      fulfill: vi.fn(async () => {}),
    }
    await wrapped(route, {})
    f.emit(failedHttp(503))
    expect(f.errors).toEqual([])
    expect(route.fulfill).toHaveBeenCalledWith({ status: 503, body: '{}' })
    await context.unroute('**/api/products', handler)
    expect(rawUnroute).toHaveBeenCalledWith('**/api/products', wrapped)
    expect(rawUnroute).not.toHaveBeenCalledWith('**/api/products', handler)
  })

  it('keeps a delayed injected response bound to its originating scenario', async () => {
    const f = fixture()
    const raw = target()
    const register = raw.route
    const context = Object.assign(raw, { pages: () => [] })
    observeBrowserContext(context, {
      errors: f.errors,
      phase: () => 'fault scenario',
    })
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    await context.route('**/api/products', async (route) => {
      await held
      await (route as { fulfill: (options: unknown) => Promise<void> }).fulfill(
        { status: 503, body: '{}' },
      )
    })
    const route = {
      request: () => ({
        url: () => `${origin}/api/products`,
        frame: () => ({ page: () => f.page }),
      }),
      fulfill: vi.fn(async () => {}),
    }
    const handling = register.mock.calls[0]![1](route, {})
    f.phase('next scenario')
    release()
    await handling
    f.emit(failedHttp(503))
    expect(f.errors).toHaveLength(1)
  })

  it('revokes an injected response allowance if fulfillment itself fails', async () => {
    const f = fixture()
    const raw = target()
    const register = raw.route
    const context = Object.assign(raw, { pages: () => [] })
    observeBrowserContext(context, {
      errors: f.errors,
      phase: () => 'fault scenario',
    })
    await context.route('**/api/products', async (route) => {
      await (route as { fulfill: (options: unknown) => Promise<void> }).fulfill(
        { status: 503, body: '{}' },
      )
    })
    const route = {
      request: () => ({
        url: () => `${origin}/api/products`,
        frame: () => ({ page: () => f.page }),
      }),
      fulfill: vi.fn(async () => {
        throw new Error('disposed route')
      }),
    }
    await expect(register.mock.calls[0]![1](route, {})).rejects.toThrow(
      'disposed route',
    )
    f.emit(failedHttp(503))
    expect(f.errors).toHaveLength(1)
  })

  it('recognizes only the specifically injected browser network failure', async () => {
    const f = fixture()
    const raw = target()
    const register = raw.route
    const context = Object.assign(raw, { pages: () => [] })
    observeBrowserContext(context, {
      errors: f.errors,
      phase: () => 'fault scenario',
    })
    await context.route('**/tile.png', async (route) => {
      await (route as { abort: (code: string) => Promise<void> }).abort(
        'blockedbyclient',
      )
    })
    const route = {
      request: () => ({
        url: () => `${origin}/tile.png`,
        frame: () => ({ page: () => f.page }),
      }),
      abort: vi.fn(async () => {}),
    }
    await register.mock.calls[0]![1](route, {})
    f.emit(
      'Failed to load resource: net::ERR_FAILED',
      'error',
      `${origin}/tile.png`,
    )
    f.emit(
      'Failed to load resource: net::ERR_BLOCKED_BY_CLIENT.Inspector',
      'error',
      `${origin}/tile.png`,
    )
    expect(f.errors).toHaveLength(1)
    f.emit(
      'Failed to load resource: net::ERR_BLOCKED_BY_CLIENT.Inspector',
      'error',
      `${origin}/tile.png`,
    )
    expect(f.errors).toHaveLength(2)
  })
})
