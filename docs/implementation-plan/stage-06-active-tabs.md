# Stage 6 — Authenticated active-tab counter

Status: Completed locally (2026-12-19). Tasks 6.1–6.3 and the stage gate passed.
Tasks 6.1–6.2 are merged; Task 6.3 is not yet merged. See
[Task 6.3 and stage-gate evidence](../acceptance.md#task-63-and-stage-6-gate),
[Task 6.1 evidence](../acceptance.md#task-61) and
[Task 6.2 evidence](../acceptance.md#task-62).
Local acceptance is separate from merge status. Execute **6.1 → 6.2 → 6.3**,
each as a separately verifiable task with its own branch/PR. Start each subsequent task from updated main after the preceding
task is merged. Do not start implementation without a user request.

## Dependencies and boundaries

- Stages 1–5 are complete locally; confirm prerequisite merge status before
  implementation. Reuse the single production Nitro/Socket.io HTTP server,
  existing JWT/session validator, server-side revocation and session cleanup hooks.
- Reuse the existing client session lifecycle and cross-tab logout/expiry
  coordination. Do not introduce a second authentication or propagation mechanism.
- Count authenticated application tabs with active connections globally within
  the single application instance. Each tab counts separately; background tabs
  remain counted while connected. The login page never counts.
- Socket.io carries the active-tab counter only. Do not broadcast inventory
  mutations; retain the agreed HTTP navigation/wake refetch behavior.
- Keep JWTs in HttpOnly cookies, never client state, messages or Web Storage.
  Preserve server origin validation and request-isolated SSR state.
- Local production verification belongs here. Public HTTPS/proxy and hosting
  verification remains [Stage 9](stage-09-deployment.md).

## Task 6.1 — Authenticated server counter and connection lifecycle

Status: Completed locally (2026-12-18). Depends on the existing runtime and
authentication foundation. See [verification evidence](../acceptance.md#task-61).
Merged into main as `d283dd4` (PR #6).

### Work

- Replace the initial socket proof with JWT/session-authenticated connections,
  reusing the existing server validator and origin policy. Reject missing,
  invalid, expired or revoked credentials without counting the connection.
- Define a minimal authoritative count event contract for the client. Count
  authenticated active connections and publish counts on connect, disconnect and
  session invalidation; never accept a client-reported total.
- Disconnect already-connected sockets when their JWT expires; handshake
  validation alone is insufficient. Use server-side session invalidation to end
  all sockets in the logged-out browser family, without affecting other browsers.
- Handle disconnects, reconnects and server shutdown without duplicate counts or
  leaked expiry timers/listeners. A vanished connection may remain counted until
  Socket.io heartbeat detection completes; do not promise immediate detection.
- Update the existing socket smoke check for authenticated connections rather
  than retaining an anonymous proof path.

### Ready when / verification

- Focused server tests/checks cover rejected handshakes, authoritative join/leave
  totals, established-connection expiry, revoked-session rejection, browser-scoped
  logout, reconnect and cleanup.
- A logout/revocation racing with connection establishment cannot leave an
  unauthorized counted socket. JWT expiry removes a connected tab without another
  client request or voluntary disconnect.
- A local production smoke check proves an authenticated WebSocket upgrade on the
  same HTTP server/port as Nuxt. Anonymous monitoring/health requests do not count.

## Task 6.2 — Client lifecycle and counter presentation

Status: Completed locally (2026-12-19). Depends on completed and merged Task 6.1.
See [verification evidence](../acceptance.md#task-62).
Merged into main as `b0cf6b6` (PR #7).

### Work

- Connect once per authenticated application tab, using the existing session
  lifecycle. Keep browser globals out of SSR and avoid a socket on the login page.
- Integrate logout, expiry and cross-tab invalidation with existing coordination
  and cleanup hooks. Clear protected counter state and disconnect promptly;
  server-side enforcement from 6.1 remains authoritative.
- Display server-authoritative counts in the authenticated shell with RU/EN/UK
  text. Distinguish unknown/connecting/disconnected state from a real zero; do not
  keep a stale total looking live after losing the connection.
- Handle reconnects and server restarts without accumulating connections or
  handlers. Guard late events from a previous connection/session and clean up
  listeners/connections on invalidation and disposal. Do not disconnect merely
  because a tab becomes hidden or navigates between protected pages.
- Preserve SSR request isolation and hydration stability; do not serialize a
  process-global live count as request-shared user state.

### Ready when / verification

- Unit/component tests cover authenticated-only connection creation, duplicate
  prevention, count events, unavailable/zero presentation, reconnect, stale events,
  logout/expiry and listener cleanup.
- Browser checks verify the shell display, protected-route navigation, background
  tabs and existing cross-tab logout propagation without a second coordination
  mechanism. Login, SSR and hydration have no socket-related runtime warnings.
- Existing session/preferences/inventory behavior remains unchanged; no inventory
  socket events or unrelated UI features are added.

## Task 6.3 — Multi-tab integration verification and stage gate

Status: Completed locally (2026-12-19), including the Stage 6 completion gate.
Depends on completed and merged Tasks 6.1 and 6.2. See
[verification evidence](../acceptance.md#task-63-and-stage-6-gate). Changes are on
`codex/test-active-tab-counter-gate`; not yet merged.

### Work

- Extend focused browser/socket checks to exercise the integrated production
  application. Use isolated sessions/data where needed; never print credentials
  or destructively test the public demo.
- Verify two authenticated tabs count as two; another independent browser context
  adds a third. Include a background tab, a login page and health requests.
- Verify tab close, same-browser logout, established JWT expiry and reconnect.
  Logging out one browser must remove its connections while another browser stays
  authenticated and counted.
- Exercise network loss/restoration and server restart, allowing the documented
  heartbeat timeout for vanished connections. Verify convergence to the current
  authoritative count without duplicate sockets, events or listeners.
- Verify actual WebSocket upgrade against the local production server, not only
  development or HTTP polling. Public hosting/proxy checks remain Stage 9.
- Record commands actually run, outcomes and limitations in
  [acceptance evidence](../acceptance.md); update task/stage status and
  [HANDOFF.md](../../HANDOFF.md).

### Stage completion gate / verification

- All three tasks and their verification criteria pass, including real browser
  multi-tab and independent-browser-session checks of count, logout, expiry and
  reconnect. Monitoring never changes the counter.
- Run `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` and
  `pnpm build`. Against the rebuilt local production service run `pnpm test:ssr`,
  `pnpm test:socket` and `pnpm test:secrets` with their documented prerequisites.
  Run the extended focused browser/session checks; retain isolated API checks
  when authentication/session integration changes.
- Document browser coverage, heartbeat timing and unverified external conditions.
  A local build, passing unit tests or a merge alone does not complete the stage
  or establish public deployment.

[Back to plan index](index.md).
