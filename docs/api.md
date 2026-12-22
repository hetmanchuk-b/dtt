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

Login/reset/order/product creation also require `Content-Type: application/json`
and a JSON object. Login/reset allow at most 4096 bytes; order creation allows
16384 bytes and product creation 8192 bytes. Cross-site requests are rejected; no permissive CORS is enabled.
All API responses below use `Cache-Control: private, no-store`. Health is the
exception: public, lightweight, with no database access or socket connection.

## Endpoints

| Method | Path                     | Input / success response                                                              |
| ------ | ------------------------ | ------------------------------------------------------------------------------------- |
| POST   | /api/auth/login          | `{ "username": "demo", "password": "demo-inventory-2026" }` → `{ user, expiresAt }`   |
| GET    | /api/auth/session        | `{ user, expiresAt }`                                                                 |
| POST   | /api/auth/logout         | No body required → `{ "loggedOut": true }`                                            |
| GET    | /api/orders              | `{ orders: [...] }`                                                                   |
| POST   | /api/orders              | `{ title, description?, date: "YYYY-MM-DD" }` → 201 `{ order: { ...summary } }`       |
| GET    | /api/orders/:id          | `{ order: { ...summary, products: [...] } }`                                          |
| DELETE | /api/orders/:id          | `{ "deleted": true }`; also deletes all owned products atomically                     |
| POST   | /api/orders/:id/products | Required product fields → 201 `{ product, order: { ...summary, products: [...] } }`   |
| GET    | /api/products            | `{ products: [...], types: [...], countsByType: [{ type, count }] }`                  |
| GET    | /api/products/:id        | `{ product: { ...referenceFields, orderTitle } }`                                     |
| DELETE | /api/products/:id        | `{ "deleted": true, order: { ...summary } }`; deletes only this product, keeps parent |
| POST   | /api/demo/reset          | `{ "confirm": true }` → `{ "restored": true }`                                        |
| GET    | /api/health              | `{ "status": "ok" }`                                                                  |
| HEAD   | /api/health              | 200 with no response body; same DB-free process health as GET                         |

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

Reset affects the shared inventory for **every tab and user**. Overview's native
confirmation warns explicitly before sending one request. It restores the one
baseline atomically, but does not revoke sessions. Confirmed success reloads fresh
inventory; a failed follow-up read is retried separately. Timeout/lost/malformed
or 5xx responses are uncertain (even 503 cannot rule out lost COMMIT confirmation).
A later GET is only a current snapshot, never proof that an earlier POST finished
or cannot finish later. A new reset requires read reconciliation and a new explicit
confirmation; see [ADR 0007](adr/0007-client-mutations-and-inventory-reconciliation.md). Missing/already deleted orders
return 404; clients should refetch rather than treating stale data as fatal.

### Individual product deletion (Task D)

Read the current product before confirming DELETE. The server deletes only that
row in a transaction and returns the updated parent summary (including exact,
independent currency totals). An empty parent remains with zero count/totals.
Acquire the parent/order table lock before product row locks, matching cascade/
reset ordering; concurrent repeat deletion yields one success and one 404.
Missing products, including products removed by parent deletion, return 404.

After success/absence, cancel older reads, remove the known product locally, apply
any returned parent summary, and refetch relevant inventory/details. Other tabs
refresh on navigation/wake; Socket.io broadcasts no domain changes. A timeout,
lost/malformed success or any 5xx is uncertain, not rollback. **Check outcome**
sends only GET: absence confirms removal, presence cannot prove the original
DELETE has finished. Keep the destructive action disabled and require closing/
reopening for a separate new confirmation. Never automatically repeat DELETE.

### Order creation (Task E)

The body accepts only `title`, optional `description` and `date`; query keys and
client-assigned IDs/products are rejected. Trimmed title is required (1–255 UTF-16
code units); description defaults to an empty string (maximum 2000). NUL/unpaired
surrogates are invalid. Date is an existing calendar day, exactly `YYYY-MM-DD`,
years 0001–9999, stored at UTC midnight without shifting the selected day.

Migration 003 adds sequence-generated IDs above the reserved baseline range and
existing IDs. Reset never rewinds the sequence. Creation inserts and reads the
empty summary transactionally: zero products and `"0.00"` for each independent
currency. Existing reset locking serializes insertion against baseline restore.

