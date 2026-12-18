# Development handoff

## Current state

**Stages 1–4 are complete locally**, including Tasks 4.1–4.3 and the Stage 4 gate.
Stage 5 implementation and deployment have not started. Stage 5 planning is
complete in `docs/implementation-plan.md`: 5.1 Orders/details → 5.2 Products/filter
→ 5.3 deletion/refresh consistency and the stage gate. Each task has boundaries,
existing-code dependencies and explicit verification criteria.

Task 4.1 commit: `a79d9c0`. Task 4.2 commit: `13cb295`, pushed to origin/main at
user request before starting Task 4.3. Task 4.3 is recorded in the subsequent
localization/preferences commit. Inspect Git status/history before editing;
preserve user work. Communicate in
Russian; docs are English. Do not start Stage 5 without a new user request.

## Task 4.3 implementation and paths

- `app/i18n/messages.ts`, `app/composables/useAppI18n.ts`: typed RU/EN/UK dictionary
  and reactive request-local UI messages. Includes login/shell, validation, API and
  pending/empty/error text, safe unknown/prototype-key fallback. Domain titles,
  product-type data and exact decimal money strings remain unchanged.
- `app/preferences/state.ts`, `controller.ts`, `app/plugins/preferences.ts`: strict
  locale/product-type validation and best-effort persistence. SSR uses validated
  inventory_locale cookie, otherwise Russian. Client hydrates unchanged; after
  mount valid inventory:locale localStorage wins, otherwise retains SSR locale.
  The result repairs the cookie/storage mirror. inventory:product-type stores only
  all/Monitors/Laptops/Keyboards; filter UI remains Stage 5. Logout keeps preferences.
  Missing/invalid/denied storage/cookies cannot break in-memory choices. Open tabs
  do not live-synchronize preference changes. See ADR 0006 for the full decision.
- `LanguageSelect.vue`: native labelled selector on Login and TopMenu; html lang,
  titles, accessibility labels, existing native field errors and messages react.
- `app/i18n/dates.ts`: calendar strings stay calendar strings, rendered through an
  explicit UTC presentation adapter; order creation dates are localized UTC and
  labeled UTC. Do not coerce money or convert warranty dates to local instants.
- `LocalClock.vue`: stable translated SSR placeholder, browser-local h23 date/time
  only after mount, one-second ticks, wake repair, interval/listener cleanup and no
  per-second live region. It never serializes the browser's timezone or current time.
- `AppNavigation.vue`: keyboard disclosure, Escape returns focus, route close,
  resize focus repair and media-listener cleanup. Queued entering-narrow events
  must not undo a user opening the menu after CSS already changed.
- `app/app.vue`, main.css, InventoryContent.vue: route focus to main, short
  opacity/transform route/component-entry effects only without reduced motion.
  Unsupported entry effects have an immediate static fallback. Sensitive old
  inventory still clears immediately rather than waiting for a leave animation.
- Login noscript must stay text-only: dynamic nested markup is raw text to browsers
  with scripting enabled and caused real hydration warnings. SSR/browser regression
  now covers the fix. Login redirect checks use route names for URL variants.
- New tests cover preferences, messages/dates, clock lifecycle, navigation cleanup,
  native validation locale changes and hydrated preferences. Browser extensions
  live in scripts/check-preferences.mjs, called by the existing test:session script.

## Existing session/inventory/backend contracts

- Authenticated shell routes Orders, Products and Overview use session then
  inventory middleware. Orders/Products render actual read-only inventory in SSR;
  Overview shows product count only. Root redirects to Orders/Login.
- Request-isolated Vuex session/inventory/preferences with explicit hydration.
  Public render fields only; no JWT/credentials/raw API envelopes in state/storage.
  Inventory abort/revision guards discard stale navigation/logout responses. API
  401 invalidates session; 503 clears inventory but retains the known session.
  Focus refetch respects a pending destination rather than the old router path.
- Login uses Web Locks and rechecks session inside the lock. Missing/denied locking
  blocks new login; logout can still work if the API is absent/denied, but never
  bypasses occupied-lock timeouts. BroadcastChannel/storage notices and poll/wake
  repair propagate session changes. Eight-second request deadlines remain explicit.
