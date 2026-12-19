# Stage 8 — Quality checks and acceptance evidence

Status: **Completed locally**, including the agreed coverage additions and a fresh
full quality gate, on `codex/stage-08-coverage-audit` (base `main` `4cfd549`).
Publication/squash merge is user-authorized;
[PR #14](https://github.com/hetmanchuk-b/dtt/pull/14) is the merge-status source.
Browser coverage remains
Chromium desktop/390px with existing keyboard/focus/reduced-motion checks.
See [gate evidence](../acceptance.md#stage-8-quality-gate) and the preceding
[audit and agreed criteria](../acceptance.md#stage-8-coverage-audit-and-agreed-criteria).
Stages 9–10 and public deployment have not started.

Develop unit tests alongside the relevant stages; this stage consolidates checks
and closes gaps rather than postponing all testing until the end.

## Work

- Unit-test exact money representation, product filtering, localized error mapping
  and date/locale behavior with deterministic fixtures. Verify actual exact
  independent currency aggregation and empty-order totals against isolated
  PostgreSQL, where the production aggregation runs.
- Test Vuex mutations, asynchronous controllers and selected components through
  meaningful observable behavior: error recovery, deletion confirmation/cancellation
  and preference restoration. Do not introduce actions or duplicate JavaScript
  aggregation solely to match test terminology.
- Verify server authentication, JWT expiration, cascading deletion, atomic reset
  and stale-order handling with focused checks against isolated test data.
- Verify concurrent SSR requests for isolation and inspect initial HTML for real
  inventory content. Do not treat an empty SSR shell as satisfying SSR.
- Perform a focused browser smoke pass for login, locale switch, list/detail,
  filtering, delete/cancel, reset, multi-tab count/logout and reconnect.
- Keep the existing Chromium desktop/390px browser baseline, keyboard/focus and
  reduced-motion checks. Do not add Firefox/WebKit, screen-reader or extra
  narrow/zoom passes as part of this stage; document these coverage limits.
- Inspect desktop and narrow layouts, long/empty data, keyboard interactions,
  reduced motion, error states and browser console warnings/errors. Unexpected
  `console.warn`/`console.error` must fail the gate alongside existing runtime/
  hydration checks. Allow only specifically identified expected diagnostics within
  the individual fault-injection scenario that produces them; do not globally
  suppress warnings or errors.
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