The plus action opens a native localized form with the browser's current local
calendar day. Confirmed success cancels old reads, adds the returned summary and
opens `/orders?order=<id>`, preserving unrelated query/hash. Read failure retains
the known created order and offers GET Retry. Other tabs refresh on navigation/
wake. Lost/malformed/unexpected/5xx results are uncertain: checking performs a
fresh GET only, leaves Create disabled, and cannot establish the earlier POST's
outcome. Close/reopen is required for a separate attempt; creation is not an
idempotent endpoint and is never automatically retried.

### Product creation (Task F)

`POST /api/orders/:id/products` fixes ownership to its canonical URL order ID.
Body/query keys cannot assign the parent, generated ID, photo or timestamp.
All body fields below are required, with no extra top-level or nested keys:

```json
{
  "title": "Manual product",
  "type": "Monitors",
  "serialNumber": "001-AB-CZ",
  "isNew": 1,
  "guarantee": { "start": "2024-02-29", "end": "2030-01-01" },
  "price": { "USD": "0.10", "UAH": "9.99" }
}
```

Trimmed title is 1–255 UTF-16 units, without NUL/unpaired surrogates. Types are the
existing `Monitors`, `Laptops`, `Keyboards` domain choices, including when inventory
is empty; no type creation. Serial number is a required **string**, trimmed at the
edges, 1–255 UTF-16 units, without NUL/unpaired surrogates. Letters, hyphens,
leading zeroes and long numeric strings are preserved (e.g. `"000001"`,
`"001-AB-CZ"`, `"900719925474099312345"`). Numeric JSON values are rejected, not
coerced; all product GET/POST/detail responses also return strings. Serial numbers
need not be unique. Condition is numeric 0/1 (Used/New). Warranty boundaries are
real `YYYY-MM-DD` days, years 0001–9999, with end not before start.

Prices are **strings**, independent by currency, using a dot and at most two
fractional digits (e.g. `"0"`, `"0.1"`, `"0.10"`); no negatives, exponent notation,
whitespace or leading zeroes except zero. Each price is bounded by PostgreSQL
bigint minor units, maximum `"92233720368547758.07"`. Responses normalize to exact
two-decimal strings; no floating-point conversion or exchange-rate calculation.

Migration 004 adds monotonic product IDs above existing IDs and reserved baseline
1–20. Reset never rewinds them or changes its baseline. Parent-first locking and
one transaction serialize insert/read against child deletion, parent cascade and
reset; missing parent returns 404 ORDER_NOT_FOUND. Photo uses the standard local
placeholder, specification is empty, default currency USD, creation date server-owned.
The 201 includes both the created product and the full authoritative order snapshot.
Migration 005 converts existing integer serials to text without replacing rows,
changing IDs/ownership/prices, resetting data or rewinding sequences. Its text-length
constraint counts UTF-16 units consistently with the form/API, including astral
Unicode. Demo seed/reset returns the same visible serial values as strings.

The opened-order action uses a native localized modal: New by default, prices and
warranty days empty/required. Acknowledged success keeps the current URL/selection,
updates the summary/details immediately, cancels old reads and refetches. Failed
follow-up reads retain acknowledged contents and offer GET Retry. Other tabs,
Products and Overview follow navigation/wake refresh, not domain socket events.
Lost/malformed/unexpected/5xx results remain uncertain; current-data checking sends
only fresh GETs and does not unlock creation or prove the earlier POST finished.
Close/reopen is required for another attempt; no automatic POST retry or editing.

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
| 400  | INVALID_BODY                | Invalid JSON/object/credential/creation input                |
| 400  | INVALID_ORDER_ID            | Invalid order identifier                                     |
| 400  | INVALID_PRODUCT_ID          | Invalid product identifier                                   |
| 400  | INVALID_QUERY               | Unsupported orders-list query                                |
| 400  | INVALID_PRODUCT_TYPE        | Invalid product filter/query                                 |
| 400  | RESET_CONFIRMATION_REQUIRED | Reset body must be exactly `{ confirm: true }`               |
| 401  | INVALID_CREDENTIALS         | Incorrect demo login                                         |
| 401  | UNAUTHENTICATED             | Missing, invalid, expired or revoked session                 |
| 403  | ORIGIN_FORBIDDEN            | Origin/custom-header/Fetch Metadata failure                  |
| 404  | ORDER_NOT_FOUND             | Order missing or already deleted                             |
| 404  | PRODUCT_NOT_FOUND           | Product missing, already deleted or removed with its parent  |
| 409  | LOGIN_SESSION_CHANGED       | Existing session was rotated/revoked by a concurrent request |
| 413  | BODY_TOO_LARGE              | JSON exceeds endpoint byte limit (4096/8192/16384)           |
| 415  | JSON_REQUIRED               | Expected application/json                                    |
| 429  | LOGIN_RATE_LIMITED          | Demo-wide login limit; Retry-After: 60                       |
| 503  | SERVICE_UNAVAILABLE         | Database/internal failure, details hidden                    |

