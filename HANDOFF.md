# Development handoff

## Current state

**Stages 1–8 and the smooth inventory refresh follow-up are implemented, verified
locally and merged. Task 9.1 is implemented and verified locally; not yet merged.**
Tasks 9.2–9.3, public deployment/monitoring and Stage 10 have not started.
Communicate in Russian; docs are English.

Current branch: `codex/deployment-preparation`, based on main `a272de2` (Stage 9
plan / PR #16 merged). Initial tree was clean. Smooth refresh is merged as
`045e2a8` (PR #15); its task branch was removed. Stage 9 follows **9.1 → 9.2 →
9.3**, each with a separate branch/PR and user request. The current user authorized
9.1 only, not service provisioning or public deployment.

## Task 9.1 implemented

- Added `render.yaml`: one Free Docker web service, manual deploy trigger,
  `0.0.0.0:10000`, `/api/health`, server-only runtime secrets. No extra Render DB,
  persistent disk, paid job or separate service. Importing a Blueprint would start
  a real initial deploy; that was not done.
- Added strict, default-off `DATABASE_PREPARE_ON_START`. Render opts into `true`:
  existing locked/checksummed migration runner and marker-guarded seed complete
  before Nitro import/HTTP listen. Failure exits with a generic safe diagnostic.
  Default/local Compose keeps manual preparation. Existing Docker CMD and image
  layout already support this; no Dockerfile change was necessary.
- Initialized inventory, including deliberately empty inventory, is never reset
  by startup. Auth sessions remain untouched. Migrations/seed have separate
  transactions; future schema changes must support overlapping old/new instances.
- Added focused unit tests and `pnpm test:deployment` for real host/image startup,
  concurrent initialization, retained mutations/empty data/sessions, failure before
  HTTP, safe diagnostics and database-independent health in manual mode. Docker
  mode uses the final image's CMD and internal port 10000, not a host substitute.
- `docs/deployment.md` documents user/provider steps, variables, direct Neon URL
  and verified TLS, free-tier/spend cautions, startup/manual operations and pending
  hosted acceptance. ADR 0009 explains the explicit hosting-only exception to
  ADR 0003's no-startup-preparation rule. README and stage/index are updated.
- Existing one-service runtime, HttpOnly eight-hour JWT, exact money/dates,
  request-local Vuex, active-tab-only sockets and DB-free health remain intact.
  Previous smooth-refresh/list/chart/navigation guarantees remain unchanged.

## Checks actually run

- Node 26.15.0 / pnpm 12.29.0. Frozen install, lint, format:check, typecheck,
  **258 tests / 38 files**, production build and diff checks passed. Initial lint
  import-order issue in the new test was fixed. Existing css.devSourcemap warning
  remains. Initial format warnings were 38 verified CRLF-only checkout artifacts;
  normalized without tracked content changes. No dependency/lockfile changes.
- `test:deployment` equivalent invocations passed both for host Node and the final
  Docker image after the review fix. Existing isolated `test:db` and `test:api`
  passed. Child env supplied ignored local DATABASE_URL as TEST_DATABASE_URL
  without printing credentials. Only owned random test schemas/containers were
  mutated and cleaned up, never the normal/public inventory.
- Docker Desktop was initially stopped, then started. Compose DB startup, app
  image build and app recreation passed with the existing DB volume preserved.
  After explicit health readiness, local production test:ssr/socket/secrets passed.
  Compose is left running at http://localhost:3000. No public deployment claim.
- Independent research checked official Render/Neon/pg documentation. Independent
  read-only code review found a P2 test assertion swallowed by a broad catch;
  fixed by catching only fetch errors, then reran host/image tests. Follow-up
  review found no remaining concrete issues. Reviewers did not run suites.
- Browser session/realtime suites were not rerun for this startup-only change.
  Actual account settings, Render Blueprint API validation, Neon TLS and public
  proxy/HTTPS/WebSocket behavior remain unverified, explicitly assigned to 9.2.

Evidence: `docs/acceptance.md#task-91-deployment-preparation`.
Historical implementation evidence remains in the earlier acceptance sections.

## Next action / boundaries

- Review the Task 9.1 branch/PR and merge only with user authorization. After a
  confirmed merge, update main and remove local/remote task branches. Then wait
  for a separate request for 9.2; do not create Render/Neon resources automatically.
- Task 9.2 needs user account/GitHub access and provider-side secret entry; never
  request credentials in chat. Confirm Free plans/current quotas/no-overage
  settings before provisioning. If payment information is required, stop to ask.
- Task 9.2 verifies public URL, Neon TLS/cold wake, HTTPS cookies/SSR/REST/WSS,
  reconnect and redeploy persistence. Task 9.3 configures/observes monitoring;
  Stage 10 handles clean README reproduction/video/final handoff.
- Local stack: http://localhost:3000/login; host DB localhost:5433, Compose db:5432.
  Secrets stay in ignored `.env`. Ordinary shutdown: `docker compose down`,
  never `-v`. Keep hosting strictly free; preserve existing user work.
