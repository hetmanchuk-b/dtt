# Development handoff

## Current state

**Stages 1–7 are complete locally. Stages 1–6 and Tasks 7.1–7.3 are merged;
Task 7.4 passed the local Stage 7 gate.** Publication/squash merge is authorized;
[PR #13](https://github.com/hetmanchuk-b/dtt/pull/13) is the merge-status source.
Stages 8–10 and public
deployment have not started. Communicate in Russian; documentation is English.

Task 7.3 is confirmed merged as `b35dd98` (PR #12); earlier Overview merges:
`5f581f0` (PR #10), `50d4a7d` (PR #11). Stage 6 gate: `7ce947c` (PR #8).
Current implementation branch: `codex/overview-stage-gate`, based on updated main
`b35dd98`. Initial tree was clean and `git fetch origin` confirmed main current.
Task 7.4 was published through PR #13 with user-authorized squash merge.
Preserve any subsequent work; after confirmed merge, update main and remove the
local/remote task branch.
Scope/status: `docs/implementation-plan/index.md` and
`docs/implementation-plan/stage-07-overview.md`. Detailed current evidence:
`docs/acceptance.md#task-74-integration-lazy-loading-evidence-and-stage-gate`.

## Task 7.4 implementation

- Extended existing focused production browser helpers only; application code,
  dependencies, baseline and lockfile unchanged. Full real UI flow in one SPA:
  delete order/four products → Overview total 16/real chart → confirmed reset →
  total 20/groups 6/7/7/real chart/one map marker → Products 20/Orders 6. Exact
  public baseline fields, ownership, independent prices, dates, counts/totals and
  empty order verified through the same scenario's API assertions.
- New RU/EN/UK browser checks distinguish held loading, 503 failure and empty
  Overview without stale chart/summary; map/reset remain independent. Map tile
  denial now checks translated fallback, unaffected chart/reset and Enter Retry in
  all languages. Reset uncertainty survives current-data reads and language changes.
- Build check explicitly rejects co-bundled chart/map libraries. Existing idle
  unrelated-route/prefetch and activation/error/Retry/late-import/teardown tests
  pass. Actual production artifacts: Chart.js `CT26ORVa.js`, Leaflet `DSmGzEcL.js`,
  Leaflet CSS `warehouse-map.B6brusav.css`; no widget assets/tiles fetched on cold
  Login/Orders/Products, including idle link prefetch.
- First extended browser run exposed new test locale leakage into a later Russian
  assertion; restored Russian at scenario end and reran the full suite successfully.
  Independent focused read-only review found no defects; reviewer ran no tests.
- Updated stage/index, acceptance and README. No later-stage implementation.

## Checks actually run — Task 7.4

- Frozen install, lint, format:check, typecheck, **186 tests / 32 files**, build and
  diff checks passed. Node 26.15.0 / pnpm 12.29.0. Existing Nuxt css.devSourcemap
  deprecation warning remains. Initial format check required LF normalization of
  11 CRLF checkout artifacts from local core.autocrlf=true; no tracked content
  change in those files. Full format check passed after normalization.
- Extended isolated production Chromium `pnpm test:session` passed, including
  direct protected SSR/30 concurrent isolation requests, all existing widgets,
  inventory/mutations/preferences/session/tab scenarios and new cases above.
  No runtime/hydration errors. Inspected OS-temp Overview/map/reset narrow PNGs;
  all OSM tiles mocked, no real-provider traffic. Prior bounded provider evidence
  remains Task 7.2/ADR 0008, not a new deployment check.
- `pnpm test:db`, `pnpm test:api` and full `pnpm test:realtime` passed: exact
  seed/reset, constraints/cascade/rollback/concurrency, CSRF/auth/safe errors,
  actual WebSocket 101, heartbeat loss/reconnect, two production restarts,
  independent browsers/cross-tab logout/server JWT expiry. Child environment used
  ignored local DATABASE_URL as TEST_DATABASE_URL without printing configuration.
  Only disposable random test schemas mutated/cleaned; normal inventory untouched.
- `docker compose up --build -d` rebuilt local production. Against localhost:3000,
  `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets` passed. Compose left
  running; existing DB volume preserved.
- No Firefox/WebKit, assistive technology, public HTTPS/proxy/free-hosting,
  monitoring or deployment checks. Stage 7 local gate is complete; deployment
  remains separate, not inferred from these results.

## Contracts and next action

- PostgreSQL is authoritative. Preserve one inventory resource, route/wake and
  stale-response guards, request-local Vuex/explicit hydration, exact independent
  USD/UAH strings, UTC/calendar dates and FK transactions. Socket.io is authenticated
  active-tab-only; no domain events. JWT remains HttpOnly/eight hours/server-validated.
- Chart/map stay browser-only lazy widgets; free best-effort OSM policy/privacy/
  fictional location configuration: ADR 0008 and `app/inventory/warehouse.ts`.
  Reset controller/uncertain mutation contracts: ADR 0007 and Task 7.3 evidence.
- Next: confirm PR #13 merge status, update main and remove the Task 7.4 branches
  after confirmed merge. Start Stage 8 only on a new user
  request and fresh branch; do not start later tasks automatically.
- Local stack: http://localhost:3000/login; host PostgreSQL localhost:5433,
  Compose db:5432. Secrets remain in ignored `.env`. Ordinary shutdown is
  `docker compose down`, never `-v`. Submission needs a short deployed-app video.
