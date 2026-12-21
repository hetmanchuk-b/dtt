# Development handoff

## Current state

**Stages 1–8, smooth inventory refresh and Tasks 9.1–9.2 are verified and merged.
Task 9.3 is user-authorized and in progress; Stage 10 has not started.**
Public application: <https://dzencode-tt.onrender.com>.
Communicate in Russian; docs are English.

Current branch: `codex/monitoring-health-head`, based on main `15db007` (Task 9.2 /
PR #18 merged). Initial tree was clean; previous task branches were removed after
merge. The user operates provider accounts/settings; no provider credentials or
account access were supplied to the assistant. Task 9.3 is not complete from
local checks; it needs deployed HEAD support and observed monitoring recovery.

## Current Task 9.3 fix

- UptimeRobot reported Down on HEAD `/api/health` (404, North America). Assistant
  reproduced public GET 200/ok and HEAD 404. GET-only routing, not a region outage,
  was the cause; adding another monitor is unnecessary.
- Added an explicit HEAD route reusing the same DB-free GET handler. H3 removes
  the body; no DB/session/socket access, schema, secret or dependency changes.
- Added `pnpm test:health` and reused it in deployment readiness and API tab-count
  checks: GET/HEAD 200, JSON media type, GET payload, empty HEAD body, no cookies.
  The new check failed against the old local build, then passed after the fix.
- Frozen install, lint, format:check, typecheck, 258 tests / 38 files, production
  build and diff checks passed. Seven verified CRLF-only checkout artifacts were
  normalized without tracked content changes.
  Updated isolated test:deployment passed on host and final Docker image, including
  unreachable-DB manual health; updated test:api passed with GET/HEAD not changing
  the three-tab count. Owned test schemas/containers only; no public mutations.
- Compose image rebuilt/recreated with its existing DB volume preserved. After
  readiness, local test:health/ssr/socket/secrets passed. Existing sourcemap warning
  remains. Local results do not imply public redeploy or UptimeRobot recovery.
- Deployment/API guides, README, plan and acceptance are updated. Current evidence:
  `docs/acceptance.md#task-93-monitoring-and-head-health-compatibility`.

## Hosted work and checks

- User selected Neon PostgreSQL **18**, created the Render Docker service through
  its Dashboard, and reported a successful build/deploy. Direct Neon URL with
  `sslmode=verify-full`, exact HTTPS APP_ORIGIN, startup preparation, Free plans,
  manual deploy and DB-free health were instructed. Actual secret/account settings
  were not inspected. The Blueprint was not applied/validated by the provider.
- User confirmed both providers are on Free, both regions are Frankfurt and no
  paid options are enabled. Exact account quota/payment-method details were not
  supplied; this is user attestation, not an independent billing audit.
- Assistant verified public health 200/ok, Login 200/SSR form, anonymous protected
  route redirects and API 401. Hosted `test:ssr` passed 30 authenticated/anonymous
  inventory/locale/cache/privacy/clock checks; hosted `test:socket` passed WSS
  transport/count and missing-auth rejection.
- Additional temporary Node check passed Secure/HttpOnly/SameSite=Lax/Path=/ and
  host-only cookie scope, automatic WSS reconnection with an authenticated count,
  and protected SSR rejection after logout. Only owned test sessions/sockets were
  created and cleaned up. No public inventory mutations, deletion or reset.
- User confirmed the instructed login/pages/baseline/two-tab browser checks worked.
  After Render Manual Deploy, user confirmed login remained valid and all data was
  present. Assistant rechecked health 200/ok after the report.
- User explicitly preferred manual public-demo checks over an isolated Neon
  branch. After a shared-data restore warning, user confirmed empty-order
  deletion → Manual Deploy → deletion still absent, and confirmed demo restore
  works. Accept these as user-reported hosted mutation/persistence/reset evidence,
  not automated destructive checks. This specific authorization does not waive
  the usual isolation rule for future tests.
- Task 9.2 changed documentation only. Its targeted Prettier/diff checks passed;
  no new local implementation suites were run in that task. Historical evidence:
  `docs/acceptance.md#task-92-hosted-deployment-verification`.

## Task 9.1 baseline (historical local evidence)

- `render.yaml` prepares one Free Docker service on internal port 10000 with
  manual deploy and server-only secrets. Default-off strict
  `DATABASE_PREPARE_ON_START=true` enables existing locked/checksummed migrations
  and marker-guarded seed before HTTP, failing closed without raw diagnostics.
  Default/local Compose remains manual; no reset is invoked. Docker CMD/layout
  already supported this and was unchanged.
- Local Node 26.15.0 / pnpm 12.29.0: frozen install, lint, format:check, typecheck,
  258 tests / 38 files, build and diff checks passed. Host/final-image isolated
  test:deployment plus test:db/test:api passed on PostgreSQL 17. Local production
  test:ssr/socket/secrets passed. Docker DB volume was preserved, with local stack
  left running. Existing css.devSourcemap deprecation remains.
- Independent review's swallowed test assertion was fixed and rechecked; no
  remaining concrete findings. No dependency/lockfile change. Task 9.1 evidence:
  `docs/acceptance.md#task-91-deployment-preparation`; decision: ADR 0009;
  procedures: `docs/deployment.md`. Historical local checks do not certify PG18
  or remaining hosted acceptance.

## Next action / boundaries

- Free plans, Frankfurt regions and no paid options are user-confirmed. Record
  current account quotas when safely available; no secrets/screenshots containing
  credentials. No independent billing audit or zero-charge guarantee is claimed.
- Task 9.2 acceptance combines automated hosted checks and user-operated browser/
  redeploy/mutation/reset evidence. No independent provider TLS/settings audit,
  dedicated cold-wake check or PG18 isolated integration suite was run; do not
  imply otherwise. No further public mutations are needed. Monitoring/Stage 9
  final acceptance remains separate.
- Review/merge the HEAD compatibility fix only with user authorization. Then the
  user must Manual Deploy latest main on Render; recheck public GET/HEAD and
  observe UptimeRobot Up/scheduled checks at five minutes with email alerts.
  Do not declare Task 9.3/Stage 9 complete before actual monitoring evidence.
- Continue remaining monitoring evidence after the fix is deployed. Keep Free
  settings; never request credentials or simulate downtime by stopping the demo.
  Stage 10 still requires a new request and handles README/clean-start/video.
- Preserve exact money/dates, request-local Vuex, HttpOnly eight-hour JWT,
  active-tab-only sockets, PostgreSQL authority and strictly free hosting.
- Local stack historically: localhost:3000/login; host DB localhost:5433, Compose
  db:5432. Secrets stay in ignored `.env`. Shutdown: `docker compose down`, never
  `-v`. Do not point destructive test harnesses at the public demo/database.
