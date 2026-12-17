# ADR 0005: Request-isolated client session lifecycle and tab coordination

Status: Accepted

## Context

Task 4.1 connects the Stage 3 cookie API to a minimal login/orders interface.
The server cannot associate simultaneous first logins with one browser before
cookies exist. UI state must also react to logout/expiry in another tab without
exposing JWTs or mistaking an outage for logout. Full layout, inventory SSR and
localization remain Tasks 4.2–4.3.

## Decision

- Keep only public user metadata, expiry, pending state and safe message keys in
  the per-request Vuex store. Pick explicit response fields; never serialize raw
  API objects, JWTs, cookies or credentials. Hydrate this state explicitly through
  the existing Vuex plugin. Passwords remain transient component/request inputs
  and are cleared when a submission completes or the form unmounts.
- A universal session controller receives injected transport/state operations.
  Server route middleware requests `/api/auth/session` with Nuxt's request-aware
  fetch; this reuses the server JWT/revocation validator. Only the protected
  `/orders` seam and `/login` use this middleware for now. Redirect confirmed
  anonymous access to login, and authenticated login visits to Orders. Mark
  session-dependent SSR responses private/no-store and vary by Cookie.
- Reuse hydrated server validation for initial hydration; revalidate on subsequent
  navigation, mount, focus, visibility return and bfcache restoration. A 401 clears
  protected state. A service/network failure retains previously validated metadata
  with a retryable error; initial unknown state renders no protected content and
  returns HTTP 503 during SSR instead of a false login redirect.
- Use one origin-scoped **Web Lock** for login/logout mutation sequences. After
  acquiring it, login first checks current session: if a preceding tab established
  a cookie, adopt that session rather than issuing another cookieless login.
  Deduplicate submissions within a tab, bound lock waiting to ten seconds and
  requests to eight seconds, and disable automatic fetch retries. An explicit
  abort/deadline race combines lifetime cancellation with a real request bound:
  ofetch 1.5.1 ignores its timeout option when supplied an external signal. Recovery from LOGIN_SESSION_CHANGED rechecks
  current session; if none exists, clear stale context through logout and require
  an explicit user retry. Never loop parallel logins or renew JWT automatically.
- Web Locks require a supported browser in a secure context (HTTPS or trustworthy
  localhost). If unavailable/denied, **fail closed for new login** with an actionable
  message. Do not pretend a localStorage lease is a safe cross-tab mutex. Existing
  sessions can still be validated and logged out without Web Locks. Explicit API
  denial (SecurityError/NotAllowedError/NotSupportedError) permits logout without
  locking, but a queued-lock timeout/abort never bypasses another holder. No paid service
  or extra authentication backend is introduced for legacy environments.
- Send only `{ kind, nonce }` notices through BroadcastChannel and a transient
  storage-event key. Storage is a signaling fallback, never an authentication
  store; the key is removed immediately and contains no session/user identifiers,
  tokens or passwords. Listen on both transports for fallback-only peers and
  deduplicate notices. Always revalidate server state after a notice rather than
  trusting a channel to grant access. Confirmed logout clears protected state
  immediately; a delayed notice cannot revoke a newer server session.
- Revalidate periodically to repair lost notices: five seconds when both channels
  are unavailable, otherwise sixty seconds. Background throttling can delay this;
  server-side revocation/socket disconnection is already immediate, and returning
  tabs recheck on focus/visibility/pageshow. Cookie-less anonymous checks do not
  query PostgreSQL. These are app-tab checks, never health-monitor behavior.
- Schedule local expiry from server-provided metadata and clear it on replacement.
  An old timer must not POST logout against a newer shared cookie. Clear local
  state and revalidate instead. Async revisions discard stale responses that
  would otherwise resurrect a logged-out session. Service errors do not extend
  the known expiry.
- Expose an invalidation subscription for future inventory/socket cleanup; do not
  create socket clients or counter state in Task 4.1. Central protected-state
  clearing will include inventory when Task 4.2 introduces it. On unmount/HMR,
  cancel pending transport/lock waits and remove timers, channels and listeners.
- Keep keyed Russian interface messages for now. Task 4.3 will add RU/EN/UK and
  locale persistence. Native labelled form controls, password autocomplete,
  validation after interaction, accessible errors and pending states are used.
  JavaScript is required for the JSON/custom-header login protocol; native POST
  fallback never sends credentials through a GET URL.

## Verification and consequences

Unit/component checks cover state isolation, field sanitization, stale responses,
401 versus 503, deduplication, conflict recovery, expiry, form semantics and cleanup.
The new `pnpm test:session` requires Playwright Chromium and an explicitly local
TEST_DATABASE_URL. It launches its own production server and random PostgreSQL
schema, tests real multi-tab/browser flows and fallbacks, and cleans up only its
own data/process. Existing API/domain checks remain unchanged in purpose.

The temporary public locale proof moved to `app/pages/index.vue` so the Nuxt page
outlet can serve login/orders now. Its removal and replacement SSR isolation proof
remain Task 4.2. No inventory tables, navigation shell, chart/map/reset controls,
i18n persistence or active-tab counter are claimed here.

## References

- https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API
- https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API
- Modern Web Guidance: sign-in form semantics, autofill and interaction-time validation.
