# Development handoff

## Current state

**Stages 1–5 are complete locally**, including Tasks 5.1–5.3 and the Stage 5 gate.
Stage 6 and deployment have not started. Communicate in Russian; docs are English.
Do not start Stage 6 without a new user request.

Tasks 5.1–5.3 are confirmed merged into main as `c75b6ff` (PR #2), `83eaf99`
(PR #3) and `6eb3b3e` (PR #4), respectively. Task 5.3 merge was confirmed from
Git/main history during plan publication. Inspect `git status --short` and
preserve existing work before editing.
Scope/status: `docs/implementation-plan/index.md` and its per-stage files; current evidence:
`docs/acceptance.md#task-53-and-stage-5-gate`.

## Task 5.3 implementation and paths

- `OrderList.vue` now has per-order delete buttons. `OrderDeleteDialog.vue` uses
  native `showModal()` with labelled warning, current order title/product count,
  safe Cancel autofocus and bounded viewport scrolling. Native modal semantics/
  focus containment, no custom trap/inert tree. Closed dialog has no confirmation
  content. Pending DELETE disables repeat actions/user dismissal, with closedby
  plus a cancel-event guard; navigation/auth invalidation still clear protected UI.
- `app/inventory/order-deletion.ts`: injected local controller/state separate from
  inventory reads. Existing detail parser verifies ownership/count before enabling
  DELETE; background ready data revalidates confirmation. Failed background list
  loads produce recoverable modal error/Retry instead of permanent loading.
- Transport reuses the eight-second deadline, cookies and X-Inventory-Request;
  never auto-retries DELETE. 401 invalidates auth, 404 is recoverable absence,
  rejection preserves the list and requires re-reading details. Lost/malformed
  responses are uncertain: Check outcome reads/reconciles before another explicit
  delete attempt. Abort is never proof of rollback. A server commit can precede
  client timeout/navigation/logout.
- `OrdersWorkspace.vue` integrates completion notices, local removal, reconciliation
  warning/retry and detail/confirmation lifecycle. Known successful deletion clears
  stale selected details immediately. Stable dialog status receives focus before
  submitting/Retry/Check controls disappear; native close restores a surviving
  invoker, otherwise the refreshed row or Orders heading is the fallback.
- `app/inventory/controller.ts` now receives a state getter, shares same-resource
  pending loads and returns boolean success. `removeOrder` cancels older GETs and
  removes owned rows from the public snapshot. One controller-local last-ready
  snapshot handles a temporarily cleared wake; preserve-mode reconciliation keeps
  known deletions if refetch fails. Ordinary load/error behavior is unchanged.
  Clear/dispose forgets the snapshot. Later fresh reset data may restore IDs.
- `app/inventory/wake.ts` coalesces one overlapping focus/pageshow/visibility burst.
  A new hidden→visible generation invalidates pre-hide requests, not shares an old
  snapshot. `app/plugins/inventory.ts` reuses the existing three listeners and
  destination-aware lookup and disposes the coordinator with those listeners.
- `app/session/controller.ts` exposes its existing local revision via contextVersion:
  a non-credential epoch for ignoring stale mutation completions/new confirmations.
  No new serialized session/storage state or authentication mechanism.
- No backend/API/dependency/lockfile changes. Existing transactional PostgreSQL FK
  cascade remains authoritative. No chart/map/reset/counter UI, creation/editing,
  product deletion or domain socket events were added. Decisions: ADR 0007.

## Checks actually run for Task 5.3 / Stage 5 gate (2026-12-18)

- Frozen install, lint (no warnings), format:check, typecheck,
  **114 tests / twenty-one files**, production build passed.
  Node 26.15.0 / pnpm 12.29.0. Existing css.devSourcemap deprecation remains.
- Controller/component tests cover cancellation, counts/ownership, pending/repeat
  submits, 403/404/401/503, uncertainty/reconciliation, session epochs, stale/aborted
  responses, failed refresh without resurrection, wake generations/coalescing,
  focused Retry/Check removal and background-list failure recovery.
- Full isolated Chromium session/Orders/Products/preferences suite passed with
  `scripts/check-deletion.mjs`: actual populated/empty cascade/exact totals,
  two-tab DELETE 404, native keyboard/cancel/pending Escape, RU/EN/UK and narrow
  sizing, failed and uncertain outcomes (before send/after commit), failed
  reconciliation + late pre-delete GET, new visibility cycle/external deletion,
  Products vanished-type repair/Overview count, late DELETE after navigation and
  real logout in an independent session. No browser runtime/hydration errors.
- Reviewed desktop confirmation against reference 4, plus refreshed Orders and
  Products artifacts against references 1–3. Narrow viewport and reduced motion
  remain covered. Generated screenshots are in OS temp, not Git.
- Independent review found wake-generation, permanent modal-loading and Retry-focus
  defects; fixed and covered. Read-only follow-up found no new concrete defects.
  Browser assertions now allow native browser-chrome Tab stops and fallback focus
  after refresh removed an invoker. Navigation/wake regression correctly expects
  one shared destination GET, not the previous duplicate request.
- Isolated DB/API checks passed. Integration scripts load the ignored local env,
  set TEST_DATABASE_URL from local DATABASE_URL in memory, and never print secrets.
  The destructive browser helper additionally checks the random session schema
  name before deleting/resetting anything. Schemas/processes were cleaned up;
  normal/public inventory was not destructively tested or reset.
- Docker rebuilt/restarted with frozen installs, volume preserved. Production
  test:ssr (30 mixed locale/auth/anonymous requests), test:socket and test:secrets
  passed. Formatting/diff checks passed. Acceptance evidence has commands/limits.

## Existing contracts to preserve

- Vuex state is request-local and explicitly hydrated. One list resource at a time;
  Orders details/confirmation state stays local. Route/wake refetches Products and
  the current Overview count. Future chart derives from that same product data.
- Orders: selection/details, two UTC creation-date formats, exact independent
  USD/UAH totals, native close/Escape/Retry focus, stale response guards. Keep
  selection intent through temporary null/idle list state; revalidate on ready.
- Products: semantic scrollable table and locally filtered full inventory, validated
  preferences only. Repair absent saved type only on successful full product data,
  not null/pending/error/non-product resources. Titles/types/money unchanged.
- SSR locale uses validated cookie or Russian; SSR product filter is all. Restore
  preferences only after root mount AND initial route hydration (ADR 0006), or
  saved filters can mutate SSR rows mid-hydration. No filter cookie/live preference
  synchronization. Missing/denied storage is safe; logout preserves preferences.
- JWT remains HttpOnly, server-validated, eight hours/no renewal. Web Locks serialize
  initial cookieless login; unavailable locking blocks new login, not logout, but
  occupied-lock timeouts are not bypassed. Broadcast/storage/poll/wake propagate
  session changes. Login noscript stays text-only. Auth decisions: ADRs 0004–0006.
- PostgreSQL authoritative, exact independent prices, product.order ownership,
  atomic cascade/reset, durable browser-scoped JWT families. Mutation/CSRF/API
  contracts: docs/api.md. Single Nitro/Socket.io HTTP server: runtime/server.mjs.
  Socket role is active tabs only; health never accesses DB or establishes sockets.

## Local setup, limits and next action

Compose is running at http://localhost:3000/login; host PG localhost:5433,
internal db:5432. Normal volume preserved. Startup never migrates/seeds or
rewrites data. Ordinary shutdown: docker compose down without -v.
Secrets stay only in ignored .env; never print/commit them.

Stage 5 is verified locally and merged; deployment is pending.
The plan now lives in `docs/implementation-plan/index.md` plus one file per stage.
Stage 6 is documented in `docs/implementation-plan/stage-06-active-tabs.md` as
**6.1 server counter → 6.2 client integration → 6.3 integration checks/stage gate**,
each with a separate branch/PR after the preceding merge. This is planning only;
Stage 6 implementation has not started. Navigation references were updated; the
stale overall plan summary now agrees with the completed local Stages 1–5.
Documentation checks passed: `pnpm format:check`, `git diff --check` and a local
link/content check (11 plan files, 60 local link targets; Stages 1–5 and 7–10
preserved except heading levels, relocated links and index backlinks). No runtime
checks were rerun for this documentation-only change. Changes are on
`codex/docs-stage-plans`; publication and merge are user-authorized and pending
confirmation from Git/main history.

Next is **Task 6.1: authenticated server counter**, after a new implementation
request and prerequisite merge confirmation. Later stages own Overview
chart/map/reset UI and free deployment; public proxy/WebSocket checks stay Stage 9.

- Chromium/local HTTP evidence only: no Firefox/WebKit, real assistive-technology,
  public HTTPS or hosting checks. Native closedby/non-scrollable overscroll support
  varies; see ADR 0007. Secret scan checks exact configured values only.
- Hosting stays strictly free. Assignment transcription, reference app.js and all
  screenshots are versioned; PDF removed after transcription. Submission also
  needs a short deployed-app demonstration video (original assignment page 3).
