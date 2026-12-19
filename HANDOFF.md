# Development handoff

## Current state

**Stages 1–7 are complete locally and merged. Stage 8 coverage audit is performed;
criteria are agreed, while gap implementation and a fresh gate remain pending.**
Stages 9–10 and public deployment have not started. Communicate in Russian;
documentation is English.

Latest main: `4cfd549`, Task 7.4 squash merge via PR #13; its local/remote task
branches were deleted after confirmed merge. Earlier Overview merges: `5f581f0`
(PR #10), `50d4a7d` (PR #11), `b35dd98` (PR #12). Stage 6 gate: `7ce947c` (PR #8).

Current branch: `codex/stage-08-coverage-audit`, based on fetched/current main
`4cfd549`; initial tree clean. Audit changes are documentation only. No publication
or merge of this audit branch authorized. Preserve subsequent work.
Scope/status: `docs/scope.md`, `docs/implementation-plan/index.md` and
`docs/implementation-plan/stage-08-quality.md`. Detailed audit:
`docs/acceptance.md#stage-8-coverage-audit-and-agreed-criteria`.

## Stage 8 audit result

- Parent and two independent read-only reviewers mapped actual assertions against
  scope/Stage 8, not merely test filenames or past PASS statements. No application
  defect was established; no application code, dependencies or test logic changed.
- Existing coverage is extensive: exact independent money/empty orders/dates,
  Vuex hydration/controllers/preferences, protected API/SSR, sessions/expiry,
  delete/reset integrity/races, UI/keyboard/motion, lazy widgets and real realtime
  heartbeat/reconnect/restarts. No disabled/only/todo tests were found by the
  inspected-pattern search. Absence of CI/coverage percentage is not automatically
  a scope defect.
- Proposed proof gaps: actual chart-adapter labels/counts/options on create/update;
  positive normal-motion component-entry transition; direct protected SSR using
  saved expired/revoked cookies; known auth messages/notice rendering across all
  locales/reactive switches; inspection of non-hydration console diagnostics.
  These are not confirmed product bugs; implementation has not started.
- Rejected a preliminary reviewer finding: concurrent locale isolation already
  exists in the 24 mixed-locale/session requests in `check-preferences.mjs`.
  Do not add a duplicate test just because the standalone SSR rounds each use
  one locale.
- Plan wording does not exactly match implementation: no Vuex actions exist;
  tested asynchronous work lives in controllers, and exact aggregation lives in
  PostgreSQL rather than a JS unit. The user approved clarifying the plan without
  inventing duplicate production aggregation/actions; wording is now updated.

## Agreed criteria / next action

- User confirmed keeping the existing Chromium desktop/390px keyboard/focus/
  reduced-motion coverage. No extra Firefox/WebKit, narrower/zoom or screen-reader
  passes in Stage 8; no full cross-browser/WCAG promise.
- User approved architecture-aligned test wording: Vuex mutations/controllers/
  components, unit money representation and real SQL aggregation/empty totals in
  isolated PostgreSQL. No unnecessary production refactoring.
- User approved strict console criteria: unexpected console.warn/error fail the
  gate alongside existing page-error/hydration checks. Only specifically identified
  expected messages in their individual fault-injection scenarios may be allowed;
  no global suppression. This policy is documented, not implemented/verified.
- Next: obtain the implementation request, close the agreed proof gaps with focused
  tests, then execute a fresh complete gate. This update only records decisions;
  no test/application changes or new gate run. Stage 8 is not complete. Stages 9/10
  do not start automatically.

## Checks and evidence boundaries

- This audit did not rerun application suites or mutate local/public inventory.
  Only documentation formatting/diff checks apply to its changes.
- Historical Task 7.4 evidence on `4cfd549`: frozen install, lint/format/typecheck,
  186 tests / 32 files, production build, isolated test:session/db/api/realtime,
  rebuilt Docker local production test:ssr/socket/secrets all passed. Full details
  remain in acceptance evidence, not a fresh Stage 8 PASS. Node 26.15.0 / pnpm
  12.29.0 at that run; Nuxt css.devSourcemap deprecation was documented.
- Previous full browser run used mocked OSM tiles and inspected narrow Overview,
  map and reset artifacts. One bounded real-provider viewport remains prior Task
  7.2 evidence only. Firefox/WebKit, assistive technology and public HTTPS/proxy/
  free-hosting/monitoring were not checked.
- Local core.autocrlf=true previously caused format failures in freshly checked-out
  files; normalization was line-ending-only. Do not suppress format checks. Any
  durable repository line-ending policy change should be explicit.

## Contracts and environment

- PostgreSQL is authoritative. Preserve one inventory resource, route/wake and
  stale-response guards, request-local Vuex/explicit hydration, exact independent
  USD/UAH strings, UTC/calendar dates and FK transactions. Socket.io remains the
  authenticated active-tab counter only. JWT remains HttpOnly/eight hours/server-
  validated. No redundant baseline/cache, domain broadcasts or excluded features.
- Chart/map stay browser-only lazy widgets; free best-effort OSM provider/privacy/
  fictional point: ADR 0008 and `app/inventory/warehouse.ts`. Reset uncertainty:
  ADR 0007. Public hosting is Stage 9; clean README startup and video are Stage 10.
- Local Compose was left running by Task 7.4: http://localhost:3000/login, host DB
  localhost:5433, Compose db:5432. This audit did not restart/rebuild it. Secrets
  remain in ignored `.env`. Ordinary shutdown: `docker compose down`, never `-v`.
