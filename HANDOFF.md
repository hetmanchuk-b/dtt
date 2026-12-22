# Development handoff

## Current state

**Stages 1–9, follow-ups A/B/D/E/F, string serials (`d142baf`, PR #27), and
Stage 10 documentation/handoff are complete. Task C is canceled by explicit user
decision. Stage 10 is published on `docs/stage-10-readme-handoff` without merge.**

- User explicitly requested leaving C's chart transition behavior as is: no
  investigation or fix. Do not count C as implemented or keep it as pending work.
- Current bounded task rewrote `README.md`, added Russian companion
  `docs/README.ru.md`, clarified clean-start setup instructions, added the
  verified repository URL and concise Git workflow, and updated Stage 10 statuses
  in `docs/implementation-plan/stage-10-handoff.md`, `docs/implementation-plan/index.md`,
  `docs/acceptance.md` and `HANDOFF.md`. No application code changes.
- Clean-start verification following the README was confirmed by the user.
  Public Render deployment check (<https://dzencode-tt.onrender.com>) is left to
  the user; no hosted mutations or claims of hosted verification of the latest
  changes were made.
- Communicate in Russian; docs are English (with `docs/README.ru.md` as an explicit
  user-requested Russian companion). Keep hosting strictly Free; ignored
  `.env`/credentials/signing secrets must never be printed or put in URLs.

## String serial identifiers

- New migration 005 converts `products.serial_number` from integer to text via
  `::text`, preserving current values/rows/IDs/ownership/prices/sequences. Old
  migrations remain unchanged. Seed/reset serials have the same visible values,
  now represented as strings; no dataset expansion or reset of initialized data.
- API input/output, detail types/parsers, creation acknowledgement matching and
  form submission use strings, never Number. Numeric JSON values are rejected.
  Required nonempty text, trim surrounding whitespace, preserve case/interior
  text/letters/hyphens/leading zeroes/long numeric identifiers. Application limit
  is 1–255 UTF-16 units; NUL/unpaired surrogates are rejected.
- A review found SQL length(text) initially counted Unicode code points rather
  than UTF-16 units. Fixed the new migration check to add astral-point counts;
  direct SQL regression accepts 127 emoji plus ASCII and rejects 128 emoji.
  Reviewer accepted the fix; no remaining concrete findings.
- Native text input has no numeric pattern/inputmode/coercion, with identifier
  autocorrect/capitalization disabled and RU/EN/UK hints/errors updated. Long
  serials wrap in order details. Existing exact money/calendar/auth/refresh/
  uncertain-result contracts and dedicated Condition column remain unchanged.
- README/API/scope/plan/ADR 0007 updated for the new contract and F's merge status.
  Modern Web Guidance informed identifier input behavior, without new dependencies.

## Current documentation task

- Updated the plan index and pre-Stage-10 follow-up plan: C is canceled, PR #27
  is merged, and Stage 10 is next. Historical chart symptom text remains context,
  not an outstanding requirement. No claim of a chart fix or hosted verification.
- Validation: documentation formatting and `git diff --check` passed. Application
  tests/build were not rerun for these documentation-only changes.

## String-serial checks actually run (prior task)

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (571 tests /
  49 files), `pnpm build` and diff gates passed. Existing sourcemap deprecation
  remains.
- Parent reran full isolated database suite after the Unicode constraint fix:
  migration from actual 004 integer schema preserves all rows/relations/prices/
  IDs/sequences; concurrent/rerun migration is safe. String API DTOs, strict
  validation, boundary Unicode, seed/reset, exact money, calendar and prior
  create/delete/cascade/reset concurrency regressions passed.
- Parent full isolated production API suite passed: strict string JSON, text
  round trips across POST/list/GET/detail/restart/reset, empty/wrong types/Unicode/
  bounds, plus existing auth/origin/no-store/rollback/concurrency regressions.
- Full isolated production Chromium suite passed on the frozen final host build:
  text input semantics, invalid forms, exact letters/hyphens/leading zeroes, long
  numeric strings beyond JS/PG integer limits, zero string, Cyrillic text and a
  255-unit serial through SQL/API/SSR/reload/details. Existing F/E/delete/reset/
  query/session/localization/focus/socket tests passed under strict diagnostics.
  Inspected narrow long-serial screenshot; no horizontal page overflow.
- Local Docker app rebuilt at localhost:3000 and migration 005 applied explicitly
  without reset; fresh SSR/socket/secrets/health checks passed. Reload browser for
  the string input. Existing database/container/volume preserved.
- Thirteen CRLF-only checkout artifacts were verified against Prettier and
  normalized without unrelated tracked content changes.
- Destructive tests use random disposable schemas on hostname-validated loopback
  PostgreSQL. Connection URL is passed only in process memory. No public mutation,
  schema reset of normal data or volume deletion is authorized.

## Next action and baseline

- Publication/merge is authorized for this documentation task. Confirm the merged
  remote revision and clean up the task branch after successful merge.
  Next implementation task: Stage 10 README/handoff and isolated clean-start
  verification, on separate request. C is canceled and does not block it.
  String-serial evidence: `docs/acceptance.md#string-serial-identifiers-follow-up`.
- Requirements PR #21; A `c69cc95` (#22), B `79c33ee` (#23), D `dbdd503` (#24),
  E `40359e9` (#25), F `d938eda` (#26). Canonical dependencies:
  `docs/implementation-plan/pre-stage-10-refinements.md`.
- Preserve request-local SSR/Vuex, HttpOnly eight-hour JWT, independent exact prices/
  calendar days and active-tab-only sockets. Hosted startup preparation remains
  opt-in/default-off (ADR 0009); never reset initialized data at normal startup.
- Render Free + Neon Free PostgreSQL 18, Frankfurt; provider Free/region and
  UptimeRobot Up/five-minute/email settings are user-reported, not billing/email
  audits. Health is DB-free; no availability guarantee.
- Local DB localhost:5433, Compose db:5432. Ordinary shutdown `docker compose down`,
  never `-v`. Public destructive checks require a new explicit exception.
