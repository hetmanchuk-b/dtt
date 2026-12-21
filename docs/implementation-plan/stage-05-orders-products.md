# Stage 5 — Orders and Products

Status: Completed locally (2026-12-18). Tasks 5.1–5.3 and the Stage 5 gate passed.
See [Task 5.3 and stage-gate evidence](../acceptance.md#task-53-and-stage-5-gate).
Tasks 5.1–5.2 are merged (`c75b6ff`, `83eaf99`); Task 5.3 merge status is separate
from local acceptance. Stage 6 and public deployment have not started.

## User-requested post-stage refinement

Smooth inventory refresh is implemented/verified locally on
`codex/smooth-inventory-refresh` (base `e253cb1`); publication/squash merge is
user-authorized. [PR #15](https://github.com/hetmanchuk-b/dtt/pull/15) is the
merge-status source. Ordinary wake reads
retain the ready list with delayed status/error feedback; client navigation stages
the destination while retaining the outgoing presentation. Initial/reset/auth
clearing, fresh HTTP reads and mutation guards remain. This supersedes the earlier
ordinary clear/error presentation described below, not the Stage 5 acceptance
history or functional scope. See
[follow-up evidence](../acceptance.md#smooth-inventory-refresh-follow-up) and
[ADR 0007](../adr/0007-client-mutations-and-inventory-reconciliation.md#user-requested-smooth-inventory-refresh).

## Later pre-Stage-10 scope additions

The user subsequently requested order/product creation, individual product
removal, related-order links and other refinements in the
[eight-item follow-up plan](pre-stage-10-refinements.md). Those explicit requests
supersede the relevant historical exclusions below, not the original Stage 5
acceptance evidence. The follow-ups are recorded only, not implemented.

## Dependencies, boundaries and existing foundation

- Stages 1–4 are complete locally. Reuse the authenticated layout, request-local
  Vuex inventory, SSR hydration, session invalidation, RU/EN/UK messages, exact
  decimal prices, UTC date adapters and validated preference persistence.
- Existing contracts: `GET /api/orders`, `GET /api/orders/:id`,
  `GET /api/products`, `DELETE /api/orders/:id` in [api.md](../api.md). The server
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

## Task 5.1 — Orders layout and selected-order details

Status: Completed locally (2026-12-18). Depends on completed Stage 4.
See [verification evidence](../acceptance.md#task-51); merge status is separate
from local acceptance.

### Work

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

### Ready when / verification

- Direct Orders visits still render the real list in SSR with no hydration
  warnings. Selection, switching, close and retry work with keyboard and pointer.
- Empty orders, long titles and exact fractional totals remain readable; narrow
  layouts stack correctly. Verify against screenshots 1 and 2 with exclusions.
- Unit/component tests cover detail parsing, ownership, selection races, cleanup,
  404/401/service failure and both date formats in all locales. Browser checks
  cover panel placement, focus and route/logout races with delayed responses.

## Task 5.2 — Products table and persisted type filter

Status: Completed locally (2026-12-18). Depends on Task 5.1 and its shared
presentation helpers. See [verification evidence](../acceptance.md#task-52).
Task 5.1 was merged as `c75b6ff`; Task 5.2 merge status remains separate from
local acceptance.

### Work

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

### Ready when / verification

- All three types and `all` filter correctly; reload and login preserve valid
  preferences. Disappearing types, empty data and unavailable storage are usable.
- Product/order titles and decimal prices remain unchanged. Check warranty dates
  in a browser timezone west of UTC, all three locales and long product titles.
- Unit/component tests cover filtering, counts, fallback timing and persistence;
  browser checks cover hydrated preferences, SSR, narrow scrolling and screenshot
  3 alignment. No extra inventory request is sent merely for a filter change.

## Task 5.3 — Confirmed deletion, refresh consistency and stage gate

Status: Completed locally (2026-12-18), including the Stage 5 completion gate.
Depends on Tasks 5.1 and 5.2. See [evidence](../acceptance.md#task-53-and-stage-5-gate)
and [ADR 0007](../adr/0007-client-mutations-and-inventory-reconciliation.md).

### Work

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

### Ready when / verification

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

## Stage completion gate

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

[Back to plan index](index.md).
