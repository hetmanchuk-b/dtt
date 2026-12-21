# Development handoff

## Current state

**Stages 1–9 are verified and merged for the previous scope. Stage 10 has not
started. Pre-Stage-10 Task A is merged; Task B is implemented and verified locally,
not published/merged. Tasks C–F have not started.**

- Public application: <https://dzencode-tt.onrender.com>. Task B is not verified
  there; a local Docker rebuild is not a hosted deployment.
- Current branch: `codex/order-query-navigation`, based on updated main `c69cc95`
  (Task A squash merge, PR #22). Initial working tree was clean.
- User authorized Task B implementation, not its publication/merge or Task C.
- Local Docker app was rebuilt/recreated from Task B; localhost:3000 is running,
  database container/volume preserved. Reload the browser to see the local change.
- Communicate in Russian; docs are English. Keep hosting strictly Free and secrets
  in ignored `.env`, never in chat/tool output.

## Task B — Related-order navigation (verified locally)

- Products uses real, non-prefetched Nuxt links to `/orders?order=<id>`; native
  keyboard/new-tab navigation is preserved.
- The Orders URL is the selection source of truth. Open/switch/close push history;
  close preserves unrelated query parameters/hash. Back/Forward and reload recover
  selection. Invalid/repeated/out-of-range IDs are normalized away; authoritative
  missing/deleted orders clear only the selection with replace and show a notice.
- Initial selected details load through request-local AsyncData, using the existing
  authenticated API and allowlisted parser, then hydrate without a duplicate GET.
  The initial reader is bound to session context/invalidation and AsyncData abort;
  late responses from an old session cannot clear a newer session.
- Same-page selection changes reuse the ready Orders list via the same predicate
  in global navigation ownership and named inventory middleware. Cross-page and
  wake refresh/reconciliation rules remain unchanged.
- Anonymous shared URLs carry only a validated scalar ID through `/login?order=ID`.
  Login returns to the corresponding Orders URL; ordinary login defaults to plain
  Orders. No arbitrary return URL/external redirect. Explicit UI logout remains
  plain login; expiry can retain selected-order intent.
- No API/schema/dependency changes, new mutations, general editing, credentials
  in URLs, Web Storage auth data or domain socket broadcasts.
- Decision: `docs/adr/0010-query-based-order-selection.md`. Evidence:
  `docs/acceptance.md#pre-stage-10-task-b-related-order-navigation`.

## Checks actually run

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (**273 tests /
  40 files**), `pnpm build` and diff checks passed. Existing sourcemap deprecation
  warning remains. Fourteen CRLF-only checkout artifacts were verified against
  Prettier and normalized without unrelated tracked content changes.
- Full isolated production Chromium `test:session` passed against the final build:
  selected SSR isolation, native middle-click/keyboard links, query/hash/history,
  invalid/missing IDs, login intent and unsafe return parameters; selection still
  works with list API routed to 503 and zero list reads. Existing navigation,
  delayed detail/session/logout races, deletion/reset, locale, focus, scrolling,
  map/chart and Socket.io checks also passed.
- Browser suites used a random schema on validated loopback PostgreSQL, not the
  public demo. `.env` supplied the local URL only in process memory.
- Independent review found navigation-ownership and initial-reader session-race
  defects; both fixed with regression tests. Final review reported no blockers.
- `docker compose up --build -d --no-deps app` succeeded; no DB reset/recreation.
  Against this fresh local Docker app: `pnpm test:ssr`, `pnpm test:socket`,
  `pnpm test:secrets` and `pnpm test:health` all passed.
- No public destructive checks, provider changes or hosted Task B verification.

## Baseline and next action

- Task A merged as `c69cc95` (PR #22); requirements merged as `1b89815` (PR #21).
  The user's subsequent local Docker rebuild request was completed; stale Task A
  merge statements in earlier handoff/plan snapshots are superseded.
- Canonical remaining scope/dependencies:
  `docs/implementation-plan/pre-stage-10-refinements.md`. Next: obtain publication/
  merge authorization for Task B. After its confirmed merge, Task C (reproduce/fix
  Overview → Products chart stutter) is the suggested next separate bounded task.
  Do not start Task C or Stage 10 without authorization.
- Resolve/explicitly defer remaining follow-ups before the final README/clean-start
  gate. Historical Stage 9 evidence does not certify the expanded scope.
- Hosted baseline: Render Free + Neon Free PostgreSQL 18, Frankfurt; provider
  settings/Free status are user-reported, not billing-audited. Stage 9 evidence:
  `docs/acceptance.md#task-93-monitoring-and-head-health-compatibility`.
  UptimeRobot Up/five-minute/email settings are user-confirmed; email delivery and
  uninterrupted uptime are not guaranteed. Health does not query DB/count sockets.
- Preserve request-local Vuex/SSR, HttpOnly eight-hour JWT, exact independent
  USD/UAH prices/calendar dates and active-tab-only sockets. Hosted startup DB
  preparation remains opt-in/default-off (ADR 0009); do not reset initialized data.
- Local DB: localhost:5433, Compose db:5432. Ordinary shutdown:
  `docker compose down`, never `-v`. Destructive tests require isolated schemas;
  prior public-demo reset authorization was a one-off, not continuing permission.
