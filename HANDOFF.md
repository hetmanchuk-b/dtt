# Development handoff

## Current state

**Stages 1–8 are complete locally. Stages 1–7 are merged.** Stage 8 publication/
squash merge is user-authorized; [PR #14](https://github.com/hetmanchuk-b/dtt/pull/14)
is the merge-status source.
Stages 9–10 and public deployment have not started. Communicate in Russian;
documentation is English.

Implementation branch: `codex/stage-08-coverage-audit`, based on updated main
`4cfd549` (Task 7.4 squash merge, PR #13). Initial tree was clean. The branch
contains the coverage audit, user-approved criteria and implementation, published
through PR #14 for the authorized squash merge. After confirmed merge, update
main and remove the local/remote task branch. Preserve any subsequent work.
Scope/status: `docs/scope.md`, `docs/implementation-plan/index.md`,
`docs/implementation-plan/stage-08-quality.md`. Current gate evidence:
`docs/acceptance.md#stage-8-quality-gate`; historical audit/decisions below it.

## Stage 8 implementation

- Actual chart-adapter constructor/update dataset mapping, translated label/locale,
  motion/update mode, empty updates, reuse/destroy are tested independently of the
  widget's mocked renderer. Existing real Chart.js failure cleanup stays covered.
- Parameterized literal RU/EN/UK known errors/safe fallback and reactive translations
  in LoginForm; real Login page/LanguageSelect tests expiry/logout notices outside
  the form. Delegated focused test commit was integrated as `bc79816`; parent
  reviewed the actual tests and ran the full suite.
- Direct raw expired/revoked-cookie SSR rejects Orders/Products/Overview without
  protected content/token, including revocation after restart. Isolated test:api
  exercises it; client cookie removal cannot substitute for server validation.
- Controlled pending → ready Products reads prove actual component-entry motion
  separately from route transitions and prove no entry motion under reduce.
- Strict browser-diagnostics collector covers every session/realtime page, even
  early fixture scripts. Unexpected warnings/errors, hydration and page errors
  fail; reports suppress raw text/arguments/query strings. Exact single-use
  URL/type/status/network-code expectations are bound to page and originating
  scenario for explicit route injections, with failure cleanup/unroute identity.
  Known anonymous/login/logout/expiry probes explicitly scope only auth/session
  401; intentional server restart scopes only its connection-refused diagnostic.
  Canvas denial has an exact scoped Chart.js error expectation. No global console
  suppression, disable flag or automated retry. Ten unit tests verify boundaries.
- Early collectors exposed fixture about:blank storage initialization and noisy
  canvas readback; fixed fixtures/probes rather than ignoring page errors/warnings.
  One run failed on ERR_NETWORK_CHANGED during logout/import; cause unestablished,
  no exemption added. Subsequent complete runs passed. Visual review added settled
  page-width polling and ready-confirmation waits before narrow/reset and desktop
  deletion screenshots; full session rerun passed after these changes.
- Application code, architecture, baseline, dependencies and lockfile unchanged.
  User-approved wording reflects tested Vuex mutations/controllers and actual SQL
  aggregation, not artificial actions or duplicate JS sums. Browser scope stays
  Chromium desktop/390px with existing keyboard/focus/reduced-motion checks.
- Independent focused read-only review found no defects in new tests/diagnostics/
  SSR/motion proof; reviewer did not execute suites. Updated plan/evidence/README.

## Fresh checks actually run — Stage 8

- Frozen install, lint, format:check, typecheck, **212 tests / 35 files**, production
  build and diff checks passed. Node 26.15.0 / pnpm 12.29.0. Existing Nuxt
  css.devSourcemap build deprecation remains. Five CRLF checkout artifacts were
  verified as line-ending-only and normalized without tracked content changes;
  no repository line-ending policy was changed.
- Extended production Chromium `pnpm test:session` passed repeatedly, including
  the final build/snapshot changes, with no unexpected console/runtime/hydration
  diagnostics. Existing SSR/locale isolation, inventory/mutation/race/preferences,
  widget lazy/error/Retry/teardown, session and tab-counter coverage remains green.
  Actual library chunks: Chart.js CT26ORVa.js, Leaflet CNgo7ny5.js, map CSS
  warehouse-map.B6brusav.css; discovered from build, absent on unrelated idle routes.
- `pnpm test:db`, `pnpm test:api`, full `pnpm test:realtime` passed against owned
  random schemas/ephemeral production processes, including new invalid-cookie SSR,
  exact money/empty orders/cascade/rollback/concurrency and real 101/heartbeat/
  reconnect/restart/cross-tab logout/server expiry. Child environment supplied local
  DATABASE_URL as TEST_DATABASE_URL without printing credentials. Normal/public
  inventory untouched and test schemas cleaned.
- `docker compose up --build -d` rebuilt/recreated local production; existing DB
  volume preserved. Against localhost:3000, test:ssr/socket/secrets passed. Compose
  left running. This is not a public deployment.
- Inspected source screenshots 1–4 and fresh Orders/Products/delete/Overview/map/
  reset desktop/narrow artifacts. Structure/exclusions remain as documented in
  README, not pixel-perfect matching. All OSM tiles mocked; prior bounded real-
  provider evidence remains Task 7.2/ADR 0008. No new provider traffic.

## Next action and boundaries

- Confirm PR #14 merge status, then update main and clean up the Stage 8 task
  branches after confirmed merge. Stage 9 requires a new user request; do not
  start it automatically.
- No Firefox/WebKit, screen-reader, extra narrow/zoom or full WCAG audit added, as
  agreed. Public HTTPS/proxy/free-tier/monitoring remain Stage 9. Clean README-only
  startup/video/final handoff remain Stage 10; these requirements are not declared
  complete by the local quality gate.
- Preserve PostgreSQL authority, exact independent USD/UAH strings, UTC/calendar
  semantics, FK transactions, request-local Vuex/explicit hydration, one inventory
  resource and stale-response guards. JWT stays HttpOnly/eight hours/server-
  validated; Socket.io remains active-tab-only. No excluded features or paid hosts.
- Chart/map policy/privacy/fictional location: ADR 0008 and warehouse config;
  reset uncertainty: ADR 0007. Local stack: http://localhost:3000/login, host DB
  localhost:5433, Compose db:5432. Secrets stay in ignored `.env`. Ordinary shutdown
  is `docker compose down`, never `-v`.
