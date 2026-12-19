// Shared by the existing focused Chromium harnesses, not application code.
// Never retain console arguments/text in reports: they may contain credentials.
const observers = new WeakMap()
const scenarioResources = []
const contexts = new WeakSet()
const httpErrorText = (status) =>
  new RegExp(
    `^Failed to load resource: the server responded with a status of ${status} \\(.*\\)$`,
  )

// Explicitly selected login/logout/expiry scenarios expect this protocol outcome.
// This is not a blanket exemption for 401s or for application console errors.
export async function withSignedOutSessionDiagnostics(name, origin, operation) {
  const rule = {
    phase: name,
    source: `${origin}/api/auth/session`,
    text: httpErrorText(401),
  }
  scenarioResources.push(rule)
  try {
    return await operation()
  } finally {
    scenarioResources.splice(scenarioResources.indexOf(rule), 1)
  }
}

export async function withServerOfflineDiagnostics(name, origin, operation) {
  const rule = {
    phase: name,
    source: `${origin}/api/auth/session`,
    text: /^Failed to load resource: net::ERR_CONNECTION_REFUSED$/,
  }
  scenarioResources.push(rule)
  try {
    return await operation()
  } finally {
    scenarioResources.splice(scenarioResources.indexOf(rule), 1)
  }
}

const routed = new WeakSet()
function observeFaultRoutes(target) {
  if (routed.has(target)) return
  routed.add(target)
  const register = target.route.bind(target)
  const unregister = target.unroute.bind(target)
  const handlers = new WeakMap()
  target.route = (pattern, handler, options) => {
    let wrapped = handlers.get(handler)
    if (!wrapped) {
      wrapped = (route, request) => {
        const scenario = observers.get(route.request().frame().page())?.phase()
        return handler(
          new Proxy(route, {
            get(object, key) {
              if (key === 'fulfill')
                return (response) =>
                  fulfillTestResponse(object, response, scenario)
              if (key === 'abort')
                return (code) => abortTestRequest(object, code, scenario)
              const value = Reflect.get(object, key)
              return typeof value === 'function' ? value.bind(object) : value
            },
          }),
          request,
        )
      }
      handlers.set(handler, wrapped)
    }
    return register(pattern, wrapped, options)
  }
  target.unroute = (pattern, handler) =>
    unregister(
      pattern,
      handler ? (handlers.get(handler) ?? handler) : undefined,
    )
}

export function observeBrowserContext(context, { errors, phase }) {
  if (contexts.has(context)) return
  contexts.add(context)
  observeFaultRoutes(context)
  function observe(page) {
    if (observers.has(page)) return
    const state = { errors, phase, expected: [] }
    observers.set(page, state)
    observeFaultRoutes(page)
    page.on('pageerror', (error) => {
      const detail = /localStorage/.test(error.message)
        ? 'localStorage'
        : /cookie/.test(error.message)
          ? 'cookie'
          : 'details suppressed'
      errors.push(`${phase()}: pageerror ${error.name} (${detail})`)
    })
    page.on('console', (message) => {
      const type = message.type()
      const text = message.text()
      const hydration = /hydration/i.test(text)
      if (!hydration && type !== 'warning' && type !== 'error') return
      const source = message.location().url
      state.expected = state.expected.filter((rule) => rule.phase === phase())
      const index = state.expected.findIndex(
        (rule) =>
          rule.phase === phase() &&
          rule.type === type &&
          rule.source === source &&
          rule.text.test(text),
      )
      // Hydration/runtime defects are never expected fault diagnostics.
      if (
        !hydration &&
        type === 'error' &&
        scenarioResources.some(
          (rule) =>
            rule.phase === phase() &&
            rule.source === source &&
            rule.text.test(text),
        )
      )
        return
      if (!hydration && index >= 0) {
        state.expected.splice(index, 1)
        return
      }
      let path = 'inline'
      try {
        path = new URL(source).pathname
      } catch {
        /* No source URL. */
      }
      const detail =
        text.match(
          /^Failed to load resource: (?:the server responded with a status of \d{3}|net::ERR_[A-Z_]+)/,
        )?.[0] ??
        (text.includes('willReadFrequently')
          ? 'canvas readback performance hint'
          : 'console diagnostic (text suppressed)')
      errors.push(
        `${phase()}: ${hydration ? 'hydration' : type} ${path}: ${detail}`,
      )
    })
  }
  context.on('page', observe)
  for (const page of context.pages()) observe(page)
}

function expectDiagnostic(page, rule) {
  const state = observers.get(page)
  if (!state) throw new Error('Observe the page before registering diagnostics')
  const expectation = { ...rule, phase: rule.phase ?? state.phase() }
  state.expected.push(expectation)
  return () => {
    const index = state.expected.indexOf(expectation)
    if (index >= 0) state.expected.splice(index, 1)
  }
}

export function expectResourceError(page, url, status, phase) {
  if (!Number.isInteger(status) || status < 400 || status > 599)
    throw new Error('Expected a specific failed HTTP status')
  return expectDiagnostic(page, {
    type: 'error',
    source: url,
    phase,
    text: new RegExp(
      `^Failed to load resource: the server responded with a status of ${status} \\(.*\\)$`,
    ),
  })
}

// Explicit fault-injection helpers identify the exact request, status/error and
// current scenario. Each allowance is single-use and cannot match warnings,
// script exceptions, hydration diagnostics or a later scenario.
export async function fulfillTestResponse(route, options, phase) {
  const status = options.status ?? options.response?.status()
  const revoke =
    status >= 400
      ? expectResourceError(
          route.request().frame().page(),
          route.request().url(),
          status,
          phase,
        )
      : () => {}
  try {
    await route.fulfill(options)
  } catch (error) {
    revoke()
    throw error
  }
}

export async function abortTestRequest(route, code = 'failed', phase) {
  const codes = {
    failed: 'ERR_FAILED',
    blockedbyclient: 'ERR_BLOCKED_BY_CLIENT',
    aborted: 'ERR_ABORTED',
  }
  if (!codes[code])
    throw new Error('Specify the injected network failure diagnostic')
  const revoke = expectDiagnostic(route.request().frame().page(), {
    type: 'error',
    source: route.request().url(),
    phase,
    text: new RegExp(
      `^Failed to load resource: net::${codes[code]}${code === 'blockedbyclient' ? '(?:\\.Inspector)?' : ''}$`,
    ),
  })
  try {
    await route.abort(code)
  } catch (error) {
    revoke()
    throw error
  }
}

export async function withExpectedDiagnostic(page, rule, operation) {
  const revoke = expectDiagnostic(page, rule)
  try {
    return await operation()
  } finally {
    revoke()
  }
}
