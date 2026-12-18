# Development handoff

## Current state

**Stages 1–4 and Task 5.1 are complete locally. Stage 5 is not complete.**
Tasks 5.2–5.3 and deployment have not started. Communicate in Russian; docs are
English. Do not start Task 5.2 without a new user request.

Task 5.1 implementation commit: `d7207d3`, published on
`codex/feat-order-details`. Stage 5 planning was preserved in commit `f02e28e`.
The user authorized merging this task into main; this documentation update
prepares that PR merge. Confirm its outcome from Git/main history before starting
the next task. Inspect `git status --short` and preserve existing work.
Task scope/status: `docs/implementation-plan.md`; actual evidence:
`docs/acceptance.md#task-51`.

## Task 5.1 implementation and paths

- `app/pages/orders.vue` now hosts `OrdersWorkspace.vue`; route leave explicitly
  clears/aborts selected details. `OrderList.vue`, `OrderDates.vue`,
  `OrderDetails.vue` provide the scoped Bootstrap-based list/panel presentation.
- Real counts, titles, independent exact USD/UAH totals, two localized creation
  dates of the same UTC instant. `app/i18n/dates.ts` adds compact numeric dates;
  `useAppI18n.ts` exposes them. Warranty dates retain calendar-only semantics.
- `app/inventory/order-detail.ts`: local controller/state, public response parser,
  target ID/count/unique product/ownership checks and numeric serial numbers.
  Reuses existing list render parsers; raw envelopes/errors never enter state.
  The store still holds one list resource at a time, not selected detail products.
- Details use the existing GET endpoint, request deadline, session invalidation
  and abort/revision guards. Old responses cannot survive switch/close/route leave/
  unmount/logout. 503/transport errors offer retry without losing the list;
  detail 404 closes selection, notifies and reloads Orders; 401 clears auth.
- Existing inventory refresh revalidates the selected detail without additional
  focus/visibility listeners. Its temporary idle/null-resource state must retain
  selection intent, not clear it; successful list data reloads the selected order
  or clears a missing selection. Pending list loads clear old detail products.
- Native keyboard selection, labelled close and panel Escape; opening focuses the
  panel heading, closing returns focus to the selected row or Orders heading.
  Retry/background refresh repairs focus before removing a focused Retry button.
  The panel is non-modal, with normal keyboard navigation and no focus trap.
- Desktop panel sits beside a reduced list; narrow panel stacks below it.
  RU/EN/UK messages/dates update reactively. Reduced list retains visible titles/
  totals; actual types replace unsupported availability labels. Product images use
  the bundled local placeholder. Deliberate screenshot differences: README.
- No delete buttons until Task 5.3, no Products filter/table work, no chart/map/
  reset/counter or excluded controls. No backend/dependency/lockfile changes.

## Checks actually run for Task 5.1 (2026-12-18)

- Frozen-lockfile install, lint (final no warnings), format:check, typecheck,
  **74 tests / seventeen files** and production build passed.
  Node 26.15.0 / pnpm 12.29.0.
- New parser/controller/component regressions cover ownership, malformed data,
  exact prices, date formats, races/abort/disposal, 404/401/503, retries, selection
  refresh and keyboard focus. Independent review's Retry-focus defect was fixed
  and covered; read-only follow-up found no remaining concrete defects.
- Full isolated Chromium session/inventory/preferences script passed with
  `scripts/check-orders.mjs` included. New coverage: desktop/narrow layout,
  ownership/exact data, empty order, RU/EN/UK, west-of-UTC dates, reduced motion,
  keyboard/focus, detail failure/retry/404, wake revalidation/missing selection,
  delayed switch/close/navigation/logout responses. No runtime/hydration errors.
  Desktop screenshots were inspected against references 1–2; generated PNGs live
  in the OS temp directory, not in Git. Initial ambiguous status locator fixed.
- Isolated database/API checks passed again (random schemas/processes cleaned up).
  Invoked the three integration scripts through `node --env-file=.env
--input-type=module`, setting TEST_DATABASE_URL from the local DATABASE_URL in
  memory; no secrets printed. Normal inventory was not reset/deleted by checks.
- Docker rebuilt/restarted with frozen installs; production test:ssr (30 mixed
  authenticated/anonymous locale requests), test:socket and test:secrets passed.
  Documentation formatting and diff checks passed. Evidence: acceptance link above.

## Existing contracts to preserve

- Request-local Vuex session/inventory/preferences and explicit SSR hydration;
  authenticated Orders/Products render real data, Overview shows count only.
  Inventory controller abort/revision guards clear stale data on invalidation;
  wake refresh respects pending destination rather than old router path.
- JWT stays in HttpOnly cookie, validated server-side, eight hours/no renewal.
  Web Storage stores preferences/non-sensitive notices only. Web Locks coordinate
  initial cookieless login. Missing/denied locks block new login, not logout;
  occupied-lock timeouts are not bypassed. Broadcast/storage/poll/wake propagate
  session changes; deadlines remain explicit. Decisions: ADRs 0004–0006.
- SSR locale uses validated cookie or Russian; unchanged hydration, then valid
  localStorage locale wins after mount and repairs cookie/storage mirrors.
  Product-type preference allows only all/Monitors/Laptops/Keyboards; control is
  Task 5.2. Missing/invalid/denied storage is safe; logout preserves preferences.
  No live cross-tab preference synchronization. Login noscript stays text-only.
- PostgreSQL authoritative, exact independent prices, ownership `product.order`,
  transactional cascade, atomic reset, persistent browser-scoped JWT families.
  Mutations require trusted Origin and X-Inventory-Request. See `docs/api.md`.
- Single production HTTP server: `runtime/server.mjs` attaches Nitro/Socket.io.
  No domain updates through sockets. Health does not access DB or open sockets.

## Local setup, limits and next action

Compose is running at http://localhost:3000/login; host PG localhost:5433,
internal db:5432. Normal six-order/twenty-product data and volume preserved.
Startup never migrates/seeds or overwrites data. Ordinary shutdown:
`docker compose down` without `-v`. Secrets stay only in ignored `.env`.

Task 5.1 is verified locally, not deployed. Publishing/merging this task is
user-authorized; begin the next independent task from updated main after the
confirmed merge. Next implementation task is **5.2: Products table
and persisted type filter**; 5.3 owns deletion, confirmation and refresh consistency.
Later stages own active tabs and Overview chart/map/reset UI.

- Chromium/local HTTP evidence only: no Firefox/WebKit, screen-reader testing,
  public HTTPS or free-host deployment. Existing css.devSourcemap deprecation
  remains. Secret scan checks exact configured values only.
- Hosting must remain strictly free. Assignment transcription, reference app.js
  and screenshots are versioned. The PDF was removed after transcription.
- Submission also requires a short video demonstrating the deployed app (original
  assignment page 3); do not forget it during final deployment/handoff planning.