- Nuxt 4 / Vue 3 / TypeScript / Vuex / Bootstrap / PostgreSQL / Socket.io, with one
  production HTTP server (runtime/server.mjs). PostgreSQL is authoritative; FKs,
  transactions, independent exact prices and persistent JWT families remain.
- HttpOnly JWT cookie, eight hours, no renewal. Mutations require trusted Origin
  and X-Inventory-Request. Credentials/contracts: docs/api.md. Decisions: ADRs 0003–0006.
- No counter/socket client, final inventory interactions, chart/map/reset UI or
  excluded screenshot controls were added. No runtime dependency/lockfile changes.

## Checks actually run for Task 4.3 (2026-12-18)

- Frozen-lockfile install, lint, format:check, typecheck, **60 tests / fifteen files**
  and production build passed. Versions unchanged: Node 26.15.0 / pnpm 12.29.0.
- Full isolated Chromium session/inventory/localization script passed. Original
  login/logout/expiry/fallback/race/SSR checks plus 24 mixed locale/session SSR
  requests, cookie/storage disagreement, invalid/missing/denied storage, all three
  language validation/errors and inventory states, persisted reload/login, local
  timezone/clock, keyboard/Escape/route focus, resize and full/reduced motion.
  No browser runtime/hydration errors. Random schemas/processes were cleaned up.
- Isolated test:db and test:api scripts passed again, including transactions,
  exact totals, auth/CSRF/expiry/restart/socket contracts. No destructive test used
  normal application inventory or public hosting.
- Independent review/follow-up found no remaining concrete defects. The noted
  navigation-listener coverage gap was filled. Browser-detected resize/noscript
  defects were fixed and covered before the final successful run.
- Docker rebuilt successfully with frozen installs. Production test:ssr (30 mixed
  locale/auth/anon requests), test:socket and test:secrets passed. Diff check passed.
  Full evidence/limitations: docs/acceptance.md#task-43.

## Local setup and next action

The original five-page PDF is transcribed in `docs/original-assignment.md` and
linked from `AGENTS.md`. Visual review recovered a requirement omitted by PDF
text extraction: a short video of the deployed application demonstrating its
features (page 3). Keep this submission deliverable in view when preparing the
final handoff; the current scope/plan does not explicitly list it. This
documentation change does not start Stage 5 or change implementation status.

The user removed the PDF after transcription and requested versioning the
remaining assignment materials. `testtask-data/app.js` and all four design
screenshots are now included in Git alongside the Markdown assignment.
ESLint and Prettier exclude the original reference directory so its known syntax
errors remain preserved without breaking application checks.

Compose remains running at http://localhost:3000/login; host PG localhost:5433,
internal db:5432. Normal DB was explicitly migrated/seeded during Task 4.2 (six
orders/twenty products); Task 4.3 did not reset/delete it. Existing volume preserved.
Startup never migrates/seeds or overwrites data. Normal shutdown:
`docker compose down` (without `-v`). Secrets remain only in ignored `.env`;
never print/commit them.

Wait for a new implementation request, then start Task 5.1 from the detailed
Stage 5 plan: Orders layout, two creation-date formats and cancellable selected
order details using the existing detail endpoint. Task 5.2 owns Products/filter;
Task 5.3 owns working deletion actions, confirmation and refresh consistency.
Reuse current state/session/preferences rather than rebuilding authentication or
adding socket domain updates. Later stages own Overview chart/map/reset UI and
active-tab counting.

Stage 5 planning changes are documentation-only on `codex/docs-stage-5-plan`;
no application behavior, dependencies or acceptance status changed. The plan was
checked against current list/detail API contracts, inventory refresh/controller,
preference state, page/date helpers and all four screenshots. Planning is not
implementation or runtime verification. No new Stage 5 acceptance evidence exists.
Planning checks passed: targeted Prettier checks for both changed Markdown files
and `git diff --check`; the diff was reviewed.
Application tests/build were not rerun for these documentation-only changes.

- Chromium-only local evidence, not Firefox/WebKit, deployed HTTPS or public hosting.
- Existing css.devSourcemap deprecation remains; secret scan checks exact configured
  values only. Local build/container success is not Render/Neon deployment evidence.
- Hosting must stay free. Assignment text, reference data and screenshots are
  versioned and included in clean clones. Ownership remains product.order.
