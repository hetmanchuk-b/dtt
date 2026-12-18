# Inventory demonstration

Nuxt 4 / Vue 3 / TypeScript / Vuex / Bootstrap / PostgreSQL / Socket.io.
Stages 1–4 are implemented locally: runtime, PostgreSQL domain layer, cookie-JWT
authentication, protected REST, cross-tab session lifecycle and an authenticated
RU/EN/UK shell. Orders/Products render real read-only inventory through SSR and
isolated Vuex hydration; Overview currently shows a product count. The shell has
language persistence, a browser-local 24-hour clock, responsive keyboard navigation
and reduced-motion-aware transitions. `/` redirects to Orders or Login.
Task 5.1 adds the Orders desktop layout, two UTC creation-date formats and
keyboard-accessible selected-order details (beside the list, below it on narrow
screens), with independent loading/retry and stale-request cancellation.
Task 5.2 adds the semantic Products table with a persisted local type filter,
explicit total/filtered counts and keyboard-usable scrolling. Confirmed deletion
and refresh consistency remain Task 5.3; deployment is pending.

Public demo credentials and endpoint/error contracts: [API guide](docs/api.md).

## Requirements and setup

Use Node.js 26.15.0, pnpm 12.29.0 and Docker Compose. Preserve the committed
lockfile, workspace configuration and Vuex patch.

```bash
pnpm install --frozen-lockfile
```

Copy `.env.example` to ignored `.env`. Set a local PostgreSQL password and matching
`DATABASE_URL`, and a JWT signing secret with at least 32 non-padding characters.
Never commit `.env` or print its contents. JWT_SECRET signs the eight-hour session
cookies; it is distinct from the intentionally public demonstration password.

- Host database: `localhost:5433/inventory` (user `inventory`).
- Inside Compose: `db:5432`; Compose supplies the application database URL.
- Local application origin: `http://localhost:3000`.

### Local production stack

```bash
docker compose up --build -d
# Explicit first-time database preparation (not part of ordinary startup):
docker compose exec app node scripts/database.mjs migrate
docker compose exec app node scripts/database.mjs seed
```

Open <http://localhost:3000/login>. Login requires Web Locks in a secure context
(HTTPS or trustworthy localhost); unavailable/denied locking fails closed with a
message rather than risking parallel first logins. Existing sessions can still
log out when the API is absent or explicitly denied. PostgreSQL uses a named volume. Ordinary
`docker compose down` followed by `docker compose up -d` preserves mutations.
**Do not add `-v`**: it deletes the database volume.

### Host development

