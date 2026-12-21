# ADR 0010 — Query-based selected orders and bounded login return

- Status: Accepted
- Date: 2026-12-21

## Context

Pre-Stage-10 Task B makes a product's related order shareable. In-memory selection
cannot survive reload/paste/history. The existing request-local inventory reader
owns cross-page navigation and browser wake refresh; detail requests must not
revive old selections or invalidate a newer authenticated session.

## Decision

- Use `/orders?order=<id>` as the selection source of truth and the target of native
  Products links. Accept only a scalar canonical positive PostgreSQL integer ID,
  matching the existing protected API (maximum 2147483647). Duplicate, malformed,
  noncanonical and out-of-range values do not select an order.
- Push history for user open/switch/close actions. Preserve unrelated query/hash
  when changing selection. Replace invalid or authoritatively missing selection,
  retaining the existing translated missing-order notice and recovery behavior.
  Back/Forward drives the same detail controller and abort/revision guards.
- Load initial selected details with Nuxt request-local AsyncData and the existing
  cookie-authenticated API/allowlisted parser. Hydrate the public snapshot into
  the local detail controller without another initial GET. Bind the short-lived
  reader to AsyncData cancellation, session invalidation and captured session
  context; even an abort-ignoring old 401 cannot revoke a newer session.
- Reuse a ready Orders list for same-page query/history changes, using one shared
  predicate in global navigation ownership and named inventory middleware. Never
  bypass pending cross-page ownership. Normal page navigation, wake refresh and
  mutations keep existing reconciliation rules; there is no permanent data cache.
- Carry only a validated selected ID through `/login?order=<id>`, not a return URL.
  Both authenticated login-route visits and successful login use the same bounded
  Orders destination builder. Unknown redirect/returnTo values never control a
  destination. Ordinary login and explicit UI logout keep their plain Orders/login
  defaults; session expiration may preserve current selected-order intent.
- Keep requests, focus recovery, exact prices/dates, shared DB authority and
  active-tab-only sockets unchanged. Do not add endpoint, schema, dependency,
  credentials in URLs or Web Storage authentication state.

## Consequences

- Links support native keyboard/new-tab behavior and selected content is present
  in authenticated SSR. A missing order returns to the list without a broken URL.
- URL selection is public intent, not authorization. Protected SSR/API validation
  remains mandatory; login cannot be used as a general redirect mechanism.
- Same-page selection does not imply a full list refetch. Details still use the
  protected API, and page navigation/browser wake refresh shared inventory.
