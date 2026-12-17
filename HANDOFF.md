# Development handoff

## Current state

Stages 1–3 are completed locally. Stage 4 is in progress: **Task 4.1 is complete
locally; Tasks 4.2–4.3 have not started**. Deployment remains pending.

Pushed commits: Stage 2 `e50a3ac`, Stage 3 `e369614`, Stage 4 task plan `62cdaca`.
Task 4.1 is recorded in a separate client-session commit. Inspect Git status and
recent history before editing. Do not start Task 4.2 without a new user request.
Read `AGENTS.md`, the relevant task in `docs/implementation-plan.md`, scope and
actual evidence in `docs/acceptance.md`. Communicate in Russian; docs are English.

## Implemented Task 4.1 and important paths

- `/login`: accessible Russian login form with native labels/constraints/password
  autofill, message keys, pending/error states and public demo credentials.
- `/orders`: minimal server-validated protected seam, public user metadata and
  working logout. No inventory UI or inventory SSR is implemented yet.
- `app/session/`: typed public state, framework-independent controller, browser
  coordination, explicit request deadline and keyed Russian messages.
- `app/store/index.ts` / `app/plugins/vuex.ts`: per-request session state and explicit
  hydration alongside preferences. Raw API payloads, JWTs and credentials never
  enter serialized state. Future inventory clearing belongs in clearProtectedState.
- `app/plugins/session.ts` / `app/middleware/session.ts`: request-aware SSR session
  validation through the existing protected API, hydrated initial state, subsequent
  navigation/wake checks, private/no-store SSR, 401 redirects versus retryable 503.
- Initial login is serialized with a Web Lock and a session check **inside** it.
  If another tab already logged in, adopt the shared cookie without another POST.
  Missing/denied Web Locks fails closed for new login. Logout remains possible if
  the API is absent/explicitly denied, but never bypasses an occupied lock timeout.
- BroadcastChannel + transient non-sensitive storage notices propagate logout.
  All notices revalidate authority; revisions discard stale async results. Polling
  fallback/repair and focus/visibility/bfcache checks cover missed notifications.
  Storage contains no auth data. Local expiry never revokes a potentially newer
  shared cookie. Lifecycle subscriptions support future inventory/socket cleanup.
- Explicit eight-second abort/deadline and ten-second lock wait bounds. Do not use
  ofetch timeout alongside an external signal: installed ofetch 1.5.1 ignores it.
- Public locale proof moved from app/app.vue to app/pages/index.vue. The root app
  now renders NuxtPage; proof removal/adapted isolation checks remain Task 4.2.
- Decisions/contracts: `docs/api.md`, ADRs 0003–0005. Full task criteria are in the
  plan, not duplicated here. No socket client/counter was added in Task 4.1.

## Existing backend and local setup

- Nuxt 4 / Vue 3 / TypeScript / request-isolated Vuex / Bootstrap / PostgreSQL /
  Socket.io. One production HTTP server (`runtime/server.mjs`).
- Server-only database migrations, exact monetary strings, ownership/FK cascade,
  transactional reset and persistent JWT session families remain unchanged.
- Public demo credentials: `docs/api.md`. JWT stays in an HttpOnly cookie with
  eight-hour lifetime, no automatic renewal. All mutations require trusted Origin
  and X-Inventory-Request; API session/rotation/reset rules remain Stage 3 contracts.
- Node 26.15.0 and pnpm 12.29.0 verified again. Preserve TypeScript compatibility,
  Vuex patch, workspace settings and lockfile. New dependencies are test-only:
  Playwright, Vue Test Utils, Vite Vue plugin and happy-dom; no runtime upgrade.
- Compose left running at http://localhost:3000/login; host PG localhost:5433,
  internal db:5432, existing named volume, 512 MiB app limit. No volumes deleted.
- Normal local DB was not initialized by destructive tests. Explicit setup before
  real login: `docker compose exec app node scripts/database.mjs migrate` then
  `seed` (or host pnpm db:migrate/db:seed with the correct host URL).
- Startup never migrates/seeds or overwrites data. Ordinary shutdown is
  `docker compose down`, never `down -v`. Secrets stay in ignored `.env`.

## Checks actually run for Task 4.1 (2026-12-18)

- Before changes: existing 19 unit tests passed. Prior Stage 3 evidence is historical.
- Current: lint, format:check, typecheck, 40 tests in eight files and build passed.
- `pnpm test:session`: new real Chromium check against its own random schema and
  ephemeral production server passed. Includes simultaneous/duplicate login,
  two-tab logout with independent browser preserved, 12 concurrent auth/anon SSR
  requests, no JWT in HTML/storage, channel/storage/poll fallbacks, no-lock refusal,
  409 recovery, 503 retention/retry and safe SSR 503, two-tab expiry, real stalled
  request deadline/lock release and SecurityError logout fallback.
- Unit/component coverage includes state isolation/sanitization, stale responses,
  401 vs 503, timer/listener cleanup, form semantics/focus and deadline cancellation.
- `pnpm test:db` and `pnpm test:api` passed again on isolated schemas; no backend
  behavior or domain baseline changed. Test schemas/processes were cleaned up.
- Final Docker rebuild/frozen-lockfile installs passed. Production `test:ssr`
  (15 locale requests), `test:socket` (unauthenticated WebSocket rejection) and
  `test:secrets` passed. Normal database/volume were not reset or deleted.
- Independent review found disabled ofetch timeout and denied-lock logout defects;
  both were fixed, covered by unit/Chromium regressions and closed in follow-up.
- `git diff --check` passed. Details and limitations: `docs/acceptance.md#task-41`.

## Next action and remaining limits

Wait for a new user request before starting Task 4.2. When authorized, implement
only Task 4.2: authenticated layout/TopMenu/navigation, protected
Products/Overview routes and actual initial inventory SSR with isolated hydration.
Reuse current session integration and API; do not redo login or add counter/i18n
persistence early. Clear future inventory on session invalidation. Replace the root
locale proof/delay and adapt isolation evidence instead of removing the test.

Task 4.3 owns RU/EN/UK, locale cookie/Web Storage reconciliation, preferences,
clock and full shell interaction states. Stage 5 owns real inventory layouts and
mutations; later stages own Overview widgets and active-tab counting.

- Stage 4 overall is **not complete**. Login text is keyed Russian only.
- New login needs Web Locks + HTTPS/localhost. Fallback polling has browser
  background-throttling latency; server revocation/socket invalidation is immediate.
- Browser automation covered Chromium locally, not Firefox/WebKit or deployed TLS.
- Existing css.devSourcemap warning remains; secret scanning checks exact configured
  values only. Build/container success is not Render/Neon deployment evidence.
- Original sources remain Git-ignored in testtask-data/; transfer separately for a
  clean clone. Product ownership remains product.order, not the reference getter.
