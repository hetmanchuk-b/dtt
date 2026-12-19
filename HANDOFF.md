# Development handoff

## Current state

**Stages 1–8 and the user-requested smooth inventory refresh follow-up are
implemented, verified locally and merged.** The follow-up is `045e2a8`
([PR #15](https://github.com/hetmanchuk-b/dtt/pull/15)); local main matches
origin/main and the follow-up task branch is absent locally and remotely.
Stages 9–10 and public deployment have not started. Communicate in Russian;
docs are English.

Current documentation branch: `codex/docs-stage-9-plan`, based on main `045e2a8`;
initial tree was clean. The user approved recording Stage 9 as three sequential
tasks: 9.1 preparation, 9.2 publication/hosted verification, 9.3 monitoring and
acceptance. This is planning only, not authorization to execute Stage 9.
Current implementation evidence:
`docs/acceptance.md#smooth-inventory-refresh-follow-up`; decision: ADR 0007's
user-requested smooth-refresh section. Scope remains `docs/scope.md`.

## Implemented behavior

- Ordinary wake refresh retains the ready list/chart, filter, table DOM/focus/scroll.
  Optional public activity metadata is separate from the displayed ready resource.
  A quiet RU/EN/UK status appears after 200ms of continuous pending work; fast
  reads do not flash a full loader. Failed refresh keeps data with a visible
  may-be-outdated warning/GET Retry and safe focus repair. No duplicate mutation
  reconciliation warnings; no initial/reset/401 data-retention change.
- Client navigation stages a single bounded response. Nuxt **global middleware**
  establishes exact object identity before named session/inventory awaits, even
  when session is unknown. Intent alone does not fetch/publish protected data;
  load/commit still authenticate. Late old middleware cannot reclaim a newer key.
  Matching successful afterEach commits; cancelled stages are discarded, pre-hide
  stages invalidated, interrupted reads resumed rather than left permanently busy.
- Wake resolves the pending destination instead of the intentionally old committed
  resource. One in-flight/prepared navigation operation coalesces overlap; a new
  hidden→visible generation still requires fresh data. Revision/abort/clear guards
  prevent stale GETs/stages from surviving mutations, logout, expiry or reset.
- `useInventoryView` scopes an outgoing presentation through Nuxt's out-in leave,
  then discards it on unmount/session invalidation/changed expiry. Workspaces pass
  that same view to their slot/readiness boundary. No persistent per-page cache,
  TTL, KeepAlive, inventory storage, polling or domain sockets.
- Orders' old page-level leave-clear caused details to disappear; replaced with a
  workspace departure lock that invalidates detail/mutation intent without blanking
  the outgoing presentation. Selection/delete/detail retry/close/Escape are blocked
  during leave; only matching failed departure unlocks. Successful background detail
  validation retains its content; initial/failed/missing/auth-invalid paths stay
  explicit. Ready data callbacks do not mutate outgoing UI during disposal.
- Product filter repair ignores pending/error metadata and frozen outgoing views.
  Restored missing-type intent remains a usable option until successful full data
  repairs it. Exact independent prices, UTC/calendar semantics, SSR/hydration,
  sessions, tab counter, lazy chart/map and reset uncertainty remain intact.

## Tests and review

- New controller/view/content tests cover staging/cancellation/revisions/auth,
  unknown-session validation, resumed reads, no cross-resource publication, retained
  DOM/focus, delay/timers/SSR, translations, stale warning/Retry, temporary outgoing
  cleanup and departure controls. Detail/filter tests extended meaningfully.
- New focused `scripts/check-inventory-refresh.mjs` is called from test:session:
  held Orders→Products preserves rows/details without inserting blocking loaders;
  wake/503/GET Retry retain exact table/focus/scroll with RU/EN/UK warning; cancelled
  and newer same-resource navigation stay guarded; real-cookie unknown-session
  history/programmatic recovery works; logout discards a held pre-logout response.
- Old browser expectations changed only where intentional: normal wake keeps the
  chart/list; component-entry motion is tested after explicit initial/reset-style
  invalidation. Reset follow-up failure and auth loss still require old data absent.
  One late-map login fixture now awaits hydration; unknown-session testing uses
  router navigation because that layout intentionally hides links.
- Independent design advice covered staging/out-in scope. Code review found P1
  unknown-session intent and P2 outgoing close/Escape gaps; fixed with unit/browser
  regressions. Focused independent follow-up found no remaining defects; reviewers
  did not run suites. A UI worker hit Codex usage limit; its retained patch was
  reviewed/completed directly, with no provider switch or unrun-check claims.

## Checks actually run

- Node 26.15.0 / pnpm 12.29.0. Frozen install, lint, format:check, typecheck,
  **247 tests / 37 files**, production build and diff checks passed. Existing
  css.devSourcemap deprecation remains. Seventeen CRLF-only checkout artifacts
  were verified/normalized without tracked content changes; no line-ending policy,
  dependency, lockfile, baseline, endpoint or database changes.
- Final production Chromium test:session passed with strict console/runtime/
  hydration collection and existing inventory/mutation/session/widget regressions.
  Full isolated test:db, test:api and test:realtime passed (exact totals/cascade/
  rollback/concurrency, auth/CSRF/revocation/expiry, real 101/heartbeat/restarts).
  Child env used ignored local DATABASE_URL as TEST_DATABASE_URL without printing
  credentials. Only owned random test schemas mutated/cleaned, never normal/public
  inventory. All OSM tiles mocked; no real-provider requests.
- Compose rebuilt/recreated local production with existing DB volume preserved.
  An immediate SSR invocation failed before readiness was checked; after health
  readiness, test:ssr/socket/secrets passed. Compose left running on localhost:3000.
  Reload the browser to try the new bundle. No public deployment claim.
- Inspected fresh OS-temp smooth-navigation and retained-stale-narrow PNGs: delayed
  status and readable warning/Retry with old rows/details intact. Existing lazy
  network gates passed. Historical Stage 8 evidence remains separate.

## Stage 9 planning checks

- Documentation only: recorded sequential tasks, dependencies and readiness gates
  in the Stage 9 plan and linked the breakdown from the plan index.
- Prettier checks for all three changed Markdown files and `git diff --check`
  passed. Repository-wide `pnpm format:check` failed with warnings in 38 files
  before formatting the changed documents; unrelated files were left untouched.
- No implementation, provider provisioning, deployment or monitoring was started.

## Next action / boundaries

- Review/merge the documentation-only Stage 9 breakdown when authorized. Stage 9
  remains not started. Wait for a separate user request for Task 9.1; then follow
  9.1 → 9.2 → 9.3 with a separate branch/PR for each task, starting the next only
  after the previous task is merged. See `docs/implementation-plan/stage-09-deployment.md`.
- Browser scope stays Chromium desktop/390px with existing keyboard/reduced-motion
  checks, not Firefox/WebKit/screen-reader/full WCAG. Public HTTPS/proxy/free hosts/
  monitoring are Stage 9; clean README startup/video/final handoff are Stage 10.
- Preserve one committed inventory resource, PostgreSQL authority, request-local
  Vuex/explicit hydration, exact money/dates, FK transactions, HttpOnly eight-hour
  JWT/server validation, active-tab-only Socket.io and free-hosting constraints.
- Local stack: http://localhost:3000/login; host DB localhost:5433, Compose db:5432.
  Secrets stay in ignored `.env`. Shutdown: `docker compose down`, never `-v`.
