# Stage 3 — Authentication and protected REST API

Status: Completed locally. See [acceptance.md](../acceptance.md#stage-3),
[API contract](../api.md) and [ADR 0004](../adr/0004-cookie-jwt-and-session-revocation.md).
Login UI, authenticated page SSR, explicit cross-tab UI propagation and initial
cookieless login coordination remain Stage 4; active-tab counting remains Stage 6.

## Work

- Provide the configured demo account with a securely verified password. Document
  the public demo credentials separately from server secrets.
- Implement login, current-session lookup and logout.
- Issue a signed JWT in an HttpOnly cookie with the agreed validity period.
  Validate signature, expiration and expected claims on the server.
- Configure cookie attributes for deployed HTTPS and local development; enforce
  same-origin protection for mutations and validate socket origins.
- Define a session identifier so logging out one browser disconnects its tabs
  without terminating sessions in other browsers. Choose the minimum server-side
  invalidation mechanism required to enforce this behavior.
- Protect REST endpoints independently of frontend route guards.
- Implement these API capabilities; final route spelling may follow Nuxt
  conventions:

| Capability                                | Proposed endpoint            |
| ----------------------------------------- | ---------------------------- |
| Login                                     | `POST /api/auth/login`       |
| Current session                           | `GET /api/auth/session`      |
| Logout                                    | `POST /api/auth/logout`      |
| Orders with counts and independent totals | `GET /api/orders`            |
| An order and its products                 | `GET /api/orders/:id`        |
| Delete an order and its products          | `DELETE /api/orders/:id`     |
| Products, optionally filtered by type     | `GET /api/products?type=...` |
| Restore the shared demo dataset           | `POST /api/demo/reset`       |
| Lightweight application health            | `GET /api/health`            |

- Validate identifiers, filters and request bodies. Return consistent error codes
  and HTTP statuses; let the frontend translate error codes into messages.
- Derive chart counts from existing inventory data rather than adding an
  unnecessary analytics subsystem.
- Handle missing/already deleted orders and database errors without exposing
  internal details.

## Ready when

- Unauthenticated requests cannot read inventory or perform mutations.
- Successful deletion/reset is atomic; failed operations cannot leave a partial
  result.
- Expired or invalid JWTs are rejected and logout has the agreed browser scope.
- A focused API smoke check covers authentication, list/detail, deletion and reset
  against an isolated database, never the public demo database.

[Back to plan index](index.md).
