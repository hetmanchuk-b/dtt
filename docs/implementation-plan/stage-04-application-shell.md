# Stage 4 — Application shell, SSR, localization and preferences

Status: Completed locally (2026-12-18). All three tasks and the stage gate passed.
See [Task 4.1 evidence](../acceptance.md#task-41),
[Task 4.2 evidence](../acceptance.md#task-42) and
[Task 4.3 evidence](../acceptance.md#task-43). Three separately verifiable tasks follow.
Execute in dependency order: **4.1 → 4.2 → 4.3**. Completing one task does not
complete the stage. Record each task's actual checks in [acceptance.md](../acceptance.md)
and update [HANDOFF.md](../../HANDOFF.md) with the next task.

## Task 4.1 — Login, session lifecycle and cross-tab coordination

Status: Completed locally (2026-12-18). Depends on completed Stage 3.
See [acceptance evidence](../acceptance.md#task-41) and
[ADR 0005](../adr/0005-client-session-coordination.md).

### Work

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

### Ready when / verification

- Correct login navigates to Orders; invalid credentials, pending submission and
  failures have usable states. Repeated submission does not issue duplicate logins.
- Direct unauthenticated visits cannot expose protected content. Expiry requires
  another login; server errors do not silently discard a valid session.
- Browser checks cover two tabs sharing a session, coordinated initial login,
  concurrent-session conflict recovery and logout/expiry propagation. A separate
  browser remains authenticated. Exercise the chosen channel fallback.
- Unit/component tests cover session transitions and listener cleanup; tokens
  remain absent from client state, SSR payloads and Web Storage.

## Task 4.2 — Authenticated layout, routes and inventory SSR

Status: Completed locally (2026-12-18). See [evidence](../acceptance.md#task-42).

### Work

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

### Ready when / verification

- Direct visits/reloads and client navigation work for all three protected routes;
  Orders and Products contain actual initial inventory in returned SSR HTML.
- Authenticated/unauthenticated concurrent requests cannot observe each other's
  session or inventory. Empty data and failed requests do not leak stale data.
- No browser globals run during SSR and hydration produces no warnings. Tests
  cover explicit hydration and preserve request-isolation evidence.

## Task 4.3 — Localization, preferences and shell interaction states

Status: Completed locally (2026-12-18). See [evidence](../acceptance.md#task-43).

### Work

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

### Ready when / verification

- All three languages work for login, shell and errors; first visit is Russian.
  Saved settings restore and invalid/unavailable storage degrades safely.
- Different SSR locale requests stay isolated. Cookie/localStorage disagreement,
  local timezone and clock initialization do not cause hydration warnings.
- Component/browser checks cover keyboard navigation, narrow-screen menu,
  reduced motion, loading/error/empty states and timer/listener cleanup.

## Stage completion gate

- All three tasks and their verification criteria are satisfied; direct visits
  render authenticated SSR content without leaking session, inventory or locale
  state across requests. No browser globals execute server-side.
- Run the quality gates from AGENTS.md: lint, formatting, typecheck, unit/component
  tests and production build. Rerun SSR, socket and secret checks against production;
  retain isolated API checks when session integration changes.
- Record actual outcomes and remaining limits in acceptance evidence and handoff.
  Do not mark the stage complete merely because routes or documents exist.

[Back to plan index](index.md).
