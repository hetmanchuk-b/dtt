# Implementation Plan

Status: Stages 1-4 completed locally; Stages 5-10 pending. Deployment remains
pending.

## Purpose and rules

Deliver the confirmed scope in [scope.md](scope.md). This is a dependency-ordered
implementation plan, not a schedule: it has no calendar dates, duration estimates,
deadlines or time budgets. Session lifetime, monitoring intervals and other runtime
behavior remain part of the product requirements, not planning constraints.

Stage 1 evidence: [acceptance.md](acceptance.md). Document creation does not mean
later stages have started. Update stage status and validation evidence as work
is completed.

- Implement every mandatory requirement and every Junior+ addition.
- Do not add Middle or Middle+ features to demonstrate extra technologies.
- Use Vuex as required; do not substitute Pinia.
- Keep one repository and one deployable application service. Avoid a monorepo
  and an independently deployed API unless a demonstrated compatibility issue
  requires reconsidering this decision.
- Keep PostgreSQL as the shared source of truth. Vuex represents application
  state; Web Storage holds preferences, not authentication credentials.
- Keep the deployed application strictly within free plans.
- Record domain terms in [GLOSSARY.md](../GLOSSARY.md) and meaningful trade-offs
  in ADRs. Do not create an ADR for every ordinary implementation choice.
- Preserve the agreed feature exclusions even where screenshots contain extra
  controls.

## Target architecture

| Area            | Approach                                                                  |
| --------------- | ------------------------------------------------------------------------- |
| Application     | Vue 3, Nuxt SSR and TypeScript                                            |
| Navigation      | Nuxt routes: login, orders, products and overview                         |
| State           | Request-isolated Vuex store with explicit hydration                       |
| HTTP API        | Same-origin REST handlers in the application server                       |
| Database        | PostgreSQL, migrations, foreign keys and transactions                     |
| Authentication  | Demo account, JWT in an HttpOnly cookie, server validation                |
| Realtime        | Socket.io, authenticated active-tab count only                            |
| Styling         | Bootstrap with scoped component styles and shared design tokens           |
| Localization    | RU, EN and UK; Russian default; persisted language selection              |
| Chart           | Product counts by type; Chart.js is the initial candidate                 |
| Map             | One fictional warehouse; Leaflet with OSM tiles is the initial candidate  |
| Tests           | Vitest and Vue Test Utils are initial candidates for unit/component tests |
| Local execution | Docker Compose: application and PostgreSQL with a volume                  |
| Deployment      | Render Free application, Neon Free PostgreSQL                             |
| Monitoring      | UptimeRobot Free checking a lightweight public health endpoint            |

Select compatible stable dependency versions during setup and commit the lockfile.
Do not assume that the newest framework or mapping prerelease is appropriate.
Library candidates may change for compatibility without changing product scope.

## Stage 1 — Project foundation and runtime compatibility

Status: Completed locally. See [acceptance.md](acceptance.md) for evidence.

### Work

- Check the repository, applicable instructions and installed Node/package-manager
  tooling. Initialize Git if needed; do not invent a remote repository URL.
- Scaffold Nuxt with TypeScript and SSR enabled.
- Configure linting, formatting, type checking and a unit-test runner.
- Add Bootstrap and the scoped-style convention.
- Define scripts for development, build, production startup and quality checks.
- Add environment validation and `.env.example` without working secrets. Keep
  database credentials and JWT signing material on the server.
- Prove that a Vuex store can be created per SSR request, serialized safely and
  hydrated without leaking state between requests.
- Prove Socket.io integration with the production Node HTTP server on the same
  public port as Nuxt. Select and document a supported Nitro integration or a
  small custom Node entry point after checking the installed version.
- Verify both a direct HTTP request and an actual WebSocket upgrade. Development
  success alone is insufficient; do not defer this compatibility check until UI
  implementation is complete.
- Establish `/api/health` without database access, authentication or sockets.
- Add a production Dockerfile and an initial Compose configuration. Check that
  the production build fits the selected hosting resources; adapt the build
  procedure if necessary without adding a paid service.

