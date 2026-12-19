# Stage 7 — Overview, chart, map and demo reset

Status: **Completed locally: Tasks 7.1–7.4 and the stage gate passed.**
Tasks 7.1–7.3 are merged as `5f581f0` ([PR #10](https://github.com/hetmanchuk-b/dtt/pull/10)),
`50d4a7d` ([PR #11](https://github.com/hetmanchuk-b/dtt/pull/11)) and
`b35dd98` ([PR #12](https://github.com/hetmanchuk-b/dtt/pull/12)).
Task 7.4 is on `codex/overview-stage-gate`; publication/squash merge authorized.
Merge-status source: [PR #13](https://github.com/hetmanchuk-b/dtt/pull/13). Evidence:
[Task 7.1](../acceptance.md#task-71-overview-summary-and-lazy-chart),
[Task 7.2](../acceptance.md#task-72-lazy-demonstration-warehouse-map),
[Task 7.3](../acceptance.md#task-73-confirmed-shared-demo-reset-and-reconciliation),
[Task 7.4 / stage gate](../acceptance.md#task-74-integration-lazy-loading-evidence-and-stage-gate).
Stages 1–6 are complete locally and merged; Stage 6 gate merge is `7ce947c`
(PR #8). Execute **7.1 → 7.2 → 7.3 → 7.4**, each with its own task
branch/PR. Start the next from updated main after the preceding task is merged.
Do not start implementation without a new user request. No duration estimates.

## Dependencies, existing foundation and boundaries

- `/overview` already exists as an authenticated SSR route, with the shared shell,
  session/inventory middleware and a real product count. Extend it rather than
  adding another route, layout or analytics service. There is no supplied Overview
  mockup; use the existing Bootstrap/scoped visual language and responsive layout.
- `app/inventory/state.ts` maps Overview to the full products resource and validates
  public product fields. Derive chart groups from that same unfiltered ready data,
  not Products' saved type filter, tab count, a second cache or another API call.
  The API also returns countsByType, but the current client parser does not retain
  them; do not assume that metadata already exists in Vuex.
- Reuse existing route/wake refresh, request-local Vuex, explicit hydration,
  preferences and RU/EN/UK translation mechanisms. No shared SSR user state or
  browser globals during server execution; no app-wide ClientOnly/SSR disablement.
- Existing `POST /api/demo/reset` accepts exactly `{ "confirm": true }` and returns
  `{ "restored": true }`. The server already authenticates, enforces same-origin
  mutations and atomically restores the versioned baseline. Reuse it; do not add
  another reset endpoint, CLI, transaction/seed implementation or baseline copy.
  Contract: [api.md](../api.md); client mutation principles:
  [ADR 0007](../adr/0007-client-mutations-and-inventory-reconciliation.md).
- PostgreSQL remains authoritative. Reset affects shared inventory for every tab
  and user, not sessions/preferences. Other tabs refresh on navigation/wake;
  Socket.io remains the authenticated active-tab counter only.
- No order/product creation/editing, geolocation, directions, warehouse management,
  extra dashboards, search, specification filter or excluded screenshot controls.
  Hosting remains strictly free; deployment/proxy verification belongs to Stage 9.

## Task 7.1 — Overview data summary and lazy product-type chart

Status: Completed locally and merged as `5f581f0` via
[PR #10](https://github.com/hetmanchuk-b/dtt/pull/10).
Depends on completed and merged Stage 6. Chart.js **4.6.3** is selected and pinned;
only bar rendering modules are registered. Full SSR summary, lazy activation,
error/Retry and lifecycle checks passed; see [acceptance evidence](../acceptance.md#task-71-overview-summary-and-lazy-chart).

### Work

- Extend the existing Overview page with a current total and visible textual
  summary of product counts grouped by type. Produce one deterministic grouped
  model from successfully loaded, unfiltered products; keep domain type names
  unchanged and translate only interface text. Counts must agree with the total.
- Keep headings, summary and inventory loading/error/empty states meaningful in
  SSR. Loading/error or an unrelated inventory resource must not masquerade as an
  empty dataset. A saved Products filter must never narrow Overview's counts.
- Select a compatible stable chart library; Chart.js is the initial candidate,
  not a preapproved version. Add only necessary dependencies and preserve pnpm's
  lockfile/workspace/Vuex patch. No unrelated dependency upgrades.
- Dynamically import and initialize the chart only when the Overview widget is
  needed in the browser. Keep chart rendering client-only, not the whole page.
  Give the chart an accessible description or mark it decorative when the visible
  summary provides the complete equivalent. Respect reduced motion and narrow
  layouts; use stable sizing to avoid a collapsing placeholder.
- Update an existing chart instance from current data/locale, destroy it on
  disposal, and ignore late library loads after route leave/logout. Local loading,
  import/render failure and Retry must not hide the SSR/text summary or reset UI.

### Ready when / verification

- Unit/component tests cover grouping, deterministic ordering, empty data, changed
  types, independence from saved filters and readiness/error distinctions.
- Direct authenticated Overview SSR contains real summary data; hydration stays
  stable in all locales. Anonymous access remains protected. No chart library or
  browser global executes server-side.
- Browser checks render the real chart, verify summary agreement, narrow/reduced
  motion behavior, failed import/render recovery, route return and instance/listener
  cleanup. Existing deletion followed by Overview navigation/wake updates counts.
- Production network/build evidence shows chart-library chunks are not fetched on
  Login/Orders/Products, including idle navigation-link prefetch. Keep any necessary
  activation/prefetch adjustment narrow rather than disabling app SSR or all routing.

## Task 7.2 — Lazy demonstration warehouse map

Status: Completed locally and merged as `50d4a7d` via
[PR #11](https://github.com/hetmanchuk-b/dtt/pull/11). Selected Leaflet **1.9.4** and free,
best-effort OSM Standard raster tiles; fictional point: Trafalgar Square,
London (**51.508, -0.128**). Provider policy/constraints:
[ADR 0008](../adr/0008-demonstration-map-and-free-osm-tiles.md).
SSR/lazy/keyboard/failure/Retry/teardown checks passed, including one bounded
real-provider viewport; see [evidence](../acceptance.md#task-72-lazy-demonstration-warehouse-map).

### Work

- Select a compatible stable map library and strictly free tile provider; Leaflet
  with OSM tiles is the initial candidate. Verify current official free-use terms,
  attribution, request/referrer requirements and limits before choosing. Record the
  selected provider, sources, library version and any meaningful trade-off; do not
  promise an SLA or add paid plans/billing requirements as a fallback.
- Choose one fixed public demonstration point, explicitly fictional as a warehouse,
  never a private address. Record its coordinates and readable location in one
  local configuration value. This is test data, not a real facility or user location.
- Keep an SSR-visible text location and test-data label independent of the map.
  Dynamically import map code/styles and initialize only the browser widget when
  needed. Do not fetch map chunks, marker assets or tiles from unrelated routes.
- Show one marker and required visible attribution; verify production marker assets.
  If using OSM tiles, follow their policy, including no bulk prefetch/offline download
  and no overriding required caching/referrer behavior. Never forward app credentials
  to a third-party provider or put secrets in tile URLs.
- Give the map an accessible name and usable keyboard interaction without trapping
  page scrolling/focus. Keep the text fallback available during loading, denied or
  unavailable network and tile/library failures. Local failure/Retry must not break
  the chart, inventory, session or reset controls.
- Remove the map instance and listeners on disposal; guard delayed import/tile work
  after navigation/logout. Do not add geolocation, routing or map management controls.

### Ready when / verification

- Tests cover configuration/test-data text, lazy initialization, error fallback,
  repeated route entry and instance/listener cleanup. SSR/hydration works with map
  browser APIs unavailable; all new interface/status text works in RU/EN/UK.
- Browser checks show the marker, correct configured location and required attribution,
  usable narrow/keyboard behavior and a readable fallback when tile requests fail.
  Use deterministic mocked network failures, plus a bounded real-provider check
  compatible with its policy; no load/bulk/offline tests against the tile service.
- Production build/network checks confirm map code/styles/assets/tiles are deferred
  from Login/Orders/Products, including navigation prefetch. Record actual external
  provider coverage and limits rather than claiming deployment from a local map.

## Task 7.3 — Confirmed shared demo reset and reconciliation

Status: Completed locally and merged as `b35dd98` via
[PR #12](https://github.com/hetmanchuk-b/dtt/pull/12). Existing reset API reused;
local confirmation/uncertainty/read reconciliation, route/session guards and
isolated multi-tab/baseline/concurrency checks passed. Decisions:
[ADR 0007](../adr/0007-client-mutations-and-inventory-reconciliation.md#task-73--shared-demo-reset).
Evidence: [Task 7.3](../acceptance.md#task-73-confirmed-shared-demo-reset-and-reconciliation).

### Work

- Add an authenticated Restore demo data action on Overview. Use a labelled native
  confirmation dialog consistent with the existing deletion pattern. Explicitly
  warn that the shared inventory will be replaced for **every tab and user**;
  cancellation sends no POST. Keep it keyboard-usable, viewport-bounded and translated.
- Reuse the existing cookie/custom-header/JSON contract, bounded request deadline,
  session invalidation and local session-epoch guards. Keep reset mutation state
  local and separate from inventory reads. Prevent duplicate submissions and define
  the same safe pending-dismissal/focus policy as the existing mutation dialog.
- Send `{ confirm: true }` once to the existing endpoint, with no automatic retry.
  Navigation/logout/expiry must clear protected dialog state and ignore old-session
  completions; abort is never evidence that the server rolled back.
- After confirmed success, invalidate pre-reset GETs and the controller's last-ready
  snapshot before loading fresh Overview products. Do not share an in-flight read
  started before the reset or publish a synthetic baseline as if it were a server
  response. A failed follow-up read must not present the pre-reset chart as current:
  distinguish the known reset success from refresh failure and offer read Retry.
- Update the initiating tab's summary/chart from the fresh response. Preserve valid
  preferences; repair a vanished saved type only after a successful full product
  response through the existing mechanism. Fresh reset data may legitimately restore
  IDs removed earlier: no permanent deletion tombstones. On other tabs' refresh,
  revalidate surviving detail/confirmation intent, but never reopen an already
  cleared selection merely because its ID reappears.
- Ordinary rejection must not claim success or optimistically replace data. Treat
  timeout/lost/malformed responses as an uncertain outcome; offer current-inventory
  refresh before any new explicitly confirmed reset. Matching the baseline in a
  later GET cannot prove which reset ran, or that a timed-out POST cannot finish
  later. Do not add an operation-tracking service or report certainty from a snapshot.
- Preserve navigation/wake refresh in other tabs; add no domain socket events or
  reset polling. The server remains responsible for atomic reset/delete ordering,
  exact independent prices and the one baseline shared with initial setup.

### Ready when / verification

- Controller/component tests cover cancel/no POST, pending/double submit, success,
  rejection/401/service errors, uncertainty, failed read reconciliation, focus,
  stale pre-reset GETs and late completions after navigation/logout/session change.
- Isolated browser/API checks restore the exact versioned baseline (six orders,
  twenty products, three types, ownership/dates/exact prices and the empty order),
  then show consistent Overview/Products/Orders state. No public/normal data reset.
- Two-tab checks cover another tab with stale selected details/confirmation/filter,
  reset/delete overlap and subsequent navigation/wake reconciliation. Sessions and
  the connected-tab counter remain valid; no forced global logout or live data push.
- Read and transport failures never leave permanent loading, double mutations,
  stale data labelled current or a false rollback/success claim. Existing transaction
  and rollback checks remain passing against isolated data.

## Task 7.4 — Integration, lazy-loading evidence and stage gate

Status: Completed locally on `codex/overview-stage-gate`, based on updated main
`b35dd98`; publication/squash merge authorized through
[PR #13](https://github.com/hetmanchuk-b/dtt/pull/13) (merge-status source).
All required gates passed, including extended isolated
Chromium session coverage and the full realtime regression. Production artifacts
confirm distinct deferred Chart.js and Leaflet JS/CSS. See
[acceptance evidence](../acceptance.md#task-74-integration-lazy-loading-evidence-and-stage-gate).
Public deployment remains Stage 9; Stages 8–10 are not started.

### Work and verification

- Extend the existing focused browser harness rather than introducing a broad new
  testing framework. Verify direct SSR, protected navigation and the complete
  delete → Overview → reset → Products/Orders flow using isolated sessions/data.
- Inspect production network/build artifacts for chart/map chunk separation:
  ordinary Login/Orders/Products plus automatic navigation prefetch must not load
  widget libraries/tiles; activation on Overview loads only the required widgets.
  Check repeat navigation, late imports, error/Retry and teardown without duplicates.
- Verify chart summary, empty/loading/failure states, local map failures, attribution,
  shared reset warning and uncertain outcomes in RU/EN/UK, narrow viewports,
  keyboard-only interaction and reduced motion. Keep Orders/Products structure intact.
- Preserve SSR isolation/hydration, exact money/date semantics, saved preference
  behavior, HTTP refresh consistency and authenticated active-tab lifecycle.
- Run `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and `pnpm build`.
  Run the extended isolated `pnpm test:session`, plus `pnpm test:db` and
  `pnpm test:api` for reset/delete integrity. Rerun `pnpm test:realtime` for the
  existing socket/session regression gate. Against rebuilt local production run
  `pnpm test:ssr`, `pnpm test:socket` and `pnpm test:secrets` with prerequisites.
- Record commands actually run, provider/policy decisions, lazy-loading artifacts,
  browser coverage and limitations in [acceptance evidence](../acceptance.md).
  Update this stage/index and [HANDOFF.md](../../HANDOFF.md). Deployment remains
  separate; public HTTPS/proxy/free-hosting checks are Stage 9.

### Stage completion gate

- All four tasks and their verification criteria pass. The chart reflects current
  inventory after deletion/reset, the map shows the configured fictional warehouse
  with attribution/fallback, and confirmed reset restores the exact baseline
  atomically with usable failure/uncertain states.
- Widget dependencies remain deferred from unrelated routes; the rest of Overview
  remains useful in SSR and when third-party/browser-only rendering fails.
- Actual evidence, not document creation, a merge or a local build alone, determines
  completion. Later Stage 8 consolidates project-wide coverage; it does not defer
  meaningful tests for this stage. Do not start later stages automatically.

[Back to plan index](index.md).
