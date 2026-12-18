# ADR 0006 — Request-local locale, preference reconciliation and browser clock

- Status: Accepted
- Date: 2026-12-18

## Context

RU/EN/UK must work in authenticated SSR and the public login screen. The first
visit is Russian; saved language and the future product-type filter use Web
Storage. Servers cannot read localStorage or know the browser's local timezone.
Cookie/storage disagreement must not produce hydration warnings or shared state.

## Decision

- Vuex preferences are created per request and explicitly hydrated with session
  and inventory. Dictionaries are immutable-by-convention message data, not
  mutable shared user state. Unknown keys use a safe translated fallback.
- SSR accepts only `ru`, `en`, `uk` from the non-sensitive `inventory_locale`
  cookie; otherwise it uses `ru`. Browser language headers and query parameters
  do not override that decision. Locale-dependent session pages remain private/
  no-store and vary on Cookie through the existing session middleware.
- The client hydrates the server snapshot unchanged. Only after `app:mounted`
  does a valid `inventory:locale` localStorage value override the SSR locale.
  Missing/invalid/unreadable storage retains that SSR locale. The resolved value
  is mirrored to localStorage and a one-year, Path=/, SameSite=Lax locale cookie.
  Writes are best-effort; denied storage/cookies do not break in-memory choices.
  The cookie intentionally is JavaScript-readable and is never authentication.
- `inventory:product-type` stores only `all`, `Monitors`, `Laptops` or `Keyboards`.
  Missing/invalid/unreadable values become `all`. Validation happens before Vuex
  updates and persistence; there is no filter cookie or control in Task 4.3.
  Stage 5 handles a saved known type absent from current inventory. Logout does
  not erase non-sensitive preferences. Cross-tab live preference synchronization
  is not required; each mounted tab keeps its own current choices.
- All visible shell/login/validation/API messages use the request-local locale.
  Product/order titles and product-type domain values remain unchanged. Money
  remains exact decimal text, never converted through Number for localization.
- Warranty values stay `YYYY-MM-DD` strings. Formatting uses an explicit UTC
  surrogate and an Intl UTC formatter only as a presentation adapter; calendar
  values never become browser-local instants or acquire timezone drift. Creation
  instants are rendered as localized UTC dates and labeled UTC, preserving stable
  server/client output. No Temporal arithmetic/polyfill is needed for this adapter.
- The TopMenu clock renders a translated stable SSR placeholder and starts only
  after mount. Intl uses the browser's timezone and `hourCycle: h23`; seconds tick
  once per second. No ticking live region announces every second. The interval
  and wake listeners are removed before unmount; wake uses the actual current time.
- Navigation is a semantic inline disclosure, not an ARIA application menu. It
  supports keyboard activation/Escape, route close and focus recovery on resize.
  Route completion focuses main content. Route transitions and component entry
  use short opacity/transform effects only when reduced motion is not requested;
  unsupported entry-transition features degrade to the final static state.

## Consequences

- A cookie/storage disagreement can produce an intentional post-mount language
  change, but never an initial hydration mismatch. With storage unavailable the
  cookie still supplies a saved SSR language if the browser permits cookies.
- Clock and browser timezone do not enter serialized SSR state. Dates and money
  retain their domain semantics across locales, requests and local timezones.
- New UI text must use the dictionary; future filter UI must use the validated
  preference service rather than reading/writing arbitrary storage values.