### Ready when

- A production container serves an SSR page and accepts a Socket.io connection
  through one port.
- Separate SSR requests cannot observe each other's store state.
- Missing required configuration fails clearly; no secret appears in browser
  bundles or SSR payloads.
- Initial lint, formatting, type checks and meaningful foundation tests pass.

## Stage 2 — Database, domain model and demonstration dataset

Status: Completed locally. See [acceptance.md](acceptance.md#stage-2) and
[ADR 0003](adr/0003-inventory-storage-and-reset.md). No inventory UI or API was
added; the shared image fallback primitive will be wired during the UI stage.

### Work

- Model orders and products using the supplied `app.js` fields as a reference.
  Correct its invalid syntax and all-products getters rather than copying them.
- Represent product ownership with one required order foreign key and cascading
  deletion. Keep database access in a small server-only module.
- Store USD and UAH independently using exact values, such as integer minor
  units, and define a JSON representation that does not lose precision.
- Define date semantics explicitly: distinguish calendar dates from instants,
  choose a consistent seed format and avoid parsing ambiguous date strings.
- Add ordered migrations and explicit migration/seed commands.
- Prepare six orders and twenty products across three types, including one empty
  order, long titles, varied warranty dates and fractional prices.
- Supply local demo images or safe placeholders with an image-error fallback.
- Create one reusable seed dataset for initial setup and authenticated reset.
  Seed fresh databases without restoring deleted data on every application start.
- Define atomic reset behavior that cannot interleave partial seed changes with
  order deletion. Use a transaction and suitable locking where necessary.
- Configure PostgreSQL connection lifecycle and shutdown behavior.

### Ready when

- A fresh database migrates and seeds reproducibly; an already initialized
  database is not overwritten by ordinary startup.
- Each product belongs to exactly one order; an empty order has zero totals.
- Independent currency totals are exact, and cascade/reset operations preserve
  integrity.
- Application restarts preserve database mutations through the Compose volume.

## Stage 3 — Authentication and protected REST API

Status: Completed locally. See [acceptance.md](acceptance.md#stage-3),
[API contract](api.md) and [ADR 0004](adr/0004-cookie-jwt-and-session-revocation.md).
Login UI, authenticated page SSR, explicit cross-tab UI propagation and initial
cookieless login coordination remain Stage 4; active-tab counting remains Stage 6.

### Work

- Provide the configured demo account with a securely verified password. Document
  the public demo credentials separately from server secrets.
- Implement login, current-session lookup and logout.
- Issue a signed JWT in an HttpOnly cookie with the agreed validity period.
  Validate signature, expiration and expected claims on the server.
- Configure cookie attributes for deployed HTTPS and local development; enforce
  same-origin protection for mutations and validate socket origins.
- Define a session identifier so logging out one browser disconnects its tabs
  without terminating sessions in other browsers. Choose the minimum server-side
  invalidation mechanism required to enforce this behavior.
- Protect REST endpoints independently of frontend route guards.
- Implement these API capabilities; final route spelling may follow Nuxt
  conventions:

| Capability                                | Proposed endpoint            |
| ----------------------------------------- | ---------------------------- |
| Login                                     | `POST /api/auth/login`       |
| Current session                           | `GET /api/auth/session`      |
| Logout                                    | `POST /api/auth/logout`      |
| Orders with counts and independent totals | `GET /api/orders`            |
| An order and its products                 | `GET /api/orders/:id`        |
| Delete an order and its products          | `DELETE /api/orders/:id`     |
| Products, optionally filtered by type     | `GET /api/products?type=...` |
| Restore the shared demo dataset           | `POST /api/demo/reset`       |
| Lightweight application health            | `GET /api/health`            |

- Validate identifiers, filters and request bodies. Return consistent error codes
  and HTTP statuses; let the frontend translate error codes into messages.
- Derive chart counts from existing inventory data rather than adding an
  unnecessary analytics subsystem.
- Handle missing/already deleted orders and database errors without exposing
  internal details.

### Ready when

- Unauthenticated requests cannot read inventory or perform mutations.
- Successful deletion/reset is atomic; failed operations cannot leave a partial
  result.
- Expired or invalid JWTs are rejected and logout has the agreed browser scope.
- A focused API smoke check covers authentication, list/detail, deletion and reset
  against an isolated database, never the public demo database.

## Stage 4 — Application shell, SSR, localization and preferences

Status: Completed locally (2026-12-18). All three tasks and the stage gate passed.
See [Task 4.1 evidence](acceptance.md#task-41),
[Task 4.2 evidence](acceptance.md#task-42) and
[Task 4.3 evidence](acceptance.md#task-43). Three separately verifiable tasks follow.
Execute in dependency order: **4.1 → 4.2 → 4.3**. Completing one task does not
complete the stage. Record each task's actual checks in [acceptance.md](acceptance.md)
and update [HANDOFF.md](../HANDOFF.md) with the next task.

### Task 4.1 — Login, session lifecycle and cross-tab coordination

Status: Completed locally (2026-12-18). Depends on completed Stage 3.
See [acceptance evidence](acceptance.md#task-41) and
[ADR 0005](adr/0005-client-session-coordination.md).

#### Work

- Add the login screen and request-isolated Vuex session state, using the existing
  cookie/API contract rather than introducing another authentication mechanism.
- Establish minimal /login and protected /orders routes to verify the complete
  login/redirect/logout flow. Full layout and inventory rendering belong to 4.2.
- Initialize session state server-side using the shared server validator; handle
  client navigation, invalid/expired sessions and API 401 without automatic renewal.
  Keep service failures distinct from unauthenticated responses.
- Send the required same-origin mutation headers. Keep JWTs in HttpOnly cookies,
  never Vuex payloads, browser JavaScript or Web Storage. Use message keys so 4.3
  can translate validation, API errors and session notices consistently.
- Coordinate initial cookieless login across tabs. Handle LOGIN_SESSION_CHANGED
  by checking current session and clearing stale cookie context through logout
  when necessary; do not retry parallel login blindly.
- Explicitly propagate logout/expiry to same-browser tabs, clearing protected
  state and returning them to login. Select and document a coordination/channel
  fallback; messages must contain no credentials. Preserve server-side revocation
  and cleanup hooks for later socket integration, without adding the tab counter.

#### Ready when / verification

- Correct login navigates to Orders; invalid credentials, pending submission and
  failures have usable states. Repeated submission does not issue duplicate logins.
- Direct unauthenticated visits cannot expose protected content. Expiry requires
  another login; server errors do not silently discard a valid session.
- Browser checks cover two tabs sharing a session, coordinated initial login,
  concurrent-session conflict recovery and logout/expiry propagation. A separate
  browser remains authenticated. Exercise the chosen channel fallback.
- Unit/component tests cover session transitions and listener cleanup; tokens
  remain absent from client state, SSR payloads and Web Storage.

### Task 4.2 — Authenticated layout, routes and inventory SSR

Status: Completed locally (2026-12-18). See [evidence](acceptance.md#task-42).

#### Work

- Build the authenticated layout, navigation and TopMenu with Bootstrap and scoped
  styles. Add protected Orders, Products and Overview routes; omit excluded
  navigation entries and controls rather than adding inert placeholders.
- Add request-isolated inventory state as needed; keep ordinary component state
  local. Do not add counter state or socket counting before Stage 6.
- Fetch initial protected inventory on the server and explicitly hydrate Vuex.
  Render enough real read-only content to prove SSR, ownership and exact prices;
  final tables, details, filters and deletion dialogs remain Stage 5 work. Overview
  chart/map/reset controls remain in their later stage.
- Preserve decimal money strings and calendar-date semantics. Do not expose JWTs
  or server secrets when forwarding authenticated requests or serializing state.
- Replace the public locale proof screen and artificial SSR delay. Adapt its
  isolation test to real session/inventory requests rather than removing coverage.

#### Ready when / verification

- Direct visits/reloads and client navigation work for all three protected routes;
  Orders and Products contain actual initial inventory in returned SSR HTML.
- Authenticated/unauthenticated concurrent requests cannot observe each other's
  session or inventory. Empty data and failed requests do not leak stale data.
- No browser globals run during SSR and hydration produces no warnings. Tests
  cover explicit hydration and preserve request-isolation evidence.

### Task 4.3 — Localization, preferences and shell interaction states

Status: Completed locally (2026-12-18). See [evidence](acceptance.md#task-43).

#### Work

- Add RU/EN/UK translations for shell/login text, validation and API errors, and
  localized date formatting. Preserve product/order titles as domain data.
- Use Russian on first visit, then restore the saved language. Persist validated
  locale and product-filter preferences in localStorage with graceful handling
  of missing, invalid or unavailable storage. Provide the filter persistence
  mechanism here; the filter control itself belongs to Stage 5.
- Use a validated, non-sensitive locale cookie as the SSR mirror. Define server
  precedence and post-mount reconciliation with localStorage without a hydration
  mismatch or request-shared locale state.
- Add browser-local date/time in a 24-hour clock, starting from a stable SSR
  placeholder; clean up timers/listeners when components unmount.
- Finish collapsed narrow-screen navigation, route/component transitions and
  loading/empty/error states. Respect reduced motion and usable keyboard focus.
  Do not expand this shell task into Stage 5 inventory layouts or Stage 6 sockets.

#### Ready when / verification

- All three languages work for login, shell and errors; first visit is Russian.
  Saved settings restore and invalid/unavailable storage degrades safely.
- Different SSR locale requests stay isolated. Cookie/localStorage disagreement,
  local timezone and clock initialization do not cause hydration warnings.
- Component/browser checks cover keyboard navigation, narrow-screen menu,
  reduced motion, loading/error/empty states and timer/listener cleanup.

### Stage completion gate

- All three tasks and their verification criteria are satisfied; direct visits
  render authenticated SSR content without leaking session, inventory or locale
  state across requests. No browser globals execute server-side.
- Run the quality gates from AGENTS.md: lint, formatting, typecheck, unit/component
  tests and production build. Rerun SSR, socket and secret checks against production;
  retain isolated API checks when session integration changes.
- Record actual outcomes and remaining limits in acceptance evidence and handoff.
  Do not mark the stage complete merely because routes or documents exist.

## Stage 5 — Orders and Products

Status: Completed locally (2026-12-18). Tasks 5.1–5.3 and the Stage 5 gate passed.
See [Task 5.3 and stage-gate evidence](acceptance.md#task-53-and-stage-5-gate).
Tasks 5.1–5.2 are merged (`c75b6ff`, `83eaf99`); Task 5.3 merge status is separate
from local acceptance. Stage 6 and public deployment have not started.

### Dependencies, boundaries and existing foundation

- Stages 1–4 are complete locally. Reuse the authenticated layout, request-local
  Vuex inventory, SSR hydration, session invalidation, RU/EN/UK messages, exact
  decimal prices, UTC date adapters and validated preference persistence.
- Existing contracts: `GET /api/orders`, `GET /api/orders/:id`,
  `GET /api/products`, `DELETE /api/orders/:id` in [api.md](api.md). The server
  already deletes an order and its products transactionally; do not rebuild it.
- `app/pages/orders.vue` and `products.vue` currently render read-only SSR data.
  `app/inventory/state.ts` parses lists, not order details; the current store holds
  one resource at a time. Add an explicit public detail parser/controller rather
  than assuming order products are already present or caching raw API envelopes.
- `app/plugins/inventory.ts` already handles route/wake refresh and cleanup;
  `app/inventory/controller.ts` already guards stale responses. Extend these
  mechanisms where needed instead of adding competing page-level listeners.
  Current list loads clear inventory; mutation failures must not use that path
  merely to report an error, because deletion failures must preserve the list.
- References: `testtask-data/design/1.png` (Orders), `2.png` (details), `3.png`
  (Products), `4.png` (confirmation). Preserve desktop structure, not placeholder
  values, the misleading active navigation item or out-of-scope controls.
- No create/edit actions, global search, specification filter, individual product
  deletion, Groups/Users/Settings, socket domain events or new dependencies by
  default. Stage 6 owns active tabs; later stages own the chart, map and reset UI.
- Implement 5.1 → 5.2 → 5.3, each as a separately verifiable task/branch based on
  updated main after the preceding task is merged. Do not start implementation
  without a user request. No duration estimates are assigned.

### Task 5.1 — Orders layout and selected-order details

Status: Completed locally (2026-12-18). Depends on completed Stage 4.
See [verification evidence](acceptance.md#task-51); merge status is separate
from local acceptance.

#### Work

- Build scoped, Bootstrap-based order-list/detail components under
  `app/components/`, integrated by `app/pages/orders.vue`. Show the actual order
  count, title, product count, two creation-date formats and independent USD/UAH
  totals. Keep empty-order counts and both zero totals visible.
- Extend `app/i18n/dates.ts` and its composable for a compact numeric and a longer
  localized creation-date presentation of the same UTC instant. Preserve UTC
  labeling and calendar-only warranty semantics; never parse money as Number.
- Keep selected ID and ordinary panel state local. Fetch selected-order products
  through `GET /api/orders/:id`, validate public render fields, and isolate detail
  pending/error/retry state from the list. Reuse deadline/session handling.
- Guard rapid A→B selection, close, route leave, unmount, logout and expiry against
  late responses; abort obsolete requests. Clear a selection missing after list
  refresh. A detail 404 closes stale details, gives a recoverable notice and
  refreshes the list; 401 follows existing session invalidation.
- Show only products owned by the selected order. Provide explicit keyboard
  selection and a labelled close action with sensible focus return. Place the
  panel beside the reduced list on desktop and below it on narrow screens.
- Translate added text in RU/EN/UK and respect reduced motion. Do not add an inert
  delete button; the working delete action arrives in 5.3.

#### Ready when / verification

- Direct Orders visits still render the real list in SSR with no hydration
  warnings. Selection, switching, close and retry work with keyboard and pointer.
- Empty orders, long titles and exact fractional totals remain readable; narrow
  layouts stack correctly. Verify against screenshots 1 and 2 with exclusions.
- Unit/component tests cover detail parsing, ownership, selection races, cleanup,
  404/401/service failure and both date formats in all locales. Browser checks
  cover panel placement, focus and route/logout races with delayed responses.

### Task 5.2 — Products table and persisted type filter

Status: Completed locally (2026-12-18). Depends on Task 5.1 and its shared
presentation helpers. See [verification evidence](acceptance.md#task-52).
Task 5.1 was merged as `c75b6ff`; Task 5.2 merge status remains separate from
local acceptance.

#### Work

- Replace the proof list in `app/pages/products.vue` with scoped table components
  aligned to screenshot 3: title, type, warranty boundaries, independent currency
  prices and related order title. Use semantic column labels and keyboard-usable
  horizontal scrolling without causing whole-page horizontal overflow.
- Use a labelled native type selector backed by existing
  `$preferences`/`inventory:product-type` validation and persistence. Keep the
  full product response in inventory and derive filtered rows locally; changing
  the filter must not issue duplicate API requests or change domain data.
- Show actual total and filtered counts unambiguously. Distinguish an empty
  inventory from no matching products and from a loading/error state.
- Default SSR to `all`; restore the saved filter only through existing post-mount
  preference reconciliation. Preserve hydration stability and graceful behavior
  when storage is missing, invalid or denied; preferences survive logout.
- Derive currently available options from the unfiltered, successfully loaded
  inventory. If a validated saved type is absent, fall back to `all` and persist
  that repair best-effort. Do not reset it based on pending/error/cleared data.
  Apply the same rule after any later successful deletion/reset refresh.
- Keep translations reactive and warranty dates timezone-independent. Do not add
  screenshot-only fields or controls outside the agreed scope.

#### Ready when / verification

- All three types and `all` filter correctly; reload and login preserve valid
  preferences. Disappearing types, empty data and unavailable storage are usable.
- Product/order titles and decimal prices remain unchanged. Check warranty dates
  in a browser timezone west of UTC, all three locales and long product titles.
- Unit/component tests cover filtering, counts, fallback timing and persistence;
  browser checks cover hydrated preferences, SSR, narrow scrolling and screenshot
  3 alignment. No extra inventory request is sent merely for a filter change.

### Task 5.3 — Confirmed deletion, refresh consistency and stage gate

Status: Completed locally (2026-12-18), including the Stage 5 completion gate.
Depends on Tasks 5.1 and 5.2. See [evidence](acceptance.md#task-53-and-stage-5-gate)
and [ADR 0007](adr/0007-client-mutations-and-inventory-reconciliation.md).

#### Work

- Add working per-order delete actions and a confirmation component aligned to
  screenshot 4. State the order title and number of owned products that will also
  be deleted, including zero. Load/revalidate the target's details before enabling
  confirmation; surface 404 and service failures without deleting anything.
- Keep the dialog labelled, viewport-bounded and scrollable; manage initial focus,
  contained Tab navigation, Escape/cancel and focus restoration. Cancellation
  before submission sends no DELETE. Choose and test a clear pending policy:
  disable repeat submission and dismissal while the request outcome is pending.
- Send DELETE with the existing same-origin cookie/custom-header contract,
  bounded deadline and no automatic retry. Keep operation state separate from
  list-load state. Guard stale completion after navigation, logout or a changed
  session; aborting a request does not prove the server rolled it back.
- On confirmed success, immediately remove the order locally, clear its selection
  and stale detail work, then reconcile with server data. Prevent an older list
  or detail response from restoring deleted data. If reconciliation fails, retain
  the confirmed local deletion and offer retry rather than resurrecting the row.
- On ordinary failure retain the list and provide a translated actionable error.
  On timeout/transport failure explain that the outcome is uncertain and allow
  reconciliation before another attempt. A 404 means already deleted: notify and
  refetch, not a fatal page. A 401 clears protected state through existing auth.
- Keep Products and Overview backed by refreshed authoritative product data on
  navigation/wake, without introducing a chart now or retaining a stale product
  cache. The future chart must derive from this data, not a separate counter.
- Audit/coalesce overlapping focus, visibility and pageshow refreshes; preserve
  destination-aware navigation, stale-response guards and listener cleanup.
  Revalidate selected details and open confirmation data after relevant refreshes
  so another tab's deletion is recoverable. Do not add polling or domain sockets.

#### Ready when / verification

- Component/controller tests cover cancel, pending/duplicate clicks, success,
  404/401/503, uncertain outcomes, failed reconciliation, stale GET completion and
  logout/navigation races. Verify focus when the original trigger was removed.
- Isolated browser/API scenarios cover deleting populated and empty orders,
  two tabs targeting the same order, route/wake refresh, vanished filter types,
  and the Orders → Products → Overview count flow. Verify PostgreSQL ownership,
  atomic cascade and exact remaining totals using isolated test data only.
- Check desktop layouts against all four screenshots, plus narrow viewport,
  keyboard-only operation, RU/EN/UK, long titles and reduced motion. Preserve
  existing session/preferences/SSR regressions; no inert excluded controls.

### Stage completion gate

- All three tasks and their verification criteria pass; selection, close,
  filtering, cancellation and confirmed deletion work end to end. Current data
  appears on navigation and returning to another tab without duplicate listeners
  or obsolete responses overwriting it. SSR remains request-isolated.
- Run `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`,
  `pnpm build`; extend/run the isolated `pnpm test:session` browser harness for
  Stage 5. Run `pnpm test:db` and `pnpm test:api` against isolated data for deletion
  contracts. Against the rebuilt production service run `pnpm test:ssr`,
  `pnpm test:socket` and `pnpm test:secrets` with their documented prerequisites.
- Record commands actually run, outcomes, visual/browser coverage and remaining
  limitations in `docs/acceptance.md`; update task/stage status and `HANDOFF.md`.
  Do not equate documentation, a local build or a merge with completed acceptance
  or public deployment. Keep later-stage chart/map/reset/counter work deferred.

## Stage 6 — Authenticated active-tab counter

### Work

- Replace the initial socket proof with JWT/session-authenticated connections.
- Connect once per authenticated tab, with explicit listener and connection cleanup.
- Count authenticated connected tabs globally in the single application instance;
  keep background tabs counted while connected and exclude the login screen.
- Push authoritative counts on connect, disconnect and session invalidation.
- Expire an already-connected session when its JWT expires; handshake validation
  alone is insufficient.
- Propagate logout to other tabs in the browser using BroadcastChannel or a
  non-sensitive storage event. Clear their UI state and disconnect their sockets.
- Distinguish an unknown/disconnected count from a real count of zero.
- Handle reconnects and server restarts without accumulating handlers or counts.
  A vanished connection may remain counted until heartbeat detection completes.
- Do not broadcast inventory mutations; retain the agreed HTTP refetch behavior.

### Ready when

- Two authenticated tabs count as two; another browser adds a third.
- Closing/logging out/expiration removes the corresponding connections.
- Logout in one browser leaves another browser's session active.
- Disconnect/reconnect and production WebSocket upgrade are checked with real
  browser sessions; monitoring requests never affect the counter.

## Stage 7 — Overview, chart, map and demo reset

### Work

- Add the protected Overview screen and a product-count chart grouped by type.
- Load chart and map libraries dynamically only when their components are needed.
  Keep browser-only rendering limited to those widgets; do not disable app SSR.
- Display a chart empty state and a textual count summary.
- Add a map with one fictional demonstration warehouse, a clear test-data label
  and a text location fallback. Use a public demonstration point, not a private
  address. Do not add geolocation, routing or additional warehouse management.
- Verify the selected tile provider's free usage terms, attribution and request
  requirements. If OSM tiles are selected, follow the tile usage policy and avoid
  prefetching or offline downloading.
- Handle map/library/network failures locally without breaking the page.
- Add Restore demo data with confirmation explaining the shared database impact.
- Refresh the initiating tab after reset and reconcile any invalid selection or
  filter. Other tabs refresh according to the agreed behavior.

### Ready when

- Chart values match current inventory, including after deletion and reset.
- Map and chart code are deferred from unrelated routes in the production build.
- The map displays a marked demo location with required attribution.
- Reset restores the exact baseline dataset and cannot leave partially seeded data.

## Stage 8 — Quality checks and acceptance evidence

Develop unit tests alongside the relevant stages; this stage consolidates checks
and closes gaps rather than postponing all testing until the end.

### Work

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

### Ready when

- Required checks pass and every agreed behavior has concrete acceptance evidence.
- There are no unresolved correctness or configuration failures hidden by disabled
  checks or undocumented workarounds.
- Remaining external-service limitations are documented accurately.

## Stage 9 — Free deployment and monitoring

### Work

- Configure Neon Free PostgreSQL, migrations and initial seed using server-only
  connection credentials. Use the provider's required TLS/pooling settings.
- Configure one Render Free application service from the repository Dockerfile.
  Serve Nuxt, REST and Socket.io under one origin and public port.
- Set runtime secrets, public origin, host/port and proxy-aware cookie behavior.
- Keep build configuration independent of database availability where feasible;
  run migrations through a documented deployment/startup procedure that does not
  rely on paid one-off jobs or reset data during redeploys.
- Verify HTTPS, direct nested-route SSR, authentication cookies, REST mutations,
  Socket.io upgrades and reconnection on the published application.
- Configure UptimeRobot Free for the public health endpoint at the agreed check
  interval. Do not query Neon from this endpoint or count monitoring as a tab.
- Select free plans only. Use available spend controls and avoid enabling paid
  upgrades or automatic overages. Record quotas and account setup requirements.
- Confirm that a Render redeploy preserves PostgreSQL changes and that reset
  remains available to the reviewer.
- Record the public URL and monitoring setup outcome. If account access is needed,
  complete the deployable configuration first, then request the specific missing
  access; do not mark deployment complete before verification.

### Ready when

- The published URL works through the required workflows using persistent data.
- HTTPS WebSocket connections work through the hosting proxy.
- Monitoring is configured and observed; free-tier limitations are documented
  without promising uninterrupted availability.

## Stage 10 — README, repository handoff and clean-start verification

### Work

- Write a README describing the application, features, stack and repository layout.
- Document prerequisites, environment variables, dependency installation, Docker
  Compose startup, migrations/seed, production build and quality-check commands.
- Include demo access, the deployed URL, reset behavior and shared-data warning.
- Explain differences from the screenshots and the corrected `app.js` relationship.
- Map every required technology to its implemented use. Include known free-hosting
  limitations and clarify that local database volumes preserve local data.
- Document safe stop/restart behavior separately from deliberate data reset.
- Preserve meaningful Git history and describe a simple branch/commit workflow.
  Obtain an actual remote URL before configuring or claiming a published repo.
- Reproduce installation and startup from a clean checkout with fresh environment
  configuration and an empty database, following only the README.
- Recheck the submitted repository and deployed revision after final changes.

### Ready when

- Another developer can run the project using the README without undocumented steps.
- The reviewer has a working application URL, repository URL and demo credentials.
- The implementation, documentation and published version agree on feature scope.

## Requirement coverage

| Requirement                      | Implementation and proof                                   |
| -------------------------------- | ---------------------------------------------------------- |
| Vue 3, components, routing       | Stages 1, 4 and 5; routed component UI                     |
| Vuex                             | Stages 1 and 4; request isolation and hydration checks     |
| Bootstrap and CSS architecture   | Stages 1, 4 and 5; scoped responsive layouts               |
| Modern JavaScript and TypeScript | Typed client/server implementation and type checks         |
| REST                             | Stage 3; authenticated inventory endpoints                 |
| Nuxt SSR                         | Stages 1, 4 and 8; initial HTML and isolation verification |
| Animations                       | Stages 4 and 5; route/component transitions                |
| Live clock                       | Stage 4; browser-local clock without hydration mismatch    |
| Socket.io active tabs            | Stage 6; real multi-tab and cross-browser checks           |
| Orders and Products behavior     | Stages 2, 3 and 5; acceptance scenarios                    |
| i18n                             | Stage 4; RU/EN/UK UI, errors and date formats              |
| JWT                              | Stage 3; cookie, expiration and protected API              |
| Web Storage                      | Stage 4; language and filter persistence                   |
| Lazy loading                     | Stage 7; deferred widget chunks verified in Stage 8        |
| Charts and Maps                  | Stage 7; inventory chart and demonstration warehouse       |
| Unit tests                       | Relevant implementation stages and Stage 8                 |
| Linters and formatters           | Stages 1 and 8; executable checks                          |
| Docker and persistent database   | Stages 1, 2, 9 and 10                                      |
| Git and readable README          | Stages 1 and 10                                            |
| Public deployment                | Stage 9; verified free-hosting URL                         |
| Clean-start self-check           | Stage 10; README-only reproduction                         |

## Technical references

- [Nuxt deployment](https://nuxt.com/docs/4.x/getting-started/deployment)
- [Vue SSR and request isolation](https://vuejs.org/guide/scaling-up/ssr.html)
- [Vuex modules](https://vuex.vuejs.org/guide/modules.html)
- [Socket.io server initialization](https://socket.io/docs/v4/server-initialization/)
- [Render Docker](https://render.com/docs/docker)
- [Render WebSockets](https://render.com/docs/websocket)
- [Render Free limitations](https://render.com/docs/free)
- [Neon plans](https://neon.com/docs/introduction/plans)
- [UptimeRobot Free](https://uptimerobot.com/free-uptime-monitoring/)
- [Leaflet](https://leafletjs.com/)
- [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/)
