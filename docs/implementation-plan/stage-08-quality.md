# Stage 8 — Quality checks and acceptance evidence

Status: Coverage audit performed against `main` `4cfd549`; implementation and
final gate are pending user decisions. The audit did not rerun application suites
or establish product defects. Existing coverage, proposed proof gaps and open
browser/console/plan-wording questions are recorded in
[acceptance evidence](../acceptance.md#stage-8-coverage-audit-decisions-pending).
The work list below has not been redefined; do not treat audit proposals as
approved scope changes or stage completion.

Develop unit tests alongside the relevant stages; this stage consolidates checks
and closes gaps rather than postponing all testing until the end.

## Work

- Unit-test exact currency aggregation, empty orders, product filtering, localized
  error mapping and date/locale behavior with deterministic fixtures.
- Test Vuex actions and selected components through meaningful observable behavior:
  error recovery, deletion confirmation/cancellation and preference restoration.
- Verify server authentication, JWT expiration, cascading deletion, atomic reset
  and stale-order handling with focused checks against isolated test data.
- Verify concurrent SSR requests for isolation and inspect initial HTML for real
  inventory content. Do not treat an empty SSR shell as satisfying SSR.
- Perform a focused browser smoke pass for login, locale switch, list/detail,
  filtering, delete/cancel, reset, multi-tab count/logout and reconnect.
- Inspect desktop and narrow layouts, long/empty data, keyboard interactions,
  reduced motion, error states and browser console warnings.
- Verify lazy chunks and absence of map/chart loading on unrelated routes.
- Run lint, formatting checks, type checks, unit tests and the production build.
- Record reproducible commands and acceptance results in `docs/acceptance.md`.
  Avoid building a broad integration/functional testing framework outside the
  agreed Junior+ scope; focused risk checks are still required.

## Ready when

- Required checks pass and every agreed behavior has concrete acceptance evidence.
- There are no unresolved correctness or configuration failures hidden by disabled
  checks or undocumented workarounds.
- Remaining external-service limitations are documented accurately.

[Back to plan index](index.md).
