# Development handoff

## Current state

**Stages 1–6 are complete locally and merged. Stage 7 is in progress: Tasks
7.1–7.2 are implemented and verified locally; Tasks 7.3–7.4 are not started.**
Task 7.1 is confirmed merged as `5f581f0` ([PR #10](https://github.com/hetmanchuk-b/dtt/pull/10));
Stage 6 gate: `7ce947c` (PR #8); Stage 7 plan: `75b4187` (PR #9).
Task 7.2 publication/squash merge is user-authorized; [PR #11](https://github.com/hetmanchuk-b/dtt/pull/11)
is the source of truth for merge status. Public deployment has not started.
Communicate in Russian; documentation is English.

Implementation branch: `codex/overview-warehouse-map`, based on updated main
`5f581f0`. Initial worktree was clean; preserve any subsequent staged/unstaged
work. Publish/merge through PR #11, not a direct task push to main.
After confirmed merge, update main and remove the task branch.
Scope/status: `docs/implementation-plan/index.md` and
`docs/implementation-plan/stage-07-overview.md`.
Current evidence: `docs/acceptance.md#task-72-lazy-demonstration-warehouse-map`.

## Task 7.2 implementation

- Authenticated Overview now has an SSR-visible, translated fictional warehouse
  label and public location/coordinates, independent of inventory/map readiness.
  One config in `app/inventory/warehouse.ts`: Trafalgar Square, London, UK,
  **51.508, -0.128**, zoom 14. Not a real facility or private/user location.
- Leaflet **1.9.4** stable and types **1.9.21** pinned; no unrelated lockfile
  changes. Browser-mounted import loads the renderer/library/CSS only on Overview.
  One CSS divIcon pin avoids default marker asset detection. Visible linked OSM
  attribution, localized image/map/control labels and keyboard instructions.
- Strictly free, no-key/account/billing OSM Standard raster tiles selected after
  official policy/terms/reference checks. Best effort, limited capacity, no SLA.
  Provider/privacy/attribution trade-offs: ADR 0008. Browser cache/UA/Referer
  preserved; anonymous image CORS, no app credentials, proxy or cache bypass.
  No bulk prefetch, offline download, geolocation, directions or paid fallback.
- Keyboard arrows/+/- and controls work; Tab leaves. Wheel zoom and coarse-pointer
  dragging/pinch disabled to preserve page scrolling; no animated transitions.
  Library/render/tile error and a 15-second tile deadline retain text/chart and
  offer local Retry. Delayed imports/events cannot revive disposed/failed widgets.
- Disposal clears deadline, tile/map events and instance. Browser probes found
  Leaflet remove() leaves its container scroll handler: explicit DomEvent.off fixes
  it. Independent initial P2 (marker was an inert keyboard button) fixed with
  noninteractive image semantics. Follow-up review found no remaining defects;
  reviewers did not run tests independently.
- New unit/real-Leaflet tests and `scripts/check-warehouse-map.mjs` extend existing
  tests/session harness. All regression contexts mock tiles, including incidental
  Overview visits. Optional MAP_REAL_PROVIDER=1 uses a separate un-routed context
  for one bounded actual-provider viewport. No reset UI or task 7.3 work.

## Checks actually run — Task 7.2

- Frozen install, lint, format:check, typecheck, **158 tests / 30 files**, build and
  diff checks passed. Node 26.15.0 / pnpm 12.29.0. Existing css.devSourcemap warning.
- Full isolated Chromium session suite passed on final production build: map
  RU/EN/UK SSR/hydration, actual Leaflet pin/attribution/code/styles, 390px keyboard/
  wheel/no overflow, repeated navigation/native listener cleanup, tile denial,
  failed import/Retry and late imports after navigation/genuine independent logout.
  Existing chart/inventory/deletion/preferences/session/tab-counter checks passed.
- Final production library/adapter `/_nuxt/BegzxC5H.js` (149,743 bytes) and
  `/_nuxt/warehouse-map.B6brusav.css` (14,697 bytes) load on Overview, not idle
  Login/Orders/Products including automatic navigation prefetch; no marker-image or
  tile requests on unrelated routes. Narrow mocked-tile screenshot inspected:
  OS temp `inventory-warehouse-narrow.png` (not a real-provider basemap screenshot).
- One opt-in real OSM check passed: single 390px viewport, four tile requests,
  actual Referer/UA, no app credentials/no-cache headers. No panning, zooming,
  routing or bulk requests. This preceded the final marker image-role-only change;
  final regression deliberately uses mocked tiles instead of repeatedly hitting OSM.
- Docker Desktop was stopped; started it and existing DB, then Compose rebuilt/
  restarted with frozen installs and volume preserved. Rebuilt port-3000 production
  passed test:ssr (30 requests), test:socket and test:secrets. Compose left running.
- Integration wrapper reads ignored `.env` and supplies DATABASE_URL as
  TEST_DATABASE_URL only to the child; secrets never printed. Only random session
  schemas were deleted/reset; normal inventory/public demo untouched.
- Full test:realtime, test:db and test:api not rerun for this UI-only task. No
  Firefox/WebKit, assistive-technology, public HTTPS/proxy/referrer or deployment
  checks. One OSM viewport is not an availability promise. Stage 7 gate is 7.4.

## Contracts and next action

- PostgreSQL is authoritative. One inventory resource; preserve route/wake refresh,
  stale-response guards, exact independent USD/UAH strings, UTC/calendar dates and
  FK transactions. Vuex stays request-local with explicit hydration.
- JWT remains HttpOnly/eight hours/server-validated. Session coordination and
  Socket.io's authenticated active-tab-only lifecycle are unchanged.
- Next: complete the authorized squash merge of PR #11, then update main and
  remove the task branch. Confirm PR status first if resuming. Begin 7.3 only
  with a new user request and fresh implementation branch.
  Reuse transactional reset endpoint and session/mutation guards. Never infer a
  timed-out POST's completion from a GET. Do not begin later tasks automatically.
- Local stack: http://localhost:3000/login; host PostgreSQL localhost:5433,
  Compose db:5432. Secrets remain in ignored `.env`. Ordinary shutdown is
  `docker compose down`, never `-v`. Submission also needs a short deployed-app video.
