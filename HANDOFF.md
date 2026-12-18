# Development handoff

## Current state

Stages 1–3 are completed locally. Stage 4 is in progress: **Tasks 4.1–4.2 are
complete locally; Task 4.3 has not started**. Deployment remains pending.

Latest existing commit: Task 4.1 `a79d9c0`. Task 4.2 changes are currently
uncommitted. Inspect Git status/history before editing and preserve user work.
Read `AGENTS.md`, scope and only the relevant plan task. Communicate in Russian;
docs are English. Do not start Task 4.3 without a new user request.

## Implemented Task 4.2 and important paths

- `app/layouts/authenticated.vue`, `TopMenu.vue`, `AppNavigation.vue`: authenticated
  shell, logout, only Orders/Products/Overview links, current-page indication,
  skip link and a narrow-screen disclosure. Bootstrap plus scoped styles; no
  excluded search/settings/groups/users/create/delete-product controls.
- All three protected pages use session then inventory middleware. Orders and
  Products render real read-only inventory in SSR HTML. Overview shows a product
  count only. Root redirects to Orders/Login; old locale proof/delay are removed.
- `app/inventory/state.ts`: public render-field types, allowlisted parsing, exact
  decimal money strings and unchanged warranty calendar dates. `product.order`
  remains authoritative. No raw API envelope or error diagnostics enter state.
- `app/inventory/controller.ts`: request abort/revisions, clearing before loads and
  on failures, empty results, session invalidation, safe retry and disposal. A data
  API 401 invalidates session via `$session.unauthenticated()`; 503 retains session
  but clears inventory. Old responses cannot restore data after logout/navigation.
- `app/plugins/inventory.ts`, `app/middleware/inventory.ts`: request-aware SSR API
  forwarding, eight-second deadline reused from session, no duplicate initial
  hydration load, navigation/wake refetch, browser-only listeners with cleanup.
  Wake prefers the already-loading destination resource, not the old router path.
  Resource lookup mirrors case-insensitive/trailing-slash router matching.
- `app/store/index.ts` / `app/plugins/vuex.ts`: fresh inventory per SSR request,
  explicit detached snapshot hydration, protected-state clearing alongside session.
- `scripts/check-ssr.mjs`: replaces locale smoke with 30 concurrent authenticated/
  anonymous real-inventory SSR requests. Standalone uses its own demo login/logout,
  API comparisons and no inventory mutations. Optional TEST_APP_ORIGIN override.
- Tests: new inventory lifecycle and actual Vuex plugin hydration tests; extended
  `scripts/check-session.mjs` covers SSR, navigation/reload, responsive disclosure,
  empty/error/retry/401, held-request logout and focus/navigation/URL regressions.

## Existing session/backend contracts

- Task 4.1 login and cross-tab controller/browser coordination are retained.
  New login uses Web Locks plus a session check inside the lock. No/denied locking
  fails closed for login; logout can work without that API but never bypasses an
  occupied-lock timeout. BroadcastChannel/storage notices revalidate authority;
  polling/focus/visibility/bfcache cover misses. Storage has no authentication data.
- Session SSR uses existing API validation and private/no-store responses. Unknown
  SSR session failure is safe 503; transient client 503 retains known public state.
  Revisions, invalidation hooks, timers and explicit request deadlines remain.
- Nuxt 4 / Vue 3 / TypeScript / Vuex / Bootstrap / PostgreSQL / Socket.io. One
  production HTTP server (`runtime/server.mjs`), PostgreSQL source of truth,
  transactions/FKs, exact prices and persistent JWT session families unchanged.
- JWT stays in an HttpOnly cookie with eight-hour lifetime, no renewal. Mutations
  require trusted Origin and X-Inventory-Request. Public demo credentials/contracts:
  `docs/api.md`. Architectural decisions: ADRs 0003–0005.
- No counter/socket client, final inventory interactions, i18n persistence, clock,
  charts/map/reset UI or unrelated dependency changes were added in Task 4.2.

## Checks actually run for Task 4.2 (2026-12-18)

- Node 26.15.0 / pnpm 12.29.0 verified. Lint, format:check, typecheck, 47 tests in
  ten files and production build passed. No dependency/lockfile changes.
- Expanded Chromium session/inventory script passed with a local explicit test URL,
  random schema/current_schema assertion and ephemeral production server. Includes
  original Task 4.1 scenarios plus 30 mixed auth/anon SSR requests, actual hydrated
  inventory, all routes/reloads, 390px navigation, empty/error/retry/401, held-request
  logout, focus during destination loading and trailing-slash/mixed-case URLs.
  No browser runtime/hydration errors. Isolated processes/schemas were cleaned up.
- Independent review found focus/navigation and trailing-slash defects; fixed and
  reviewed again. Follow-up case-normalization finding was also fixed and covered
  by the final successful Chromium run.
- Docker Desktop was initially stopped, then started. Frozen-lockfile Docker build
  and `docker compose up --build -d` passed. `test:ssr`, `test:socket` and
  `test:secrets` passed against local production. `git diff --check` passed.
- Normal local volume initially had no inventory/auth tables. Explicit container
  migrate applied two migrations and seed initialized six orders/twenty products.
  No normal-data reset/deletion and no volume deletion. Destructive browser checks
  used only their random isolated schema. Compose is left running on port 3000.
- `test:db`/`test:api` were not rerun; backend domain/API behavior is unchanged.
  Full current evidence and limits: `docs/acceptance.md#task-42`.

## Next action and remaining limits

Wait for a new user request before Task 4.3. Its scope: RU/EN/UK, SSR locale and
cookie/Web Storage reconciliation, preference persistence, browser-local clock,
full shell interaction/transition states. Current shell text is Russian and dates
use stable raw calendar/UTC representations; localize in 4.3 without money coercion.
Stage 5 owns final inventory tables/details/filter/deletion. Later stages own
Overview widgets/reset UI and active-tab counting. Stage 4 is **not complete**.

- Browser evidence is Chromium-only/local, not deployed HTTPS or Firefox/WebKit.
- Existing css.devSourcemap deprecation remains; secret scan checks configured exact
  values only. Local build/container success is not Render/Neon deployment evidence.
- Hosting must remain free. Original sources remain ignored in testtask-data/;
  transfer separately for a clean clone. Never print/commit .env or signing secrets.
- Ordinary shutdown is `docker compose down`, never `down -v`.
