# ADR 0007 — Confirmed client mutations and inventory reconciliation

- Status: Accepted
- Date: 2026-12-18

## Context

Task 5.3 connects the existing transactional DELETE endpoint to Orders. A request
can finish on the server even after its response is lost or the client aborts.
Independent list/detail reads and overlapping browser wake events must not revive
removed data, strand confirmation loading, or apply an old session's completion.
The single Vuex inventory resource remains the read model for Products/Overview;
PostgreSQL remains authoritative and Socket.io remains outside domain refresh.

## Decision

- Keep confirmation/read/submit/error/uncertain state local in an injected
  `order-deletion` controller, separate from inventory loading. Verify the target's
  existing detail contract before enabling DELETE, including product ownership and
  count. Revalidate after relevant successful list refreshes; failed list refreshes
  produce a retryable confirmation error rather than a permanent loading state.
- Submit once, with the existing eight-second deadline, same-origin HttpOnly cookie
  and request header, no automatic retry. While pending, disable user dismissal and
  repeat submission. Navigation/session invalidation still clear protected content
  and abort work; abort never implies rollback. Guard completions with operation
  revision plus the existing session controller's public local revision getter.
  That epoch is not a credential, stored preference or SSR payload field.
- Treat protected API 401 as invalidation and 404 as authoritative absence. A normal
  rejection preserves the list and requires a new detail read before retry. A lost
  response or malformed success is explicitly uncertain: offer a read/reconciliation
  action, not another DELETE. Fresh existence permits a new explicit confirmation;
  absence closes the stale target. These reads cannot prove that an earlier
  timed-out server operation will never finish later; database idempotence/404 and
  subsequent authoritative refresh remain the recovery contract.
- On confirmed success/absence, cancel pre-mutation inventory requests and remove
  the order/owned products from the local public snapshot immediately. Retain one
  last successful snapshot inside the request-local inventory controller so a wake's
  temporarily cleared list can apply that known outcome. Reconciliation preserves
  the updated view on failure and returns a boolean outcome for an explicit warning
  and retry. Ordinary navigation/wake behavior is refined by the user-requested
  smooth-refresh decision below. Auth invalidation/disposal discards the snapshot.
- No persistent cache or permanent deletion tombstones: a later fresh server read
  may legitimately show restored baseline IDs. Products and the current Overview
  count refetch on navigation/wake; the future chart must derive from that product
  data, not independent mutation counters.
- Share same-resource in-flight list reads and one overlapping wake burst. Observe
  hidden→visible generations separately: a new return invalidates pre-hide reads
  and starts fresh validation/loading rather than joining an old snapshot. Resolve
  the destination after session validation, keep existing listener cleanup, and add
  no polling or domain socket broadcasts.
- Use native `dialog.showModal()` for top layer, inert background and native focus
  containment; no custom focus trap or dialog roles. Safe Cancel receives initial
  focus. `closedby="none"` during submission has a cancel-event guard for browsers
  without that attribute. Native close restores an existing invoker; repair focus
  only when refresh/deletion removed it. Stable status content receives focus before
  pending/retry controls disappear. Use CSS overscroll containment with progressive
  degradation, not root overflow locking. No invoker-command/polyfill dependency.

## Task 7.3 — Shared demo reset

- Reuse `POST /api/demo/reset` with exactly `{ confirm: true }`, the same deadline,
  cookie/custom-header protocol, local mutation controller and session epoch.
  No new endpoint, baseline copy, cache or domain socket broadcast is introduced.
  A native translated confirmation explicitly warns that inventory is shared by
  every tab/user; safe Cancel receives initial focus, pending dismissal is blocked
  and read Retry retains stable focus. Modern Web Guidance informed native dialog
  semantics and progressive overscroll containment without root scroll locking.
- A confirmed `{ restored: true }` response is different from deletion: call
  `inventory.clear()` to cancel earlier GETs **and discard lastReady**, then load
  full products without preserve. Never publish a synthetic baseline. A failed
  read retains a known reset-success notice but no pre-reset chart; Retry is GET.
