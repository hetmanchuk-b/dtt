# ADR 0004: Cookie JWT with persistent browser-session revocation

Status: Accepted

## Context

Stage 3 requires one public demo account, eight-hour JWTs, protected inventory
REST, same-origin mutations, and logout that ends all tabs of one browser without
ending another browser's access. Existing sockets must stop authorizing after
logout/expiry. UI and active-tab counting belong to later stages.

## Decision

- The public account is `demo` / `demo-inventory-2026`. Commit a salted scrypt
  digest, not a plaintext password comparison. Verify with scrypt N=32768, r=8,
  p=3 and timingSafeEqual. Username/password input lengths are bounded. Limit
  hashing to two concurrent operations and twenty login attempts per minute in
  this single application process; return 429 with Retry-After when exceeded.
  This modest demo-wide limit is not a distributed or per-user security service.
- Sign JWTs with JOSE HS256 and the existing server-only JWT_SECRET. Require the
  exact issuer (`inventory-demo`), audience (`inventory-app`), subject (`demo`),
  JWT header type, integer iat/exp and a UUIDv4 session identifier (`sid`). Enforce
  exactly eight hours, no future iat, no clock tolerance, and no automatic renewal.
  Explicit successful login issues a fresh session; no refresh token exists.
- Set a host-only `inventory_session` cookie with HttpOnly, Path=/, SameSite=Lax,
  Max-Age=28800 and matching Expires. Secure is based on the configured APP_ORIGIN
  HTTPS scheme, not untrusted forwarded headers. Local HTTP omits Secure. Never
  return the JWT in a JSON response or expose it through Web Storage/SSR payloads.
- Store UUID, family UUID, retired flag and expiry in PostgreSQL `auth_sessions`.
  Every protected API/socket authentication requires both a valid JWT and a matching
  unexpired, non-retired row. Never store JWT plaintext. Logout deletes the entire
  family before clearing the cookie/reporting success. Revocation survives process
  restarts. Expired rows are pruned on login. Inventory reset never touches sessions.
  No user/role/registration subsystem is introduced.
- A successful login with a previous valid cookie consumes that identifier once
  and creates a replacement in the same family. Concurrent login with that cookie
  returns 409 LOGIN_SESSION_CHANGED for the loser without Set-Cookie, never an
  orphaned second session. Retain the retired identifier until expiry: logout may
  already carry that old cookie while the new login response is in flight, and
  must revoke the replacement too. A family-scoped transaction advisory lock
  serializes rotation and logout. Expiry cleanup commits before family locks to
  avoid lock-order inversion. Separate browser contexts receive independent families.
  Multiple tabs share the cookie/family and are revoked together; replay of a
  retired/revoked JWT is rejected. Future UI must serialize initial cookieless
  login across tabs (there is no server-side browser identity before cookies exist).
  Requests authorized before a concurrent logout may finish; logout does not
  attempt to cancel already-running transactions.
- All mutations (including login/logout) require exact Origin=APP_ORIGIN and
  `X-Inventory-Request: 1`. Reject cross-site Fetch Metadata. JSON-body endpoints
  require application/json and an object no larger than 4096 bytes, including
  chunked requests. No permissive CORS is configured. Missing Origin is rejected,
  not silently trusted; future server-side mutations must forward these explicit
  trusted headers. SameSite is additional defense, not the sole CSRF protection.
- Each protected route calls the shared server authentication helper independently
  of future UI guards. Responses are private/no-store, including errors. Return
  only explicit status/code envelopes; never expose driver/JOSE diagnostics. Return
  safe errors directly rather than invoking Nuxt's thrown-404 renderer, which
  replaces Cache-Control. Future authenticated SSR can use the same session
  validator; route guards and client cross-tab navigation remain Stage 4 work.
- Socket.io requires the exact configured handshake Origin, validates the HttpOnly
  cookie against PostgreSQL, joins a session room and disconnects at JWT expiry.
  The Nitro logout/login code emits a process-local revocation event, and the
  runtime immediately disconnects the associated room. Bounded-by-token-lifetime
  tombstones cover revocation racing an already-authorized handshake and are
  pruned every minute. No domain-data broadcast or active-tab counter is added.
- Share only the lazy infrastructure pool across the Nitro-bundled and directly
  imported runtime modules using a process-global Symbol. Maximum remains five
  connections total. This is not request/user state; Vuex remains request-isolated.
  Both runtime and Nitro shutdown can close the pool idempotently.
- Order detail reads use a repeatable-read, read-only transaction so totals and
  product membership have one snapshot even during reset/delete. Product responses
  include the related order title, current types and counts grouped by type from
  one committed read. Prices retain Stage 2's precision-safe string contract.
- Demo reset requires the explicit JSON object `{ "confirm": true }` before using
  Stage 2's atomic reset primitive. A later UI must show the shared-database warning
  and collect user confirmation; an HTTP flag alone is not that UI.

## Consequences and boundaries

One application service/process owns sockets and revocation events; multi-instance
fanout would need additional infrastructure and is not in scope. The PostgreSQL
session record makes revocation durable without storing JWT plaintext. Database
failure rejects authenticated access safely (503 for HTTP; generic unauthorized
socket error); health remains DB-independent.

This stage exposes server capabilities, not an application login screen or SSR
route guards. Frontend cross-tab logout propagation, inventory UI and tab counting
must be implemented in their planned stages. The existing proof screen remains
public and contains no inventory/session data. Actual deployed TLS and browser
cookie behavior still require deployment/browser verification.

## References

- https://github.com/panva/jose/blob/main/docs/jwt/verify/functions/jwtVerify.md
- https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
