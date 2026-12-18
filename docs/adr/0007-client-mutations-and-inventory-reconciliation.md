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