- Timeouts, lost/malformed responses, unexpected statuses and **all 5xx responses**
  are uncertain, including 503. A database failure can mean rollback, but a lost
  COMMIT acknowledgement can also be wrapped as 503: the client cannot distinguish
  them. Ordinary validation/origin/rate rejections do not mutate the read model;
  401 invalidates the session. Never render internal response diagnostics.
- On uncertainty, explicitly warn that any retained snapshot may be stale. Require
  an explicit fresh read (clear old GETs/snapshot first) before enabling a separate
  **new** confirmation. Read success does not prove that the earlier reset ran,
  rolled back, finished or cannot finish later, even if it matches the baseline.
  Preserve the unknown-outcome warning after reading; no automatic mutation retry
  or operation-tracking service. Navigation/logout discards local protected state.
- Revoke mutation intent in `onBeforeRouteLeave`, before destination middleware
  awaits its GET, not just at unmount. Disable and guard open/submit/read throughout
  that wait so a new reset cannot cancel the destination read either. On a matching
  failed navigation, unlock and restore Overview's products resource; do not unlock
  for an older failed navigation while a newer destination is pending. Remove the
  route-completion hook on disposal.
- Other tabs retain normal navigation/wake refresh: revalidate surviving selected
  details/confirmation and repair missing saved types only after successful full
  product reads. Never reconstruct a selection that was already cleared when a
  baseline ID reappears. Existing reset/delete transaction ordering stays server
  owned. No persistent deletion tombstones or forced session/counter reset.

## User-requested smooth inventory refresh

- Keep the last ready committed resource mounted during ordinary same-resource
  refresh. Separate public `activity` metadata from the displayed ready data;
  successful reads replace it, failed refreshes keep it with an explicit translated
  may-be-outdated warning and GET Retry. Show a quiet status only after 200ms of
  continuous pending activity; keep it visible across validation/read metadata
  updates. Fast refreshes do not replace rows or move focus. Initial/no-snapshot
  reads, confirmed/uncertain reset reconciliation and auth invalidation still clear
  data and use blocking loading/error states. No automatic POST retry or TTL.
- During client navigation, prepare/validate one temporary response without
  replacing the committed resource. Register exact navigation identity in Nuxt
  global middleware **before** named session/inventory awaits, including an unknown
  session. Intent alone fetches/publishes nothing; loading and committing still
  require validated authentication. Old resumed middleware cannot reclaim a newer
  destination. Commit only the matching successful router completion; discard
  failed/cancelled/redirected stages. If visibility invalidated a prepared response,
  fetch fresh rather than publishing it. Resume an interrupted old read on a
  cancelled departure instead of leaving a permanent pending state.
- Resolve wake work against that pending destination, not the intentionally old
  displayed resource. Coalesce overlapping work with its in-flight/prepared result;
  a new hidden→visible generation explicitly invalidates pre-hide work. Session
  invalidation, clear/reset and disposal discard protected stages/snapshots;
  mutations invalidate pre-mutation work before updating the known local outcome.
  Revision/abort guards remain. An error from the destination becomes
  that page's error, never an unrelated resource shown under a new heading.
- Nuxt's out-in transition can keep the outgoing subtree after router confirmation.
  Each workspace therefore retains a temporary outgoing **presentation** until
  unmount, including its slot data; this is not a cache for later route visits.
  Drop it on session invalidation/changed expiry. Block outgoing selection,
  confirmation, detail retry and close/Escape actions, cancel old detail/mutation intent,
  and unlock only the matching failed departure. The old Orders page-level clear
  is replaced by this workspace guard so details do not vanish during the wait.
- Preserve a ready selected detail during successful background revalidation;
  discard it on blocking invalidation, 401, missing selection and disposal. Keep
  confirmation revalidation independent and authoritative before DELETE. Repair
  saved product types only from a successful full response, not read metadata or
  frozen outgoing data; retain an explicit option for pending/failed filter intent.
