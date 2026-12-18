# Development handoff

## Current state

**Stages 1–5 and Task 6.1 are complete locally and merged. Task 6.2 is complete
locally, not merged. Stage 6 remains in progress; Task 6.3 has not started.**
Deployment has not started. Communicate in Russian; documentation is English.

Current branch: `codex/feat-active-tab-counter-client`, based on updated main
`d283dd4` (Task 6.1, PR #6). Earlier merges: `9604c45` (plan split, PR #5),
`6eb3b3e` (5.3, PR #4), `83eaf99` (5.2, PR #3), `c75b6ff` (5.1, PR #2).
Publication/merge of Task 6.2 has not been requested. Inspect `git status --short`
and preserve existing work before editing.

Scope/status: `docs/implementation-plan/index.md` and
`docs/implementation-plan/stage-06-active-tabs.md`. Current evidence:
`docs/acceptance.md#task-62`; server foundation: `docs/acceptance.md#task-61`.
Historical Stage 5 contracts/evidence remain in ADR 0007 and acceptance.

## Task 6.2 implementation

- `app/plugins/tab-counter.client.ts` creates one same-origin WebSocket-only
  Socket.io instance per eligible authenticated tab, never on login/unknown/SSR.
  Start is gated on root mount plus suspended-route hydration. Protected-route
  navigation and visibility changes retain the connection; no new wake listeners
  or cross-tab channels. Browser sends Origin and HttpOnly cookie implicitly;
  polling fallback is deliberately absent because same-origin GET may omit Origin.
- `app/tab-counter/controller.ts` owns socket handlers/cleanup and connection
  identity. It validates `tabs:count`, clears stale totals on disconnect/error,
  waits for fresh events after connect/reconnect and ignores old callbacks.
  Socket.io handles transport retry. Middleware denial/server-forced disconnect
  gets one cancellable retry using existing session.refresh, backing off one to
  thirty seconds; only a successful session check reconnects. Service errors
  retain existing auth policy. Late checks cannot resurrect disposed sockets.
- `app/tab-counter/state.ts`: public status/count only. Request-local Vuex owns
  it; explicit SSR hydration always serializes idle/null. Existing protected-state
  clearing and onInvalidated cleanup remove counts, handlers, retry timers and
  sockets. Public expiry metadata changes replace the socket; app/HMR disposal
  is idempotent. No tokens/session IDs are read/stored by the client.
- `TabCounter.vue` is rendered only in authenticated TopMenu with RU/EN/UK.
  Connecting/unavailable are text, not zero/stale counts. A validated live zero
  remains distinguishable. Passive information has no focus stop/live-region
  chatter (Modern Web Guidance); the header wraps on narrow viewports.
- Tests: new controller/plugin/component files and extended Vuex hydration
  coverage. `scripts/check-tabs.mjs` runs inside `check-session.mjs` to verify
  three live tabs, SSR/login exclusion, retained WebSocket across navigation and
  simulated visibility cycles, locales/narrow layout, shared-browser logout and
  re-login while another browser stays counted.
- Existing socket.io-client 4.8.4 moved from devDependencies to dependencies;
  lockfile importer entry moved only. No version upgrades/new packages or backend,
  auth API, session propagation, inventory or domain-socket changes.
- Client contract is documented in `docs/api.md#client-lifecycle-and-presentation`;
  README, plan/task status and acceptance are updated.

## Checks actually run for Task 6.2 (2026-12-19)

- Frozen install, lint, format:check, typecheck, **140 tests / 25 files** and
  production build passed. Focused counter/hydration: **17 tests / four files**.
  Actual Node 26.15.0 / pnpm 12.29.0. Existing css.devSourcemap warning remains.
- Initial format check detected Git checkout CRLF in ten Task 6.1 files; normalized
  to LF with Prettier, final check passes without unrelated content changes.
- Full isolated Chromium session/inventory/preferences/deletion suite with new
  tab-counter checks passed, with no browser runtime/hydration errors. Desktop/
  narrow visual artifacts reviewed; generated screenshots remain in OS temp.
- Full isolated production API suite also passed. Wrappers load ignored `.env`
  and supply local DATABASE_URL as TEST_DATABASE_URL only in the child environment.
  Random schemas/processes are cleaned up; normal/public inventory not reset.
- Compose rebuilt/restarted with frozen installs and existing volume preserved.
  Production `test:ssr` (30 mixed locale/auth/anonymous requests), `test:socket`
  and `test:secrets` passed. Formatting/diff and local documentation links passed.
- Independent read-only Sol review found no concrete defects; it did not run
  tests. Worker authored only the browser helper; parent reviewed/ran integration.

## Contracts to preserve

- One application process/HTTP server owns Nitro and Socket.io. Server-authoritative
  `tabs:count` contains only `{ count: number }`. Every authenticated connected tab
  counts separately, background included; login/SSR/health do not connect. Unknown
  count is not zero. Heartbeat can delay detection of vanished connections.
- JWT stays HttpOnly, server-validated, eight hours/no renewal. PostgreSQL family
  revocation remains authoritative; existing client Broadcast/storage/poll/wake
  coordination must be reused. Web Locks serialize cookieless login. No credentials
  in Vuex/SSR payloads/Web Storage. Auth/locale decisions: ADRs 0004–0006.
- Vuex remains per SSR request and explicitly hydrated. Restore preferences only
  after root mount AND initial route hydration (ADR 0006). No filter cookie/live
  preference synchronization; logout preserves preferences.
- One inventory list resource at a time; details/confirmation local. Route/wake
  refresh, stale-response guards and visibility generations remain unchanged.
  Confirmed deletion survives failed reconciliation; abort is not rollback.
  Money is exact/independent USD/UAH; creation dates UTC, warranties calendar-only.
  Deletion and uncertain-outcome contracts: ADR 0007.
- PostgreSQL is authoritative. FK cascade/reset/mutations remain atomic; isolated
  data only for destructive checks. Future chart derives from refreshed products,
  not counter state/cache. No domain broadcasts, excluded controls or paid hosting.

## Local setup, limits and next action

Compose runs at http://localhost:3000/login; PostgreSQL host localhost:5433,
internal db:5432. Existing volume preserved. Startup never migrates/seeds/rewrites
inventory. Ordinary shutdown: `docker compose down`, never `-v`.
Secrets stay only in ignored `.env`; never print/commit them.

Next: review/publish Task 6.2 when authorized. After confirmed merge, start
**Task 6.3 — multi-tab integration verification and stage gate** from updated main
with a new user request. Concentrate on sustained network loss/heartbeat timeout,
restoration/server restart and integrated expiry/count convergence; retain all
existing session/inventory regressions. Do not declare Stage 6 complete yet.

Headless background coverage here simulates hidden/visible lifecycle events;
no new sustained browser suspension/heartbeat-loss evidence is claimed. No public
HTTPS/proxy/free-hosting deployment, Firefox/WebKit or assistive-technology checks.
Public proxy/WebSocket verification remains Stage 9. Secret scan checks exact
configured values only. Submission also needs a short deployed-app demonstration
video (original assignment page 3).
