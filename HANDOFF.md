# Development handoff

## Current state

**Stages 1–9 and follow-ups A/B/D/E/F are verified and merged. The user-requested
string-serial follow-up is implemented and verified locally on
`codex/string-serial-numbers`. Not published/merged.
Task C and Stage 10 have not started.**

- F and its presentation follow-up merged as `d938eda` (PR #26). Started this
  bounded task from clean, fetched, up-to-date main at that commit.
- User authorized converting serial identifiers to strings only, not publication/
  merge or C/Stage 10. No general editing or chart investigation is included.
- Public app: <https://dzencode-tt.onrender.com>. No hosted verification or public
  demo mutations. Local build/container checks are not deployment claims.
- Communicate in Russian; docs are English. Keep hosting strictly Free; ignored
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

## Checks actually run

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

- Await user review/publication and merge authorization for this bounded task.
  Evidence: `docs/acceptance.md#string-serial-identifiers-follow-up`.
  C and Stage 10 need separate requests.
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