- There is still one committed inventory resource, one bounded transient navigation
  stage and the existing last-ready mutation fallback, not per-route persistent
  caches, KeepAlive, domain sockets, polling or Web Storage inventory. PostgreSQL,
  HttpOnly JWT validation, exact money/date parsing and lazy widget boundaries are
  unchanged. Modern Web Guidance informed restrained loading semantics and motion
  behavior without adding a spinner library or unsupported UI dependency.

## Pre-Stage-10 Task D — Individual product deletion

- Add protected product GET/DELETE with existing same-origin/header/session and
  safe-error contracts. Read current product/ownership before confirmation; delete
  exactly that product, never its parent. Return the parent summary in the same
  transaction. Empty parents remain with zero products and exact zero totals.
- Take an orders ROW EXCLUSIVE table lock before locking the parent row and
  deleting the child. This matches existing order cascade/reset lock ordering;
  the shared reset table lock cannot interleave partial data or deadlock by
  holding product table locks while waiting on our parent. Serialize deletions
  within one parent, with concurrent repeats resolved as success/404.
- Share a product-deletion controller/native dialog workflow between Products and
  opened Orders. Cancellation, dismissal, session invalidation, same-page query
  updates and route leave revoke intent; pending mutations cannot be submitted
  twice or dismissed through UI controls. Late GET/DELETE responses carry both
  operation revision and session context checks. Modern Web Guidance informed
  native modality, safe Cancel focus, pending `cancel` fallback and scroll containment.
- All 5xx/lost/malformed success outcomes are uncertain. A Check action performs
  GET only. A still-present product keeps confirmation disabled and the unknown
  warning; a later server completion remains possible. New deletion requires a
  separate close/reopen confirmation. A 404 establishes absence and reconciles.
  Do not infer rollback from cancellation or turn a check into a DELETE retry.
- On confirmed removal, invalidate pre-mutation inventory/detail reads, remove only
  the known product, retain its order/selection, and apply returned authoritative
  order-list totals. Rebuild retained opened-order totals from remaining exact
  minor-unit strings while fetching fresh detail/list data. Failed reconciliation
  keeps the known outcome, warns about other stale data and retries only reads.
  No persistent tombstones/cache, schema migration, dependency or domain socket
  broadcast. Existing reset baseline and future order/product creation are unchanged.

## Pre-Stage-10 Task E — Order creation

- Add protected `POST /api/orders` with strict bounded title/description/calendar
  day input. Map the selected day to UTC midnight, including years below 0100;
  never infer the selected day from a browser timezone conversion. The native
  form defaults to the browser's current local day only when opened.
- Migration 003 gives orders a sequence default, initialized above existing IDs
  and reserved baseline IDs 1–6. Baseline inserts remain explicit; reset never
  rewinds the sequence, so old shared created-order URLs cannot select a later
  created order after reset. Insert/read summary share a transaction and existing
  table locks serialize insertion against reset. No baseline mutation or extra
  domain socket event is introduced.
- On acknowledged 201, cancel pre-mutation reads, add the returned empty summary
  to the request-local inventory model, then open B's selected-order query and
  refetch. Retain the acknowledged row on failed reads with a separate GET Retry.
  Query updates, route leave, session invalidation and disposal revoke form intent
  and ignore late responses. Navigation does not roll back an in-flight insert.
- Creation is not idempotent. Block duplicate submission and all automatic POST
  retries. All lost/malformed/unexpected/5xx results are uncertain. Checking
  invalidates older list reads and fetches current orders only; it never guesses
  the created row by a matching title/date, selects it or unlocks Create. Keep the
  unknown warning after checking, requiring close/reopen for another attempt.
- Modern Web Guidance informed native modality, semantic labelled required fields,
  interaction/submit validation, stable pending focus and progressive scroll
  containment without a new UI dependency. Other tabs retain navigation/wake
  refresh; the active-tab-only socket contract remains unchanged.

## Pre-Stage-10 Task F — Product creation in a fixed order

