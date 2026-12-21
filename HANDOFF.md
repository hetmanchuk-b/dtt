# Development handoff

## Current state

**Stages 1–9 and the final monitoring evidence are verified and merged for the
previous scope. Stage 10 has not started. Pre-Stage-10 requirements merged in
PR #21 (`1b89815`). Task A is implemented and verified locally; not merged or
deployed. Tasks B–F are not implemented.**
Public application: <https://dzencode-tt.onrender.com>.
Communicate in Russian; docs are English.

Current branch: `codex/presentation-refinements`, based on updated main `1b89815`.
Initial tree was clean. User authorized documentation publication/merge and Task A;
fetch confirmed PR #21 was already on local/remote main, so no repeat merge was
needed. `gh` is unavailable in this shell. User operates provider accounts; no
account access or hosting secrets were supplied to the assistant.

## Task A — Presentation (verified locally)

- Removed Products' visible scrolling hint and unused translations/description
  reference; preserved displayed/total counts, caption-based region name, keyboard
  focus and horizontal scrolling.
- Reduced Orders/Products heading bottom margins from 3rem to 1.5rem (48 → 24px),
  without changing top/horizontal offsets or overall layout.
- Added shared localized New/Used text badges to Products and opened-order
  contents. API already returned numeric `isNew`; the client now validates and
  retains 0/1 through parsing/hydration/snapshots. No schema/API/write changes.
- Tests cover both flags, invalid/missing values and reactive RU/EN/UK labels.
  Extended production browser helpers verify every displayed product's condition,
  SSR hint removal, desktop/narrow spacing and retained keyboard scrolling.
- Checks: lint, format:check, typecheck, 260 tests / 38 files, build and isolated
  production Chromium `test:session` passed. Browser checks used a random schema
  on validated local PostgreSQL only, not the public demo. Desktop/narrow
  Products and opened-order screenshots were inspected. Existing sourcemap
  deprecation remains. Fifteen CRLF-only checkout artifacts were verified against
  Prettier then normalized; no unrelated tracked content change.
- Full evidence: `docs/acceptance.md#pre-stage-10-task-a-presentation`.
- Next: request publication/merge authorization for the Task A implementation
  branch. After merge, Task B is the suggested next bounded task;
  it is not authorized/started. Stage 10 remains blocked by the other follow-ups.

## Recorded pre-Stage-10 requests

Canonical list: `docs/implementation-plan/pre-stage-10-refinements.md`, preserving
all eight original request numbers. The earlier three-item list is superseded.
Task A alone has since been authorized, implemented and verified as described above.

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
   flag editing is not confirmed. Visible status is implemented in Task A.

Order/product creation and individual product deletion explicitly expand the old
scope exclusions. General editing/search/specification filter remain excluded.
Scope and plan index reflect this; the historical Stage 5 restrictions have a
follow-up pointer. Task A changes client presentation/state only; no schema,
endpoint, dependencies or deployment changed. Suggested boundaries/dependencies
are in the canonical plan; Tasks B–F and Stage 10 have not started.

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
  Wait for a separate bounded Task B request. Do not start Stage 10.
- Documentation PR #21 is already merged. Task A implementation publication/merge
  remains pending. Resolve the follow-ups or obtain explicit deferrals before the Stage 10 final README/
  clean-start gate. Prior Stage 9 evidence does not certify the expanded scope.
- Keep all hosting Free; never request secrets in chat or simulate monitoring
  downtime by stopping the public app. Current quotas/limits are documented in
  `docs/deployment.md`; actual account usage/payment details were not exported.
- Preserve exact money/dates, PostgreSQL authority, request-local Vuex, HttpOnly
  eight-hour JWT and active-tab-only sockets. Local stack historically remains
  localhost:3000/login with DB localhost:5433 (Compose db:5432). Secrets stay in
  ignored `.env`. Ordinary shutdown: `docker compose down`, never `-v`.