The UI translates codes into RU/EN/UK; API status/code contracts remain unchanged.
Locale preference/SSR precedence is documented in ADR 0006.

## Socket.io active-tab contract

The production HTTP server also serves Socket.io at `/socket.io/`, using the
root namespace `/`. The handshake requires the exact configured Origin and the
HttpOnly `inventory_session` cookie. JWT validation and PostgreSQL session lookup
are shared with HTTP authentication. Missing/invalid/expired/revoked credentials
and database failures produce the generic `UNAUTHENTICATED` connection error;
foreign/missing Origin is rejected at the transport boundary.

The server emits **`tabs:count`** with the sole payload `{ "count": number }`:

- `count` is a non-negative safe integer representing admitted, authenticated,
  currently connected application sockets in the single application instance.
  Pending/rejected handshakes and HTTP health requests never contribute.
- Every admitted connection receives the current count, including itself. All
  admitted clients receive updated counts after a join, disconnect or session
  invalidation. Multiple tabs sharing a cookie count separately. Background tabs
  remain counted while connected. No recipient remains when the last socket leaves.
- Client-reported totals are ignored. The event contains no session identifiers,
  credentials or inventory data. `foundation:ready` has been removed.
- Expiry disconnects established connections without client cooperation; logout
  disconnects the affected browser family through existing server revocation.
  Another browser remains connected. Revocation and expiry are rechecked before
  connection admission to cover an in-flight handshake.
- Reconnects authenticate again and replace departed connections. Server restart
  starts with no active connections; persistent session revocation still applies.
  A lost connection can remain counted until heartbeat detection completes.
- A disconnected/connecting client has an **unknown** count, not an authoritative
  zero. Counter state is ephemeral, not a persistent database or SSR inventory value.

### Client lifecycle and presentation

Task 6.2 implements one client-only, same-origin WebSocket connection per
authenticated tab on a protected route. WebSocket handshakes send Origin and the
HttpOnly cookie implicitly; no token or session ID is read by browser JavaScript.
There is no polling fallback: same-origin polling GETs can omit Origin, which
this server deliberately rejects. Client handlers are installed once, not on
every reconnect. Protected-route navigation and hiding a tab retain the socket;
login/anonymous/unknown sessions never open one.

A request-local Vuex `tabCounter` holds only status and a validated public count.
SSR and its explicit hydration snapshot always use `{ status: "idle", count: null }`.
The client starts only after root mount and suspended-route hydration finish.
Only a validated `tabs:count` on the current connected socket makes the count
live. Connect/reconnect waits for that event; disconnect/error clears the previous
total immediately. The RU/EN/UK header distinguishes connecting, unavailable and
live zero, without automatic live-region announcements for passive count changes.

Socket.io owns transport reconnection/backoff. Middleware denial and server-forced
disconnect do not automatically reconnect: a single cancellable retry per tab
reuses the existing session controller's authoritative refresh, with exponential
backoff from one to thirty seconds. Only a successful validation reconnects;
service errors retain existing session policy rather than being treated as logout.
In-flight validation is shared through the existing session controller. No second
cross-tab channel, token renewal or independent authentication is introduced.

Existing logout/expiry invalidation clears counter state, listeners, retry timers
and the socket. Changed public expiry metadata replaces the connection; a local
connection identity guards late events and validation completion from an older
session. App/HMR disposal performs the same cleanup. No domain-data broadcasts
or inventory refresh changes are introduced. The local Task 6.3 gate verifies
real browser WebSocket upgrades, silent frame loss through the default heartbeat,
recovery/two server restarts, logout and established JWT expiry; see
[acceptance evidence](acceptance.md#task-63-and-stage-6-gate). Public hosting/proxy
verification remains Stage 9.