- Use protected `POST /api/orders/:id/products`, with strict nested body validation
  and the URL as the only owner source. Initially kept integer serial numbers
  (superseded by the string-serial decision below) and the three established domain
  types, even when current inventory is empty.
  New/Used is required and defaults to New; warranty dates and exact independent
  price inputs begin empty. No uploads, reassignment, new types or editing.
- Shared validation parses decimal strings into bigint minor-unit **strings**,
  bounded by PostgreSQL bigint, without Number arithmetic. Calendar warranty days
  support years 0001–9999 and inclusive end >= start. Fix UTC rendering's 0–99 year
  remapping so newly selectable low warranty years display the day/year actually
  stored. Migration 004 generates product IDs above existing/reserved baseline IDs;
  reset never rewinds the sequence or changes its baseline.
- Take the orders table lock before parent row locking and child INSERT, matching
  delete/reset ordering. Read the created product and complete order contents/
  exact totals within that same transaction. Return both in 201 so the initiating
  UI can immediately publish an authoritative snapshot, not combine stale child
  rows with a fresh count/total. Missing parent is a recoverable 404.
- Cancel old inventory/detail reads before publishing the acknowledged summary and
  full detail. Retain that acknowledged detail on failed reconciliation until a
  successful authoritative detail read; distinguish a read warning/GET Retry from
  another creation. Clear it on selection/session changes, reset or disposal.
  Move focus to stable detail content before a preserve-read removes its warning
  Retry, even while status remains ready. Other tabs/Products/Overview keep the
  existing navigation/wake refresh; Socket.io still carries no domain changes.
- Reuse E's early navigation-intent guard for both creation forms; session
  validation must not leave an old product POST able to win over new query intent.
  Disable opening another form during that wait and ignore late session/revision
  results. All lost/malformed/unexpected/5xx outcomes stay uncertain; fresh list/
  detail checking is GET-only and cannot identify/prove completion or unlock POST.
  A separate close/reopen is required. No idempotency service or automatic retry.
- Modern Web Guidance informed native modal semantics, labelled required controls,
  nonintrusive validation, keyboard focus and scroll containment without root
  scroll locking or a new dependency.

## User-requested string serial identifiers

- Serial numbers are identifiers, not arithmetic values. The user explicitly
  replaced the inherited integer constraint with strings. Keep them non-unique as
  in the reference, but preserve case, letters, hyphens, interior text, leading
  zeroes and long numeric values; trim only surrounding whitespace.
- Use one shared required-string validator, bounded to 1–255 UTF-16 units like
  HTML maxlength. Reject NUL/unpaired surrogates and numeric JSON rather than
  coercing them. Creation input, transport responses, detail types/parsers and
  acknowledgement comparisons all use the normalized string without Number.
- Immutable migration 005 converts the existing column via `serial_number::text`,
  dropping the inherited numeric constraint first and adding a text-length check.
  Count astral Unicode as two UTF-16 units in SQL too, so stored data respects the
  API/form bound. Do not replace rows, reset data, change ownership/IDs/prices or
  rewind sequences. Baseline serials become strings with the same visible values.
- Keep the native text input, removing numeric keyboard/pattern restrictions and
  disabling automatic identifier correction/capitalization. Localized hints/errors
  describe text input. Wrap long identifiers in order details on narrow screens.
  Modern Web Guidance informed these input semantics; no new dependency, editing
  workflow, domain socket event or mutation retry policy is introduced.

## Consequences

- Failed/uncertain mutations do not optimistically delete data, and late work
  cannot repopulate invalidated views. Known successful deletions survive a failed
  reconciliation; other retained rows are explicitly labelled potentially stale.
- Cross-tab inventory consistency is eventual through navigation/wake, not live
  broadcasting. A second tab can safely encounter an already deleted target.
- Native modal behavior includes browser-chrome focus stops. Closed dialogs render
  no confirmation content; SSR and ordinary page heading selectors stay unchanged.
- Evidence is Chromium/local HTTP only. `closedby` and non-scrollable overscroll
  containment have browser-support limitations; native modality remains the base.
  No Firefox/WebKit or real assistive-technology validation is claimed.
