# Development handoff

## Current state

**Stages 1–6 are complete locally and merged. Stage 7 is in progress: Tasks
7.1–7.3 are implemented and verified locally; Task 7.4 is not started.**
Tasks 7.1–7.2 are confirmed merged as `5f581f0` (PR #10) and `50d4a7d` (PR #11).
Stage 6 gate: `7ce947c` (PR #8); Stage 7 plan: `75b4187` (PR #9).
Task 7.3 publication/squash merge is user-authorized; [PR #12](https://github.com/hetmanchuk-b/dtt/pull/12)
is the source of truth for merge status. Public deployment has not started.
Communicate in Russian; documentation is English.

Implementation branch: `codex/overview-demo-reset`, based on updated main
`50d4a7d`. Initial worktree was clean. Inspect git status before editing; preserve
subsequent work. Publish/merge through PR #12, not a direct task push to main.
After confirmed merge, update main and remove the branch.
Scope/status: `docs/implementation-plan/index.md` and
`docs/implementation-plan/stage-07-overview.md`.
Current evidence: `docs/acceptance.md#task-73-confirmed-shared-demo-reset-and-reconciliation`.

## Task 7.3 implementation

- Overview's inventory-independent Restore demo data action has a native translated
  dialog warning that shared inventory will be replaced for **every tab and user**;
  sessions/preferences survive. Safe Cancel autofocus, pending dismissal/duplicate
  block, stable status/Retry focus and narrow viewport/overscroll styling follow
  existing deletion and Modern Web Guidance patterns.
- New local `demo-reset` controller reuses POST `/api/demo/reset`, exactly
  `{ confirm: true }`, same-origin HttpOnly cookie/custom header, eight-second
  deadline, no automatic retry and session epoch guards. Abort is not rollback.
  Auth invalidation/changed expiry/navigation/disposal clear protected local state.
- Confirmed `{ restored: true }` calls inventory.clear() before loading full products:
  cancel pre-reset GETs **and discard lastReady**, no preserve/synthetic baseline.
  Read failure keeps a known reset-success notice and GET-only Retry, not an old
  chart labelled current. No new endpoint, baseline, cache, dependency or tombstone.
- Timeout/lost/malformed/unexpected/5xx responses are **unknown**, including 503:
  a lost COMMIT acknowledgement can become a server error. Unknown outcome warns
  retained data may be stale. Explicit current-data read clears earlier snapshots;
  successful reading never proves the old POST finished or cannot finish later.
  A new reset requires successful reading plus a separate new confirmation; unknown
  warning remains. Ordinary validation/origin/rate rejection does not replace data;
  401 invalidates auth. No operation tracking, auto POST retry or domain broadcast.
- Route-leave guard clears mutation intent before destination middleware waits.
  New open/submit/read are blocked for the entire departure, not just the old POST.
  Matching latest navigation failure unlocks action and restores Overview products;
  older cancelled navigation cannot unlock newer departure. Router hook removed on
  unmount. Independent review findings on those races, 503 and warning wording
  are fixed; read-only follow-up found no remaining defects (no independent runs).
- Other tabs keep HTTP navigation/wake refresh. Tests prove surviving detail/
  confirmation revalidation, successful-only vanished-filter repair, valid filter
  preservation and no reopening an already cleared ID when reset restores it.
  Sessions/tab count unchanged; reset/delete ordering remains server owned.
- Updated ADR 0007, API guide and README (which still said map/reset were pending),
  stage/index and acceptance. No Task 7.4 implementation or stage completion claim.

## Checks actually run — Task 7.3

- Frozen install, lint, format:check, typecheck, **186 tests / 32 files**, build and
  diff checks passed. Node 26.15.0 / pnpm 12.29.0; existing css.devSourcemap warning.
- Full isolated production Chromium test:session passed, including all existing
  chart/map/inventory/deletion/preferences/session/tab-counter scenarios and new
  `scripts/check-demo-reset.mjs`. It refuses non-session schemas before mutations.
- Browser reset coverage: exact versioned baseline (6 orders/20 products/3 types,
  all fields/ownership/dates/exact independent prices/totals and empty order),
  RU/EN/UK warning/cancel/focus, narrow/reduced motion, pending duplicate/Escape,
  held pre-reset GET and read failure/Retry, malformed success with baseline GET
  still unknown, actual POST executing after timeout and an earlier GET, other-tab
  detail/confirmation/filter, cleared/restored IDs, late delete response/reset,
  400/503/401/logout, late POST during held Orders GET, blocked new action during
  that leave and cancellation recovery. No browser runtime/hydration errors.
  Inspected OS-temp `inventory-demo-reset-narrow.png`. All OSM tiles mocked.
- Isolated test:db and test:api passed: exact reset/seed, constraints/cascade,
  rollback, reset/delete concurrency, auth/CSRF/safe errors/expiry/restart/sockets.
  Wrapper reads ignored `.env` and supplies DATABASE_URL as TEST_DATABASE_URL only
  to child env; credentials never printed. Only random test schemas mutated/dropped,
  never normal local or public inventory. Existing DB volume preserved.
- Compose rebuilt/restarted with frozen installs; rebuilt localhost:3000 production
  passed test:ssr (30 requests), test:socket and test:secrets. Compose left running.
- Full test:realtime not rerun. No Firefox/WebKit, assistive technology, public HTTPS,
  proxy/free-hosting or deployment checks. Stage 7's full gate remains Task 7.4.

## Contracts and next action

- PostgreSQL is authoritative. Preserve one inventory resource, route/wake and
  stale-response guards, request-local Vuex/explicit hydration, exact independent
  USD/UAH strings, UTC/calendar dates and FK transactions. Socket.io is authenticated
  active-tab-only; no domain events. JWT remains HttpOnly/eight hours/server-validated.
- Chart/map remain browser-only lazy widgets; provider policy/privacy/config:
  ADR 0008 and `app/inventory/warehouse.ts`. OSM is free/best effort, no SLA;
  real-provider coverage from 7.2 was one bounded four-tile viewport, not repeated.
- Next: complete the authorized squash merge of PR #12, then update main and
  remove the task branch. Confirm PR status first if resuming. Begin 7.4 only
  with a new user request and fresh branch; do not start later tasks automatically.
- Local stack: http://localhost:3000/login; host PostgreSQL localhost:5433,
  Compose db:5432. Secrets remain in ignored `.env`. Ordinary shutdown is
  `docker compose down`, never `-v`. Submission needs a short deployed-app video.
