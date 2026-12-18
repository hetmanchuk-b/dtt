# Development handoff

## Current state

**Stages 1–6 are complete locally and merged. Stage 7 is in progress: Task 7.1
is implemented and verified locally; Tasks 7.2–7.4 are not started.**
Publication/squash merge is user-authorized; [PR #10](https://github.com/hetmanchuk-b/dtt/pull/10)
is the source of truth for merge status.
Stage 6 gate: `7ce947c` (PR #8); Stage 7 plan: `75b4187` (PR #9).
Public deployment has not started. Communicate in Russian; documentation is English.

Implementation branch: `codex/overview-summary-chart`, based on main `75b4187`.
After confirmed merge, return to updated `main` and remove the task branch.
Inspect `git status --short` before editing;
preserve any subsequent work. Scope/status: `docs/implementation-plan/index.md`
and `docs/implementation-plan/stage-07-overview.md`.
Current evidence: `docs/acceptance.md#task-71-overview-summary-and-lazy-chart`.

## Task 7.1 implementation

- Existing protected `/overview` now uses OverviewWorkspace. One deterministic
  model groups the full ready products resource; a semantic SSR table and total
  remain independent of Products' saved filter. Idle/pending/error/unrelated
  inventory never becomes a false empty summary. Empty success does not load a chart.
- Chart.js 4.6.3 is pinned; only bar/controller/element/category/linear modules are
  registered. A dynamic import runs only from ProductTypeChart's mounted lifecycle.
  No whole-page ClientOnly, SSR disablement, new API/cache or routing/prefetch changes.
  Canvas is decorative because the visible table is the complete equivalent.
- Stable sizing, narrow layout and live reduced-motion preference supported;
  current data/locale updates the instance. Cleanup destroys it and removes the
  media listener; disposal ignores late imports. Failure/Retry is local to the
  chart. Context-less constructor results are destroyed directly, not only by
  canvas lookup (independent review P2, fixed with real-registry regression test).
- Extended isolated `test:session` with `scripts/check-overview.mjs`: real SSR and
  chart/network/failure/teardown/deletion checks. It refuses non-session schemas.
  An existing navigation/wake test now awaits the shared session refresh before
  releasing its held GET, ensuring it tests overlap rather than a later refresh.
  No runtime session/inventory-controller behavior changed.
- No map, reset UI, deployment or unrelated dependency changes. pnpm workspace,
  Vuex patch and other dependency resolutions are preserved.

## Checks actually run — Task 7.1

- Frozen install, lint, format:check, typecheck, **151 tests / 28 files** and build
  passed. Node 26.15.0 / pnpm 12.29.0. Existing css.devSourcemap deprecation remains.
- Full isolated Chromium session suite passed after fixing the test synchronization.
  Overview checks include RU/EN/UK direct SSR and hydration, filter independence,
  actual canvas pixels, 390px/reduced-motion behavior, route return, import failure
  and Retry, real null-context render failures and Retry, late imports after
  navigation/logout, native observer/listener teardown, deletion/wake/navigation.
- Production library chunk `/_nuxt/CT26ORVa.js` (142,483 bytes) loads on Overview,
  never during idle Login/Orders/Products including automatic link prefetch.
  Narrow screenshot inspected: OS temp `inventory-overview-narrow.png`.
- Independent read-only follow-up review found no remaining concrete defects;
  reviewer did not independently run tests.
- Compose rebuilt/restarted with frozen installs and existing DB volume preserved.
  Rebuilt port-3000 production passed test:ssr (30 locale/auth/anonymous requests),
  test:socket and test:secrets. Compose is left running.
- Integration wrapper loads ignored `.env` and supplies DATABASE_URL as
  TEST_DATABASE_URL only to the child; credentials are never printed. Destructive
  deletion/reset only uses the harness's random session schema, not normal data.
- Full test:realtime, test:db and test:api were not rerun for this UI-only task;
  previous evidence is historical. No Firefox/WebKit, assistive-technology or public
  HTTPS/free-hosting verification. Full Stage 7 gate remains Task 7.4.

## Contracts and next action

- PostgreSQL is authoritative. One inventory list resource; preserve route/wake
  refresh and stale-response guards. No domain Socket.io events or extra cache.
  Exact independent USD/UAH strings, UTC/calendar dates and FK transactions remain.
- Vuex remains request-local with explicit hydration; no browser globals or chart
  library execution on the server. JWT stays HttpOnly/eight hours/server validated;
  existing session coordination and authenticated active-tab lifecycle are unchanged.
- Task 7.2 chooses a strictly free map/provider and fictional public warehouse point
  after verifying current policies. Task 7.3 reuses the transactional reset endpoint
  and session/mutation guards; never infer a timed-out POST's completion from a GET.
- Next: confirm PR #10 is merged and local `main` is updated, then start 7.2
  only on a new implementation request and a fresh branch from updated main.
  Do not begin later tasks automatically.
- Local stack: http://localhost:3000/login; host PostgreSQL localhost:5433,
  Compose db:5432. Secrets remain in ignored `.env`. Ordinary shutdown is
  `docker compose down`, never `-v`. Submission also needs a short deployed-app video.
