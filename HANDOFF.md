# Development handoff

## Current state

**Stages 1–8, smooth inventory refresh and Task 9.1 are implemented, verified
locally and merged. Task 9.2 is in progress with a working public application:**
<https://dzencode-tt.onrender.com>. Task 9.3 monitoring and Stage 10 have not
started. Communicate in Russian; docs are English.

Current branch: `codex/hosted-deployment-verification`, based on main `df2e55a`
(Task 9.1 / PR #17 merged). Initial tree was clean. The Task 9.1 local/remote
branch was removed after merge. The user subsequently authorized guided deployment
and operated provider accounts/settings personally. No provider credentials or
account access were supplied to the assistant. Each next task still requires a
separate request; do not start 9.3 automatically.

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
  present. This is user-observed session/data continuity, not a hosted domain
  mutation-persistence test. Assistant rechecked health 200/ok after the report.
- This branch records evidence/status only; application code/configuration has
  not changed. Targeted Prettier checks for all four changed Markdown files and
  `git diff --check` passed; no new local implementation suites were run.
  Evidence: `docs/acceptance.md#task-92-hosted-deployment-verification`.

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
- Plan remaining safe hosted/isolated evidence: Neon TLS/cold wake and domain
  mutation/reset/persistence without deleting/resetting the public demo. No PG18
  isolated integration suite has been run. Do not mark 9.2 complete yet.
- Keep the Task 9.2 evidence branch/PR separate; merge only with user authorization.
  After confirmed merge, update main/clean task branches. Task 9.3 needs a separate
  request and configures/observes monitoring; Stage 10 handles final README,
  clean-start reproduction/video/handoff.
- Preserve exact money/dates, request-local Vuex, HttpOnly eight-hour JWT,
  active-tab-only sockets, PostgreSQL authority and strictly free hosting.
- Local stack historically: localhost:3000/login; host DB localhost:5433, Compose
  db:5432. Secrets stay in ignored `.env`. Shutdown: `docker compose down`, never
  `-v`. Do not point destructive test harnesses at the public demo/database.
