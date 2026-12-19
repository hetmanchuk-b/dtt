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
  and retry. Ordinary navigation/wake failure retains its previous clear/error
  behavior. Auth invalidation/disposal discards the snapshot.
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
