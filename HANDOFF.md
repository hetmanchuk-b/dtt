# Development handoff

## Current state

**Stages 1–4 and Tasks 5.1–5.2 are complete locally. Stage 5 is not complete.**
Task 5.3 and deployment have not started. Communicate in Russian; docs are English.
Do not start Task 5.3 without a new user request.

Task 5.1 is confirmed merged into main as `c75b6ff` (PR #2); its task branches were
removed after merge. Task 5.2 implementation is commit `ddb6810` on
`codex/feat-products-filter`, based on that updated main. The user authorized its
merge into main; this handoff update prepares that PR merge. Confirm the outcome
from Git/main history before starting the next task. Inspect `git status --short`
and preserve existing work. Task scope/status:
`docs/implementation-plan.md`; evidence: `docs/acceptance.md#task-52`.

## Task 5.2 implementation and paths

- `app/pages/products.vue` now hosts `ProductsWorkspace.vue` and `ProductTable.vue`.
  The table has a caption, visible column headers, product-title row headers,
  type, warranty boundaries, independent exact USD/UAH price strings and related
  order title. Domain titles/types remain unchanged; local decorative placeholder
  images have fixed dimensions. Warranty formatting retains calendar semantics.
- The table's labelled/described focusable region uses native horizontal/vertical
  scrolling with sticky column headers, no whole-page overflow and no separate
  mobile card design. Long titles wrap. If refresh removes the focused scroll
  region, focus moves to the stable filter selector before DOM removal.
- `app/inventory/product-filter.ts` derives available types from the full successful
  inventory and filters locally without mutating Vuex data or sending API requests.
  The native selector uses `$preferences.setProductType`; total/shown counts are
  labelled and empty/no-matching messages are distinct. No direct storage access.
- An absent validated saved type falls back to `all` and persists best-effort only
  after a successful full product load. Null/pending/error/non-product resources
  never prove absence. A cleared store during wake/logout must not reset a saved
  preference. Restored data regenerates options from its full contents.
- SSR always shows `all`. `app/plugins/preferences.ts` needed a lifecycle fix:
  root `app:mounted` can precede a suspended page's hydration. It now restores
  preferences at mount only if hydration is finished; otherwise it registers one
  `app:suspense:resolve` callback. This prevents saved filters changing SSR rows
  mid-hydration. ADR 0006 and direct-Products browser regressions record the fix.
- No specification filter, product deletion, create/edit controls, sorting,
  group/user/status fields, chart/map/reset/counter or domain sockets were added.
  No backend/API/dependency/lockfile changes. README documents screenshot exclusions.

## Checks actually run for Task 5.2 (2026-12-18)

- Frozen-lockfile install, lint (no warnings), format:check, typecheck,
  **84 tests / eighteen files** and production build passed.
  Node 26.15.0 / pnpm 12.29.0.
- New pure/component tests cover filtering, counts/options, unchanged inventory,
  exact prices/calendar dates, semantic table labels, fallback timing, initial
  saved-but-absent type, storage failures, logout retention and focus repair.
  Independent review/follow-up found no concrete defects; its coverage note was
  addressed with the initial-absent-type regression.
- Full isolated Chromium session/inventory/Orders/preferences suite passed with
  `scripts/check-products.mjs` included: initial SSR `all` then saved filter,
  all types/counts/ownership/prices without filter-only requests, RU/EN/UK dates
  west of UTC, narrow native keyboard scrolling/focus/reduced motion, error/retry,
  pending preference retention, successful missing-type/empty repair, restored
  options, reload/logout/login and invalid/missing/denied storage. Final run has
  no runtime/hydration errors. Updated the old title-invariance test to semantic
  title spans so it no longer silently tests an empty h2 selection.
- Initial browser runs exposed the real hydration ordering bug and two harness
  issues (route-announcer status selector, interacting before handlers mounted).
  Fixed those and reran successfully. Desktop/narrow screenshots were inspected
  against reference 3; generated PNGs live in OS temp, not Git.
- The local ignored environment was loaded without printing credentials; integration
  scripts set TEST_DATABASE_URL from the local DATABASE_URL in memory via Node.
  Isolated database/API scripts also passed; random schemas/processes cleaned up.
  No destructive checks used normal inventory or a public demo.
- Docker rebuilt/restarted with frozen installs and its volume preserved.
  Production test:ssr (30 mixed locale/auth/anonymous requests), test:socket and
  test:secrets passed. Documentation formatting/diff checks passed. No deployment
  is claimed. Full commands/limits: acceptance evidence linked above.

## Existing contracts to preserve

- Request-local Vuex session/inventory/preferences and explicit SSR hydration;
  Orders/Products render actual inventory; Overview currently shows count only.
  The store holds one list resource at a time. Inventory abort/revision guards
  discard stale results; wake refresh respects the pending route destination.
- Task 5.1: OrdersWorkspace/OrderList/OrderDates/OrderDetails, local selected-detail
  controller/parser in `app/inventory/order-detail.ts`. It validates target/count/
  uniqueness/ownership, aborts stale work, handles 404 by closing/refetching and
  401 by session invalidation. Detail failure preserves the list. Retain selected
  intent through the list loader's temporary null/idle state; revalidate on ready.
  Native selection/close/Escape and Retry focus repair remain covered.
- JWT stays HttpOnly, validated server-side, eight hours/no renewal. Storage stores
  preferences/non-sensitive notices only. Web Locks coordinate cookieless login;
  denied/missing locking blocks new login, not logout, while occupied-lock timeouts
  are not bypassed. Broadcast/storage/poll/wake propagate session changes. Existing
  request deadlines remain explicit. Session decisions: ADRs 0004–0006.
- SSR locale uses validated cookie or Russian. Only after root mount AND route
  hydration can localStorage locale win and repair cookie/storage mirrors.
  Preferences allow ru/en/uk and all/Monitors/Laptops/Keyboards; unavailable storage
  is safe, logout preserves preferences, no live cross-tab preference sync.
  Login noscript stays text-only.
- PostgreSQL authoritative; exact independent money, ownership `product.order`,
  transactional cascade/reset and durable JWT families. Mutations require trusted
  Origin and X-Inventory-Request; contracts: `docs/api.md`.
- Single production HTTP server: `runtime/server.mjs` attaches Nitro/Socket.io.
  Socket role is active tabs only; health does not access DB or establish sockets.

## Local setup, limits and next action

Compose is running at http://localhost:3000/login; host PG localhost:5433,
internal db:5432. Normal six-order/twenty-product data and volume preserved.
Startup never migrates/seeds or overwrites data. Ordinary shutdown:
`docker compose down` without `-v`. Secrets stay only in ignored `.env`.

Task 5.2 is verified locally, not deployed. Publishing/merging this task is
user-authorized; start the next task from updated main after confirmed merge.
Next implementation task is **5.3: order deletion with confirmation and refresh
consistency**, then the Stage 5 gate. Later stages own active tabs and Overview
chart/map/reset UI. Do not add domain-data Socket.io updates.

- Chromium/local HTTP evidence only: no Firefox/WebKit, real screen-reader tests,
  public HTTPS or hosting checks. Existing css.devSourcemap deprecation remains;
  secret scan checks exact configured values only. Hosting must stay strictly free.
- Assignment transcription, reference app.js and screenshots are versioned. PDF
  removed after transcription. Submission also requires a short video demonstrating
  the deployed app (original assignment page 3); retain this final deliverable.
