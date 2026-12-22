# Development handoff

## Current state

**Stages 1–9 and follow-ups A/B/D/E are verified and merged. Task F (product
creation in an opened order) is implemented and verified locally on
`codex/product-creation`. F is not published/merged.
Task C and Stage 10 have not started.**

- E is merged as `40359e9` (PR #25). This task started from clean, fetched,
  up-to-date main at that commit; prior handoff merge status was stale.
- User authorized F implementation, not publication/merge or C/Stage 10.
  Remaining order: F → C → Stage 10; C remains explicitly deferred until after F.
- Public app: <https://dzencode-tt.onrender.com>. No hosted F verification or public
  demo mutations. Local build/container checks are not deployment claims.
- Communicate in Russian; docs are English. Keep hosting strictly Free; secrets
  stay in ignored `.env`, never printed or included in URLs.

## Task F — Product creation

- Add product in opened-order details opens a native RU/EN/UK modal with a fixed
  parent, required title/type/serial/condition/warranty dates/USD/UAH prices.
  New defaults to 1; type, serial, dates and prices start empty. No uploads, new
  types, reassignment or editing. Existing types remain available even when empty.
- Protected POST `/api/orders/:id/products` accepts exactly
  `{ title, type, serialNumber, isNew, guarantee: { start, end }, price: { USD, UAH } }`.
  Title trimmed 1–255 UTF-16 units, serial numeric integer 0–2147483647, condition
  numeric 0/1. Real calendar days years 0001–9999; warranty end >= start.
  Prices are independent decimal strings with a dot/up to two fractional digits,
  nonnegative and bounded by PostgreSQL bigint minor units (92233720368547758.07).
  No floating-point conversion. Existing auth/origin/header/no-store/safe errors.
- Migration 004 adds product sequence IDs above existing/reserved baseline 1–20;
  reset never rewinds them. Parent-first table/row locks and one transaction
  serialize creation against deletion/cascade/reset; 404 for missing parent.
  Server owns standard placeholder, empty specification, USD default and timestamp.
  201 returns `{ product, order: <full authoritative detail> }`.
- Acknowledged success cancels old list/detail reads, publishes summary/full detail
  immediately and stays at the same selected-order URL. Failed follow-up reads
  retain acknowledged contents with explicit GET Retry until a successful detail
  read. Other tabs/Products/Overview refresh on navigation/wake, not domain sockets.
- E's early query-navigation guard now revokes both forms before session awaits;
  no reopening while a matching navigation is pending. Late query/route/session/
  disposal responses cannot restore intent. Pending duplicate/Escape/Cancel guards.
- Lost/malformed/unexpected/5xx outcomes stay uncertain. Fresh current-data checks
  use GET only, never infer identity/completion or unlock creation. Separate
  close/reopen is required for another attempt; no automatic POST retry.
- Low warranty years now render through ISO UTC parsing rather than Date.UTC's
  1900 offset for years 0–99. No chart C investigation or other feature expansion.
- ADR 0007/API/README/scope/plan updated. Modern Web Guidance informed native
  forms/dialog/focus/validation/scroll containment.
- Same-branch presentation follow-up: user's changes committed separately as
  `2ba3c15` (Orders heading gap 0.5rem, shorter serial hint, removed price hints).
  Preserved these choices and removed dangling price aria-describedby references.
  Products now has a dedicated localized Condition column with New/Used badges,
  rather than badges under the product title. No data/auth/schema changes.

## Checks actually run

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (534 tests /
  49 files), `pnpm build` and diff checks passed. Existing sourcemap deprecation
  remains.
- Parent independently reran full isolated DB/API suites successfully: strict
  validation/exact money/calendar bounds/generated IDs, full authoritative snapshots,
  zero/low warranty years, empty-inventory types, monotonic IDs/reset/reconnect,
  rollback, parent-first creation/deletion/cascade/reset races and existing
  session/socket/API regressions.
- Independent review found a P2 detail Retry focus bug when preserve loading
  removes the warning without changing ready status. Fixed the watcher and focused
  workspace regression; reviewer accepted the fix. Parent also reproduced/repaired
  missing-parent 404 focus loss, with unit coverage and a passing non-mutating
  mocked-404 check against the final local Docker build. Browser scenarios assert
  keyboard focus for both. Remaining independent production review clean.
- Full isolated production Chromium session suite passed against the frozen final
  host build: required/invalid inputs and defaults, New/Used, exact independent
  fractional/zero/max prices, low warranty years, existing/new empty parents,
  fixed URL/ownership, unrelated rows, Products/Overview/other-tab navigation/wake,
  keyboard/Cancel/locales/narrow form, pending/duplicate/Escape guards, genuine
  stale-parent 404, failed list/detail reads with acknowledged contents/GET Retry,
  uncertain 503/lost/malformed full refs, late POST/check across query/route/logout
  and delayed session validation. Existing SSR/socket/reset/E/deletion checks passed
  with strict browser diagnostics. Parent inspected final evidence/artifacts.
- Earlier attempts needed deterministic old E dialog-close/form-disposal waits,
  native keyboard focus, disabled blank-select and warning-free invalid-date
  injection harness fixes. No cases were skipped or public demo data changed.
- All destructive checks use random schemas on loopback-validated local PostgreSQL,
  with `.env` URL passed only in process memory. No public mutation/volume deletion.
- Final local Docker F app rebuilt/recreated at localhost:3000, migration 004
  explicitly applied without reset; subsequent migration rerun was a no-op.
  Fresh `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets`, `pnpm test:health`
  passed. Parent inspected desktop/narrow form top/footer screenshots; local
  capture sent no creation POST. Existing DB/container/volume preserved.
- Eleven CRLF-only checkout artifacts were verified against Prettier and normalized
  without unrelated tracked content changes.
- Same-branch follow-up gates passed: lint/format/typecheck, all 534 tests/build,
  full isolated production Chromium session suite with seven semantic Products
  headers/condition cells in RU/EN/UK and updated 8px Orders gap assertions.
  Desktop/narrow Products artifacts inspected. Local Docker rebuilt; health/SSR/
  secrets checks passed without resetting data. New table scrolling remains intact.

## Next action and baseline

- Await the user's local UI review of the same-branch follow-up, then request
  separate F publication/merge authorization. Evidence:
  `docs/acceptance.md#pre-stage-10-task-f-product-creation`.
  Do not start C or Stage 10 without a separate bounded request.
- Requirements: PR #21. A `c69cc95` (#22), B `79c33ee` (#23), D `dbdd503` (#24),
  E `40359e9` (#25). Canonical scope/dependencies:
  `docs/implementation-plan/pre-stage-10-refinements.md`.
- Preserve request-local SSR/Vuex, HttpOnly eight-hour JWT, exact independent prices/
  calendar dates and active-tab-only sockets. Hosted startup preparation remains
  opt-in/default-off (ADR 0009); never reset initialized data on normal startup.
- Hosted baseline: Render Free + Neon Free PostgreSQL 18, Frankfurt; provider Free/
  region and UptimeRobot Up/five-minute/email settings are user-reported, not a
  billing/email audit. Monitoring is DB-free; no availability guarantee.
- Local DB localhost:5433; Compose db:5432. Ordinary shutdown `docker compose down`,
  never `-v`. Public destructive checks require a new explicit exception; previous
  reset authorization was one-off, not continuing permission.
