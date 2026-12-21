# Development handoff

## Current state

**Stages 1–9 and the final monitoring evidence are verified and merged for the
previous scope. Stage 10 has not started. The user requested eight follow-ups
before Stage 10; they are recorded only, not implemented.**
Public application: <https://dzencode-tt.onrender.com>.
Communicate in Russian; docs are English.

Current branch: `codex/docs-pre-stage-10-changes`, based on main `298b3d5`
(PR #20 final monitoring evidence merged). Initial tree was clean; the previous
task branch was removed locally/remotely after merge. User operates provider
accounts; no account access, database URL or JWT secret was supplied to the assistant.

## Recorded pre-Stage-10 requests

Canonical list: `docs/implementation-plan/pre-stage-10-refinements.md`, preserving
all eight numbers from the user's latest message. The earlier three-item list is
superseded. Current request authorizes documentation, not implementation.

1. Remove Products' visible scrolling hint; retain the displayed/total count.
2. Reduce the gap directly below Orders/Products page headings, before the
   content underneath. User clarified the target; choose smaller values visually.
3. Confirmed: product trash actions in Products and opened-order contents, with
   confirmation. Deleting the last product leaves its order empty, not deleted.
4. User requested shareable query-based selection: proposed `/orders?order=<id>`.
   Product links use it; opening/closing/reload/Back/Forward must match the URL.
   User accepted post-login return if straightforward: validated internal Orders/
   order-ID intent only; ordinary login still defaults to plain Orders. Revisit
   with user if this requires broad auth restructuring.
5. Investigate/fix the chart stutter on Overview → Products; cause unproven.
6. Confirmed product modal in the opened order: title/type/serial/new-used/warranty
   dates/independent USD+UAH prices. Existing types only; no uploads, standard image.
   All listed fields required; manual title/serial, selected existing type, New
   default, empty prices/warranty dates, zero prices allowed, negatives rejected.
   Order context is fixed; after creation stay there with the list refreshed.
7. Confirmed order modal via heading plus: required title, optional description,
   automatic ID; current date by default with manual **day-only** choice (no time).
   Immediately open the created order using item 4's URL contract.
8. User clarified: show existing new/used status for every product wherever
   products are displayed, including Products and opened-order contents. Reuse
   `products.is_new`. Creation-form condition defaults to New. Existing product
   flag editing is not confirmed. Visible status can ship with presentation work.

Order/product creation and individual product deletion explicitly expand the old
scope exclusions. General editing/search/specification filter remain excluded.
Scope and plan index reflect this; the historical Stage 5 restrictions have a
follow-up pointer. No application, schema, endpoint, dependencies or deployment
changed. Suggested task boundaries/dependencies are in the canonical plan; no
implementation or Stage 10 work was started.

Documentation checks: initial targeted Prettier checks for all five changed/new
Markdown files and `git diff --check` passed. Follow-up clarification checks cover
this handoff, the canonical follow-up plan and the scope navigation amendment. No implementation suites were run for this
requirements-only task.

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
- The merged Stage 9 evidence updated documentation only; its targeted Prettier/
  diff checks passed. Evidence:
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

- Spacing, visibility, deletion UX and creation fields/defaults/day-only entry/
  post-create behavior and query-based selection are clarified. User accepted a
  straightforward, narrowly validated post-login return; no broader redirect or
  auth redesign is authorized.
  Wait for a separate bounded implementation request. Do not start Stage 10.
- Publish/merge this documentation branch only when authorized. Resolve the
  follow-ups or obtain explicit deferrals before the Stage 10 final README/
  clean-start gate. Prior Stage 9 evidence does not certify the expanded scope.
- Keep all hosting Free; never request secrets in chat or simulate monitoring
  downtime by stopping the public app. Current quotas/limits are documented in
  `docs/deployment.md`; actual account usage/payment details were not exported.
- Preserve exact money/dates, PostgreSQL authority, request-local Vuex, HttpOnly
  eight-hour JWT and active-tab-only sockets. Local stack historically remains
  localhost:3000/login with DB localhost:5433 (Compose db:5432). Secrets stay in
  ignored `.env`. Ordinary shutdown: `docker compose down`, never `-v`.
