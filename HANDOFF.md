# Development handoff

## Current state

**Stages 1–9 acceptance is complete. Stages 1–8, smooth inventory refresh,
Tasks 9.1–9.2 and the Task 9.3 HEAD fix are merged. The final Stage 9 monitoring
evidence documentation PR is not yet merged. Stage 10 has not started.**
Public application: <https://dzencode-tt.onrender.com>.
Communicate in Russian; docs are English.

Current branch: `codex/monitoring-acceptance`, based on main `9d7e1bf` (PR #19
HEAD-health fix merged). Initial tree was clean; the HEAD-fix task branch was
removed locally/remotely after merge. User operates provider accounts; no account
access, database URL or JWT secret was supplied to the assistant.

## Task 9.3 monitoring outcome

- UptimeRobot initially reported Down on HEAD `/api/health` (404). Assistant
  reproduced public GET 200 / HEAD 404; PR #19 added explicit HEAD routing using
  the same DB-free handler. H3 suppresses the body. No health DB/session/socket
  operation, schema or dependency change.
- After the merge and Render redeploy instruction, user reported **Up** and then
  separately confirmed the **five-minute interval** and **email notifications
  enabled**. These are user-reported provider observations; no monitor Dashboard,
  billing/check-history audit or email-delivery test was independently obtained.
- Assistant ran public `test:health` after Up and again for final evidence: GET/
  HEAD 200, correct GET JSON, empty HEAD body, no Set-Cookie. No public mutations.
- The merged implementation's historical local gates passed: frozen install,
  lint, format:check, typecheck, 258 tests / 38 files, build and diff checks;
  updated isolated test:deployment on host/final Docker image and test:api;
  local production test:health/ssr/socket/secrets. They cover unreachable-DB
  GET/HEAD health and no active-tab count change. Existing sourcemap warning
  remains. These suites were not rerun for this documentation-only finalization.
- This branch updates acceptance, stage/index, deployment guide, README and stale
  scope status only. Targeted Prettier checks for all seven changed Markdown files
  and `git diff --check` passed; no implementation gates were rerun. Evidence:
  `docs/acceptance.md#task-93-monitoring-and-head-health-compatibility`.

## Hosted implementation and evidence baseline

- Render Free + Neon Free PostgreSQL **18**, both Frankfurt, no paid options:
  user-confirmed, not an independent billing audit. Startup preparation is
  explicit/default-off `DATABASE_PREPARE_ON_START=true` for hosting: transactional
  migrations then marker-guarded seed before HTTP; no reset of initialized data.
  Default/local Compose stays manual. ADR 0009 and `docs/deployment.md` explain
  direct Neon/TLS settings and migration overlap/rollback limitations.
- Task 9.1 merged `df2e55a` (PR #17); Task 9.2 merged `15db007` (PR #18).
  Assistant hosted SSR/cookie/WSS/reconnection/logout checks passed. User confirmed
  login/pages/two tabs, session/data continuity after redeploy, empty-order deletion
  persisting through redeploy and successful demo restore. Manual destructive
  checks were a specific user-authorized exception, not permission for future
  public destructive tests. Assistant checks only used owned sessions/sockets.
- Earlier local DB/API/deployment suites used PostgreSQL 17 and owned random
  schemas/containers. No isolated PG18 suite, dedicated cold-wake or independent
  provider TLS/settings audit was run; hosted observations do not imply otherwise.
- Health monitoring does not query Neon or establish/count sockets. Opted-in cold
  process startup still prepares the DB once. Free-tier cold starts, quotas and
  suspension remain possible; no uptime, zero-charge or alert-delivery guarantee.

## Next action / boundaries

- Review/merge the final monitoring evidence PR only with user authorization.
  After confirmed merge, update main and remove local/remote task branches.
- Then wait for a new Stage 10 request: final README, clean-checkout reproduction,
  repository/deployed-version consistency and final handoff. Do not start it from
  this status confirmation alone. Stage 9 acceptance is distinct from PR merge.
- Keep all hosting Free; never request secrets in chat or simulate monitoring
  downtime by stopping the public app. Current quotas/limits are documented in
  `docs/deployment.md`; actual account usage/payment details were not exported.
- Preserve exact money/dates, PostgreSQL authority, request-local Vuex, HttpOnly
  eight-hour JWT and active-tab-only sockets. Local stack historically remains
  localhost:3000/login with DB localhost:5433 (Compose db:5432). Secrets stay in
  ignored `.env`. Ordinary shutdown: `docker compose down`, never `-v`.