```bash
docker compose up -d db
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Use the host database URL in `.env`. Stop the Compose application first if it
already occupies port 3000. Host production uses `pnpm build` then `pnpm start`.
Build does not require a running database or JWT secret.

## Database operations

`pnpm db:migrate` applies ordered SQL migrations transactionally. Applied files
are immutable; add a new numbered file instead of changing one. Migration records
include checksums. The command can be rerun safely.

`pnpm db:seed` initializes **fresh** inventory only: six orders, twenty products,
three types, one empty order. A durable marker makes subsequent runs no-ops,
including after intentional deletion of every order. Nonempty unmarked inventory
is refused, not overwritten. Neither dev nor production startup seeds/migrates.

`server/database/baseline.mjs` is the single baseline for initial seeding and the
authenticated `POST /api/demo/reset`. It requires the session cookie, same-origin
mutation headers and `{ "confirm": true }`; it resets inventory for every user.
There is no reset CLI. Do not invoke reset against shared data casually.

Prices are independent USD/UAH integer minor units in PostgreSQL; sums are exact.
JSON uses fixed-two-decimal strings for monetary values, not JavaScript numbers.
Creation dates are UTC instants; warranty boundaries are inclusive calendar dates.
See [ADR 0003](docs/adr/0003-inventory-storage-and-reset.md) for the field mapping,
locking, lifecycle and date/precision contracts. Product rows and order details
use the bundled local product placeholder; no remote image requests are needed.

## Verification

```bash
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
# With production running on port 3000:
pnpm test:ssr
pnpm test:socket
pnpm test:secrets
```

The SSR check needs an explicitly migrated/seeded local database. It logs in with
a separate demo session, compares API inventory and RU/EN/UK locales with 30 concurrent
authenticated/anonymous SSR responses, checks the stable clock placeholder, then
logs out only its own session. It does not mutate inventory. `TEST_APP_ORIGIN`
optionally changes the default localhost origin.
The secret check also requires `.output` and local `.env`.

Database checks require explicitly setting `TEST_DATABASE_URL` to a **local or
isolated PostgreSQL database**, never the public demo. For example, in a POSIX
shell with a dedicated test database:

```bash
TEST_DATABASE_URL='postgresql://test_user:local_test_password@localhost:5433/inventory_test' pnpm test:db
```

The user needs permission to create/drop a schema. The script creates a randomly
named schema, forces its search_path, tests migrations/seed, constraints, exact
currency totals, cascade, rollback, reset/delete concurrency and reconnect
persistence, then drops only that schema. It does not delete volumes or reset the
normal application inventory.

With the same explicit test URL and a completed local `pnpm build`, run
`pnpm test:api`. It creates its own random schema and production process on an
ephemeral loopback port, tests protected HTTP and authenticated WebSocket behavior,
then stops the process and removes only its schema. Checks include CSRF, deletion,
reset rollback, browser-scoped logout, concurrent login/stale-cookie logout,
expiry, persistent revocation after restart and HTTPS-origin cookie flags.
Never point integration checks at the public demo database.

For the session/inventory browser check, install Chromium once:

```bash
pnpm exec playwright install chromium
# With the same explicitly supplied local TEST_DATABASE_URL and an existing build:
pnpm test:session
```

This launches Chromium plus its own isolated schema/production process. It checks
real simultaneous first logins, duplicate submission, protected SSR, cross-tab
logout, expiry, service failures, conflict recovery, transport deadlines, denied
Web Locks and storage/poll fallbacks. Inventory checks include all protected routes,
SSR/hydration, exact prices/ownership/calendar dates, narrow navigation, empty and
failed reads, protected API 401, logout during a pending read, focus/navigation
races and trailing-slash/mixed-case URLs. Localization checks cover 24 additional
mixed locale/session SSR requests, cookie/storage reconciliation, invalid/missing/
denied storage, translated form/state errors, local timezone/clock initialization,
keyboard menu/Escape/focus and reduced/full motion. Orders checks additionally
cover selected/empty order details and ownership, two UTC date formats, narrow
stacking, selection/close/retry focus, 404 recovery, wake revalidation and delayed
responses after switching selection, closing, leaving the route or logging out.
Products checks cover SSR `all` followed by the saved post-hydration filter,
local filtering without additional requests, counts/ownership/exact prices,
RU/EN/UK warranty dates, keyboard scrolling on narrow screens, reload/logout/login
persistence, invalid/missing/denied storage, pending/error preservation and
successful missing-type/empty-inventory repair. The harness does not use the normal
app database or claim deployment verification. Only preferences and non-sensitive
transient notices use storage;
JWTs never enter Vuex, SSR payloads or Web Storage. See
[ADR 0005](docs/adr/0005-client-session-coordination.md) for lifecycle/fallback details.

`pnpm test:socket` checks that the production port upgrades to WebSocket but rejects
missing authentication; positive authenticated upgrades are covered by `test:api`.
Test results are recorded in [acceptance evidence](docs/acceptance.md).

## Language, dates and saved preferences

The first visit is Russian. Choose Russian, English or Ukrainian on Login or in
the top menu. SSR accepts a validated `inventory_locale` cookie, falling back to
Russian. After hydration, a valid `inventory:locale` localStorage value wins and
repairs that cookie mirror. Missing/invalid/unavailable storage retains the SSR
language; blocked writes do not prevent changing the in-memory language.

Products filters the already loaded full inventory locally; changing type sends
no API request. `inventory:product-type` stores only `all`, `Monitors`, `Laptops`
or `Keyboards`. SSR always shows all products and hydrates unchanged. Preferences
restore only after root mount and initial route hydration both finish; a saved
filter then applies. Options derive from the full, successfully loaded inventory.
A saved type that no longer exists falls back to `all` and repairs storage
best-effort; pending/failed/cleared lists never trigger that repair. Empty and
no-matching states are distinct, and total/filtered counts are labelled.

Logout preserves preferences. Neither storage nor the locale cookie contains
authentication data. Open tabs do not live-synchronize preference changes.

Warranty dates retain their calendar day regardless of timezone. Creation dates
are localized in UTC (labeled UTC); the live top-menu date/time uses the browser's
local timezone, with 00–23 hours and a stable SSR placeholder. Product/order titles,
product-type domain values and exact decimal money strings remain unchanged.
See [ADR 0006](docs/adr/0006-locale-preferences-and-browser-clock.md).

## Scope and next work

See [scope](docs/scope.md), [implementation plan](docs/implementation-plan.md),
[handoff](HANDOFF.md) and [glossary](GLOSSARY.md). Tasks 5.1–5.2 are complete locally;
next is Task 5.3 (confirmed order deletion and refresh consistency).
Active-tab counting remains Stage 6.

Orders follows screenshots 1–2 with deliberate scope differences: no add/search,
Groups/Users/Settings or individual product-delete controls; order-delete actions
arrive only with their working confirmation in 5.3. Counts are real. The reduced
list keeps readable titles and totals rather than hiding them; details show the
actual product type, not an invented availability status. Domain images use a
local placeholder. Existing locale/logout controls remain available.

Products follows screenshot 3's row/column structure, type selector and scrolling,
with visible semantic column headers and full wrapping titles instead of inert
links. Only agreed fields are shown: title, type, warranty, independent prices and
related order title. No specification filter, group/user/status fields or product
delete action is added. Narrow screens keep the same table in a bounded scroll
region, not a separate mobile card design.

Free-hosting deployment (Render + Neon) remains pending; local build/container
verification does not prove deployment.
