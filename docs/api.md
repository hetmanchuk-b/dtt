# Stage 3 API contract

Orders, Products and Overview require authentication in both navigation and SSR;
the root redirects to Orders or Login. Inventory endpoints require a valid
HttpOnly session cookie independently of frontend navigation. Use same-origin
requests; do not read/store JWTs in application JavaScript or Web Storage.

## Public demo credentials

- Username: `demo`
- Password: `demo-inventory-2026`

These are intentionally public demonstration credentials, **not** JWT_SECRET or
database credentials. Server secrets stay in ignored environment configuration.

## Request rules

All POST/DELETE requests, including login and logout, require:

- `Origin`: exactly the configured APP_ORIGIN (no trailing slash).
- `X-Inventory-Request: 1`.
- A session cookie except login; logout is idempotent for missing/invalid cookies.

Login/reset also require `Content-Type: application/json` and a JSON object, at
most 4096 bytes. Cross-site requests are rejected; no permissive CORS is enabled.
All API responses below use `Cache-Control: private, no-store`. Health is the
exception: public, lightweight, with no database access or socket connection.

## Endpoints

| Method | Path              | Input / success response                                                            |
| ------ | ----------------- | ----------------------------------------------------------------------------------- |
| POST   | /api/auth/login   | `{ "username": "demo", "password": "demo-inventory-2026" }` → `{ user, expiresAt }` |
| GET    | /api/auth/session | `{ user, expiresAt }`                                                               |
| POST   | /api/auth/logout  | No body required → `{ "loggedOut": true }`                                          |
| GET    | /api/orders       | `{ orders: [...] }`                                                                 |
| GET    | /api/orders/:id   | `{ order: { ...summary, products: [...] } }`                                        |
| DELETE | /api/orders/:id   | `{ "deleted": true }`; also deletes all owned products atomically                   |
| GET    | /api/products     | `{ products: [...], types: [...], countsByType: [{ type, count }] }`                |
| POST   | /api/demo/reset   | `{ "confirm": true }` → `{ "restored": true }`                                      |
| GET    | /api/health       | `{ "status": "ok" }`                                                                |

`user` is `{ "id": "demo", "username": "demo" }`. `expiresAt` is a UTC ISO
instant. JWT lifetime is eight hours, without refresh/automatic renewal. Login
sets HttpOnly, SameSite=Lax, host-only Path=/ cookie `inventory_session`; HTTPS
configuration adds Secure. Logout revokes the browser session in PostgreSQL and
disconnects its sockets across tabs, leaving other browsers authenticated.
The Task 4.1 UI explicitly propagates logout and serializes initial cookieless
login with Web Locks. New login fails closed if locking is unavailable; storage
notices/polling provide logout-notification fallbacks (see ADR 0005).
Rotation of an existing cookie is atomic:
parallel login returns one success and one `409 LOGIN_SESSION_CHANGED` without
changing the winner's cookie. On 409, refetch the current session; if none exists,
logout to clear stale cookie context before an explicit new login attempt.
Even logout carrying the old rotated cookie revokes its replacement family.

Order summaries include `id`, `title`, `description`, `date`, `productCount` and
`totals: { USD: "100.10", UAH: "2600.05" }`. An empty order has zero count and
`"0.00"` for both totals. Product objects retain the reference fields and include
`orderTitle`. `order` is the owning order ID. `price[].value` and totals are
**decimal strings**, not floating-point numbers. Warranty boundaries use
`YYYY-MM-DD` calendar dates; creation dates use UTC ISO instants.

`GET /api/products?type=Monitors` filters returned products. Known filter values
are `Monitors`, `Laptops`, `Keyboards`; a known type with no current products
returns an empty list. `types` and `countsByType` always describe current inventory,
not only the selected type. Unknown/empty/repeated filters or extra query keys
are invalid. Orders list accepts no query keys. IDs must be canonical positive
PostgreSQL integers (maximum 2147483647).

Reset affects the shared inventory for **every tab and user**. The future UI must
warn explicitly and confirm before sending the request. It restores the one
baseline atomically, but does not revoke sessions. Missing/already deleted orders
return 404; clients should refetch rather than treating stale data as fatal.

## Errors

Responses use the correct HTTP status and a stable code, without internal details:

```json
{
  "statusCode": 401,
  "message": "UNAUTHENTICATED",
  "data": { "code": "UNAUTHENTICATED" }
}
```

| HTTP | Code                        | Meaning                                                      |
| ---- | --------------------------- | ------------------------------------------------------------ |
| 400  | INVALID_BODY                | Invalid JSON/object/credential input                         |
| 400  | INVALID_ORDER_ID            | Invalid order identifier                                     |
| 400  | INVALID_QUERY               | Unsupported orders-list query                                |
| 400  | INVALID_PRODUCT_TYPE        | Invalid product filter/query                                 |
| 400  | RESET_CONFIRMATION_REQUIRED | Reset body must be exactly `{ confirm: true }`               |
| 401  | INVALID_CREDENTIALS         | Incorrect demo login                                         |
| 401  | UNAUTHENTICATED             | Missing, invalid, expired or revoked session                 |
| 403  | ORIGIN_FORBIDDEN            | Origin/custom-header/Fetch Metadata failure                  |
| 404  | ORDER_NOT_FOUND             | Order missing or already deleted                             |
| 409  | LOGIN_SESSION_CHANGED       | Existing session was rotated/revoked by a concurrent request |
| 413  | BODY_TOO_LARGE              | JSON body exceeds 4096 bytes                                 |
| 415  | JSON_REQUIRED               | Expected application/json                                    |
| 429  | LOGIN_RATE_LIMITED          | Demo-wide login limit; Retry-After: 60                       |
| 503  | SERVICE_UNAVAILABLE         | Database/internal failure, details hidden                    |

The UI translates codes into RU/EN/UK; API status/code contracts remain unchanged.
Locale preference/SSR precedence is documented in ADR 0006. Socket.io currently emits
`foundation:ready` only after authenticated connection. It rejects missing/foreign
Origin, invalid/revoked/expired cookies and disconnects established sockets at
expiry or logout. The active-tab counter is still deferred to Stage 6.
