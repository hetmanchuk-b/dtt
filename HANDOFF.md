# Development handoff

## Current state

**Stages 1–5 are complete locally and merged. Task 6.1 is complete locally, not
merged. Stage 6 remains in progress; Tasks 6.2–6.3 have not started.** Deployment
has not started. Communicate in Russian; documentation is English.

Current branch: `codex/feat-authenticated-tab-counter-server`, based on updated
main (`9604c45`, plan split PR #5). Stage 5 merge commits: `c75b6ff` (5.1, PR #2),
`83eaf99` (5.2, PR #3), `6eb3b3e` (5.3, PR #4). Publication/merge of Task 6.1 has
not been requested. Inspect `git status --short` and preserve existing work.

Scope/status: `docs/implementation-plan/index.md` and
`docs/implementation-plan/stage-06-active-tabs.md`. Current verification evidence:
`docs/acceptance.md#task-61`. Historical Stage 5 details/checks remain in
`docs/acceptance.md#task-53-and-stage-5-gate`.

## Task 6.1 implementation

- `runtime/socket.mjs`: existing cookie JWT/PostgreSQL authentication and exact
  Origin policy retained. New admitted-connection set publishes server-authoritative
  `tabs:count` with only `{ count: number }` on join/leave/revocation/expiry.
  Pending/rejected handshakes and health requests do not count. Multiple sockets
  sharing a cookie count separately; no client totals or domain events accepted.
- Existing browser-family revocation, expiring connected JWTs and revocation
  tombstones close handshake races. Shutdown is now idempotent, suppresses count
  broadcasts and clears membership/tombstones/listeners/timers. Pending auth cannot
  be admitted after close. The old `foundation:ready` event is removed.
- `tests/socket.test.ts`: ten real HTTP/WebSocket/Socket.io/JWT tests, PostgreSQL
  boundary mocked. Includes joins/leaves/replacement, auth/origin/DB failures,
  browser-scoped invalidation, established expiry, two handshake revocation races,
  expiry timer cleanup and shutdown/pending-auth behavior.
- `scripts/check-api.mjs`: existing isolated production API suite adapted to the
  new event; verifies exact connection totals, reconnect, health independence,
  browser-family logout, established expiry and fresh counts after restart.
- `scripts/check-socket.mjs`: production-port smoke now creates/logs out its own
  demo session, checks real authenticated WebSocket count plus missing-auth
  rejection. No inventory writes; optional `TEST_APP_ORIGIN` matches SSR tooling.
- Contract in `docs/api.md#socketio-active-tab-contract`; README, stage/index and
  acceptance updated. No client application, authentication API, dependency or
  lockfile changes. No UI work from Task 6.2 was started.

## Checks actually run for Task 6.1 (2026-12-18)

- Frozen install, lint, format:check, typecheck, **124 tests / 22 files**, and
  production build passed. Focused socket file: **10 tests passed**.
  Actual Node 26.15.0 / pnpm 12.29.0. Existing css.devSourcemap deprecation remains.
- Full isolated production API smoke passed against its random schema and child
  process/ephemeral port. Wrapper loads ignored `.env` and supplies local
  DATABASE_URL as TEST_DATABASE_URL in memory, without printing secrets.
  Schemas/processes cleaned up; normal/public inventory not destructively tested.
- Compose rebuilt/restarted with frozen installs; existing volume preserved.
  Production `test:ssr` (30 mixed locale/auth/anonymous requests), `test:socket`
  and `test:secrets` passed. Formatting/diff checks passed.
- Independent read-only Sol review reported no concrete defects. Review did not
  rerun tests; the checks above were executed by the parent.

## Contracts to preserve

- One application process/HTTP server owns Nitro and Socket.io. Single-instance
  ephemeral connection count only; no domain broadcasts. Each authenticated tab
  will connect once in Task 6.2; login/SSR must not connect. A disconnected count
  is unknown, not zero. Background tabs count while connected. Lost connections
  can remain counted until heartbeat detection. Health never queries DB/connects.
- JWT is HttpOnly, server-validated, eight hours/no renewal. PostgreSQL family
  revocation remains authoritative; existing client Broadcast/storage/poll/wake
  coordination must be reused, not replaced. Web Locks serialize cookieless login.
  Secrets never enter Vuex, SSR payloads or Web Storage. ADRs 0004–0006.
- Vuex is request-local and explicitly hydrated. Restore validated preferences
  only after root mount AND initial route hydration (ADR 0006). No filter cookie
  or live preference synchronization. Logout preserves preferences.
- One inventory list resource at a time; details/confirmation stay local. Route
  and wake refresh data, with stale-response guards and visibility generations.
  Confirmed deletion survives failed reconciliation; abort is not rollback.
  Exact independent USD/UAH strings, UTC creation dates and calendar warranty
  semantics remain unchanged. Deletion/uncertain-outcome rules: ADR 0007.
- PostgreSQL is authoritative. FK cascade, reset and mutations remain atomic;
  isolated data only for destructive checks. Future chart derives from refreshed
  products, not a separate counter/cache. No excluded controls or paid hosting.

## Local setup, limits and next action

Compose is running at http://localhost:3000/login; host PostgreSQL localhost:5433,
internal db:5432. Existing volume is preserved. Startup never migrates/seeds or
rewrites inventory. Ordinary shutdown: `docker compose down`, never `-v`.
Secrets remain only in ignored `.env`; never print or commit them.

Next: review/publish Task 6.1 when authorized. After confirmed merge, start
**Task 6.2 — client lifecycle and counter presentation** from updated main with a
new user request. Task 6.3 owns the integrated browser stage gate. Later stages
own Overview chart/map/reset UI and free deployment; public proxy/HTTPS WebSocket
checks remain Stage 9.

No new browser multi-tab/background/heartbeat-loss evidence is claimed for 6.1;
server tests use separate Socket.io clients and isolated production sessions.
No public deployment, Firefox/WebKit or assistive-technology verification.
Secret scan checks exact configured values only. Submission also needs a short
deployed-app demonstration video (original assignment page 3).
