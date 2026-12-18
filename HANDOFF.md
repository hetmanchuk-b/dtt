# Development handoff

## Current state

**Stages 1–6 are complete locally. Task 6.3 and the Stage 6 gate passed locally,
not yet merged.** Tasks 6.1–6.2 are merged as `d283dd4` (PR #6) and `b0cf6b6`
(PR #7). Stage 7 and public deployment have not started. Communicate in Russian;
documentation is English.

Current branch: `codex/test-active-tab-counter-gate`, based on updated main
`b0cf6b6`. Publication/merge of Task 6.3 has not been requested. Inspect
`git status --short` and preserve existing work before editing.
Scope/status: `docs/implementation-plan/index.md` and the relevant per-stage file.
Current evidence: `docs/acceptance.md#task-63-and-stage-6-gate`; server/client
implementation evidence remains in `#task-61` / `#task-62`.

## Task 6.3 implementation and verification

- Added `pnpm test:realtime` / `scripts/check-realtime.mjs`. It creates only its
  own random realtime_ schema, asserts search_path before migration/seed, runs
  the production entry point on an ephemeral loopback port and opens isolated
  Chromium browser contexts. No production application/auth/inventory changes,
  dependency upgrades, lockfile/workspace/Vuex patch changes or paid services.
- Genuine direct browser sockets receive HTTP101 and public count events. Two
  tabs sharing a cookie plus another browser count three. Anonymous login/health
  monitoring do not count; tab close removes one and a replacement contributes once.
- Loss relay forwards actual server Engine.IO/Socket.io frames, never mocked
  counts. It drops both directions and withholds browser-close propagation so
  server heartbeat must detect the half-open original socket. Production defaults
  remain 25s ping / 20s timeout; final removal observed after 44,979ms. The lost tab
  shows unavailable/no numeric count while its protected session stays valid.
  Restoration converges to one admitted socket per tab and authoritative total.
- Two production restarts recover the same browser sessions/cookie without reload,
  login or duplicate connections. During downtime counters are unavailable, not
  zero/stale totals. Shared-browser logout removes both A tabs while B stays at one;
  revoked-cookie WebSocket replay is rejected.
- Established expiry: two tabs use an already-issued eight-hour JWT near expiry.
  Only their client Date.now lags sixty seconds, so local expiry cannot prove the
  server guarantee. Both receive server disconnect frames, lose protected UI and
  expired-cookie replay/HTTP lookup is rejected; independent B stays authenticated.
- Independent review found a P2 test cleanup hang after an already-emitted signal
  exit. Fixed by `scripts/stop-process.mjs` checking exitCode AND signalCode.
  Three real-child tests cover SIGKILL, natural exit, running stop/deadline cleanup
  and idempotence. Cleanup attempts all resources with safe diagnostics. Read-only
  follow-up closed the finding; reviewers did not run tests themselves.

## Checks actually run (2026-12-19)

- Frozen install, lint, format:check, typecheck, **143 tests / 26 files** and
  production build passed. Focused cleanup file: three tests passed. Node 26.15.0 /
  pnpm 12.29.0. Existing css.devSourcemap build deprecation remains.
- New realtime browser gate passed repeatedly, including after the cleanup fix.
  Full existing isolated session/SSR/inventory/preferences/deletion Chromium suite
  and production API suite passed. No browser runtime/hydration errors. Wrappers
  load ignored `.env`, pass local DATABASE_URL as TEST_DATABASE_URL only in the
  child environment, and never print credentials. Normal/public data not reset.
  Final metadata check: zero remaining realtime/session/stage3 test schemas.
- Compose rebuilt/restarted with frozen installs and existing volume preserved.
  Production `test:ssr` (30 mixed locale/auth/anonymous requests), `test:socket`
  and `test:secrets` passed. Formatting/diff and local documentation links passed.
- Plan, README/API contract and acceptance now record Stage 6 complete locally,
  separately from merge/deployment. No Stage 7 implementation was started.

## Contracts to preserve

- One process/HTTP server owns Nitro and Socket.io. Server-authoritative
  `tabs:count` contains only `{ count: number }`; one client connection per
  authenticated protected-route tab after hydration. Login/SSR/health never open
  sockets. Protected navigation/background visibility retain connections. Unknown
  count is not zero; vanished connections can remain until heartbeat detection.
- JWT remains HttpOnly, server-validated, eight hours/no renewal. PostgreSQL family
  revocation is authoritative. Existing client Broadcast/storage/poll/wake and
  Web Locks coordination must be reused, not duplicated. Client sockets use implicit
  same-origin cookies/Origin and WebSocket only. No credentials in Vuex/SSR/storage.
  Auth/locale decisions: ADRs 0004–0006; client contract: `docs/api.md`.
- Vuex is per SSR request and explicitly hydrated; counter snapshot always idle/null.
  Root mount AND initial suspended-route hydration precede preference/counter
  startup. No filter cookie/live preference sync; logout preserves preferences.
- One inventory list resource at a time; details/confirmation local. Existing
  route/wake refresh, stale-response guards and visibility generations unchanged.
  Confirmed deletion survives failed reconciliation; abort is not rollback.
  Exact independent USD/UAH strings, UTC creation dates, calendar warranties and
  transactional PostgreSQL FK cascade/reset remain authoritative. ADR 0007.
- Future chart derives from refreshed products, not the tab counter/cache. No
  domain socket broadcasts, excluded controls, paid hosting or unrelated upgrades.
  Destructive checks only against isolated data, never the public demo.

## Local setup, limitations and next action

Compose runs at http://localhost:3000/login; PostgreSQL host localhost:5433,
internal db:5432. Existing volume preserved. Startup never migrates/seeds/rewrites
inventory. Ordinary shutdown: `docker compose down`, never `-v`.
Secrets stay only in ignored `.env`; never print/commit them.

Next: review/publish Task 6.3 when authorized. After confirmed merge, Stage 7
(Overview chart/map/reset) needs a new implementation request and a fresh task
branch from updated main. Read only its plan/context then; do not start it now.

Failure injection is real WebSocket application-frame loss, not packet-level
network equipment verification. Background visibility coverage is explicitly
synthetic hidden/visible lifecycle; native Windows Playwright visibility probes
stayed visible, so no actual OS-hidden/suspended-tab proof is claimed. No
Firefox/WebKit, assistive-technology, public HTTPS/proxy/free-hosting checks.
Deployment checks remain Stage 9. Secret scan checks exact configured values only.
Submission also needs a short deployed-app demonstration video (original
assignment page 3).
