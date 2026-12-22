# Development handoff

## Current state

**Stages 1–9 and follow-ups A/B/D are verified and merged. Task E (order creation)
is implemented and verified locally on `codex/order-creation`. E is not
published/merged. F/C and Stage 10 have not started.**

- Task D is merged as `dbdd503` (PR #24). This session started from clean, fetched,
  up-to-date `main` at that commit; older handoff merge status was stale.
- User authorized Task E implementation only, not publication/merge or F/C.
  Remaining order: E → F → C → Stage 10; chart C remains explicitly deferred.
- Public app: <https://dzencode-tt.onrender.com>. No hosted E verification or
  public demo mutation. Local Docker availability is not a deployment claim.
- Local Docker app rebuilt/recreated on localhost:3000. Migration 003 applied
  explicitly without resetting data; existing PostgreSQL container/volume kept.
  Reload the browser to see the plus beside Orders.
- Communicate in Russian; docs are English. Keep hosting strictly Free and secrets
  in ignored `.env`, never printed or included in URLs.

## Task E — Order creation

- Plus beside Orders opens a native RU/EN/UK modal: required title, optional
  description and required calendar day defaulting to the browser's current local
  day. No time picker. A manually chosen day persists as UTC midnight unchanged.
- Protected POST `/api/orders` accepts only `{ title, description?, date }`, with
  no query keys/client ID/products. Trimmed title 1–255 and description 0–2000
  UTF-16 units; invalid types/NUL/unpaired surrogates/calendar days are rejected.
  Calendar range 0001–9999 includes low-year/leap-day handling. Existing session,
  origin/custom-header, bounded JSON, private no-store and safe-error rules remain.
- Migration 003 adds an order-ID sequence initialized above existing IDs and
  reserved baseline IDs 1–6. Reset never rewinds it; baseline is unchanged.
  Transactional insert/read returns 201 `{ order: <empty summary> }`, zero products
  and exact independent zero totals; existing reset table lock serializes writes.
- Confirmed success invalidates old list reads, adds the returned summary, opens
  `/orders?order=<id>` while retaining unrelated query/hash and refetches. Failed
  reads retain the acknowledged row and offer GET Retry, not another POST.
- Native required controls, labelled fields, pending focus/dismissal/duplicate
  guards. Query intent is revoked in global middleware before session awaits;
  same-page pending navigation disables the plus until matching completion.
  Query updates, route leave, session invalidation/disposal ignore late work.
- Lost/malformed/unexpected/5xx results remain uncertain. Check invalidates older
  reads and GETs the current list only; cannot identify the created row or prove
  the old POST finished. Create stays disabled until separate close/reopen.
  No automatic retry/idempotency service, domain socket events or general editing.
- Extended ADR 0007, API guide, README/scope/plan updated for actual behavior.
  Modern Web Guidance informed native dialog/forms/focus/validation/scrolling.

## Checks actually run

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (**374 tests /
  45 files**), `pnpm build` and diff checks passed. Existing sourcemap deprecation
  remains.
- Parent independently reran full isolated database/API suites successfully:
  migration from legacy IDs, concurrent creation, low-year/leap/calendar dates,
  Unicode/text/body/query/auth/origin limits, exact empty summaries, monotonic IDs
  across reset/reconnect, rollback and existing deletion/reset/session/socket tests.
- Final full isolated production Chromium suite passed: keyboard/Cancel/locales/
  narrow form, required/title/date/description, exact empty summary, low-year/leap
  dates, selected URL/history/reload/shared login, cross-tab wake/navigation,
  pending Escape/duplicate guards, failed post-success GET with retained row/URL,
  uncertain 503/lost/malformed responses with GET-only checks, delayed POST/check
  across query/route/logout and pending session-validation navigation. Existing
  SSR/socket/reset/deletion regressions passed under strict browser diagnostics.
- Independent review found no concrete production defects; browser assertion DTO
  fixed to include `description`, pending Escape/post-success read gaps covered.
  Follow-up review accepted the early query-intent guard. Parent inspected final
  runtime evidence and desktop/narrow form artifacts (including long UK fields).
  Earlier runs failed on the old title-margin selector, assertions needing native
  focus/detail-recovery waits and an accidental rebuild during the run; the final
  complete suite used a frozen build and passed.
- Local Docker build and migration passed; `pnpm test:ssr`, `pnpm test:socket`,
  `pnpm test:secrets`, `pnpm test:health` passed against that fresh local app.
- Destructive checks use random schemas on hostname-validated loopback PostgreSQL;
  `.env` URL stays only in process memory. No public demo reset/mutations or volume
  deletion. Seventeen CRLF-only checkout artifacts were verified against Prettier
  and normalized without unrelated tracked content changes.

## Next action and baseline

- Request separate Task E publication/merge authorization. Do not start F/C or
  Stage 10 without a separate bounded request. Acceptance evidence:
  `docs/acceptance.md#pre-stage-10-task-e-order-creation`.
- Requirements: PR #21. A merged as `c69cc95` (#22), B as `79c33ee` (#23), D as
  `dbdd503` (#24). Canonical scope/dependencies:
  `docs/implementation-plan/pre-stage-10-refinements.md`.
- Preserve request-local SSR/Vuex, HttpOnly eight-hour JWT, exact independent prices/
  calendar dates and active-tab-only sockets. Hosted startup preparation remains
  opt-in/default-off (ADR 0009); never reset initialized data on normal startup.
- Hosted baseline: Render Free + Neon Free PostgreSQL 18, Frankfurt; provider Free/
  region and UptimeRobot Up/five-minute/email settings are user-reported, not a
  billing/email-delivery audit. Monitoring is DB-free; no availability guarantee.
- Local DB: localhost:5433, Compose db:5432. Ordinary shutdown:
  `docker compose down`, never `-v`. Public destructive testing needs a new explicit
  exception; past reset authorization was one-off, not continuing permission.
