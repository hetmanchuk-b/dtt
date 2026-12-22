# Development handoff

## Current state

**Stages 1–9 and follow-ups A/B are verified and merged. Task D (individual product
deletion) is implemented and verified locally, not published/merged. The user
explicitly deferred C to the last follow-up position: D → E → F → C → Stage 10.
Tasks E/F/C and Stage 10 have not started.**

- Current branch: `codex/product-deletion`, based on updated main `79c33ee`
  (Task B, PR #23). Initial working tree was clean.
- User authorized Task D implementation, not publication/merge or Task E.
- Public app: <https://dzencode-tt.onrender.com>. Task D has no hosted verification;
  local Docker availability is not a Render deployment claim.
- Docker Desktop was initially stopped; started it and the existing PostgreSQL
  container without reset. The local app was rebuilt/recreated for Task D at
  localhost:3000; DB container/volume retained. Reload the browser to see changes.
- Communicate in Russian; docs are English. Keep hosting strictly Free and secrets
  in ignored `.env`, never printed or included in URLs.

## Task D — Individual product deletion

- Trash actions in Products and opened-order contents share a native modal workflow
  with current-product GET validation, safe Cancel, RU/EN/UK labels, pending guards
  and focus restoration. Cancel sends no mutation. Navigation, same-page query
  changes, session invalidation and disposal revoke old intent.
- New protected GET/DELETE `/api/products/:id` use existing cookie/session,
  same-origin/custom-header, strict ID and safe no-store error contracts.
  DELETE returns `{ deleted: true, order: <updated summary> }`; missing product is
  404 PRODUCT_NOT_FOUND, malformed ID is 400 INVALID_PRODUCT_ID.
- Parent-first table/row locking and a transaction delete only the selected child,
  return exact independent totals and keep the parent even when empty. No schema,
  dependency, baseline, hosting/auth redesign or domain socket changes.
- Confirmed removal cancels stale reads, removes the product from local inventory/
  opened contents, updates list totals from the server and locally sums retained
  detail prices exactly before refetching. Order URL/parent selection remains.
  Other tabs/Overview refresh on normal page navigation or visibility return.
- All 5xx/lost/malformed success responses stay uncertain. Check sends GET only;
  current presence cannot prove the old DELETE finished. Confirmation stays disabled
  until a separate close/reopen; no automatic DELETE retry. 404 reconciles absence.
- Read failures after confirmed removal keep the known outcome and offer read Retry,
  not another mutation. Keyboard focus remains on stable content when Retry vanishes.
- Decision: extended ADR 0007. API contract, README, scope and plan updated only for
  actual behavior/current status; Stage 10's final clean-start gate is not claimed.

## Checks actually run

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (**298 tests /
  42 files**), `pnpm build` and diff checks passed. Existing sourcemap deprecation
  remains. Sixteen CRLF-only checkout artifacts were verified against Prettier and
  normalized without unrelated tracked content changes.
- Updated isolated database/API suites passed: exact totals, empty retained parent,
  unrelated rows unchanged, auth/origin/IDs/404, concurrent repeated deletion,
  rollback/safe errors and product-delete/order-cascade/reset locking races.
- Full isolated production Chromium session suite passed: both delete placements,
  keyboard/Cancel, locales/narrow modal, retained empty selected order, cross-tab/
  Overview refresh, stale missing product, 503/lost committed response with GET-only
  checking, and delayed GET/DELETE across navigation/logout. Existing SSR, query
  navigation, filters, dates/prices, sockets, reset and order-delete checks passed.
- All destructive suites used their own random schemas on hostname-validated
  loopback PostgreSQL. No public demo mutations. Local `.env` URL was passed only
  in process memory. Initial runtime attempts failed because Docker was stopped;
  all suites were rerun successfully after startup.
- Independent review reported no concrete defects; runtime evidence was confirmed
  separately by the parent. Existing generic Retry selectors were narrowed to
  warning panels because product trash buttons now also exist in table rows.
- Fresh local Docker app: `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets`
  and `pnpm test:health` passed. Product confirmation and desktop/narrow product/
  order screenshot artifacts were inspected; no Firefox/WebKit/AT claim.
- Evidence: `docs/acceptance.md#pre-stage-10-task-d-individual-product-deletion`.

## Next action and baseline

- Obtain publication/merge authorization for Task D. After its confirmed merge,
  Task E (order creation) is next, then F, then the deferred C chart defect.
  Do not start any of these or Stage 10 without a separate bounded request.
- Requirements: PR #21. A merged as `c69cc95` (PR #22); B as `79c33ee` (PR #23).
  Canonical scope/dependencies: `docs/implementation-plan/pre-stage-10-refinements.md`.
  Historical stage acceptance does not certify these expanded refinements.
- Hosted baseline: Render Free + Neon Free PostgreSQL 18, Frankfurt; provider Free/
  region and UptimeRobot Up/five-minute/email settings are user-reported, not a
  billing or email-delivery audit. Monitoring is DB-free; no availability guarantee.
  Stage 9 evidence remains in `docs/acceptance.md`.
- Preserve request-local SSR/Vuex, HttpOnly eight-hour JWT, exact independent prices/
  calendar dates and active-tab-only sockets. Hosted startup preparation remains
  opt-in/default-off (ADR 0009); never reset initialized data on normal startup.
- Local DB: localhost:5433, Compose db:5432. Ordinary shutdown:
  `docker compose down`, never `-v`. Public destructive testing needs a new explicit
  exception; past reset authorization was one-off, not continuing permission.
