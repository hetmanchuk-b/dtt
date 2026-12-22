# Inventory demonstration

Nuxt 4 / Vue 3 / TypeScript / Vuex / Bootstrap / PostgreSQL / Socket.io.
Stages 1–8 are implemented and verified locally: runtime,
PostgreSQL domain layer, cookie-JWT
authentication, protected REST, cross-tab session lifecycle and an authenticated
RU/EN/UK shell. Orders/Products render real inventory through SSR and
isolated Vuex hydration; Overview has a full product-type summary, lazy chart/map
and confirmed shared demo reset (Tasks 7.1–7.3). The shell has
language persistence, a browser-local 24-hour clock, responsive keyboard navigation
and reduced-motion-aware transitions. `/` redirects to Orders or Login.
Task 5.1 adds the Orders desktop layout, two UTC creation-date formats and
keyboard-accessible selected-order details (beside the list, below it on narrow
screens), with independent loading/retry and stale-request cancellation.
Task 5.2 adds the semantic Products table with a persisted local type filter,
explicit total/filtered counts and keyboard-usable scrolling. Task 5.3 adds
confirmed order deletion with product cascade, uncertain-outcome recovery and
revision-guarded inventory reconciliation. The authenticated active-tab counter
and local quality gate are complete. The public application is deployed at
<https://dzencode-tt.onrender.com> on Render Free with Neon Free PostgreSQL 18
(both Frankfurt). Free-tier cold starts and usage limits apply; no uptime guarantee.

Public demo credentials and endpoint/error contracts: [API guide](docs/api.md).
Free-hosting configuration and procedures: [deployment guide](docs/deployment.md).
Task 9.2 hosted acceptance combines automated SSR/cookie/WSS checks with
user-confirmed deployment, mutation persistence and demo restore; see
[acceptance evidence](docs/acceptance.md#task-92-hosted-deployment-verification).
UptimeRobot monitors `/api/health` every five minutes with email notifications;
the user confirmed Up after the HEAD-health fix. Public GET/HEAD checks pass.
Monitoring does not query the database, count as a tab or guarantee availability.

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
is refused, not overwritten. Dev and default production startup do not prepare
the database. The explicit hosting-only `DATABASE_PREPARE_ON_START=true` opt-in
runs migrations and guarded initial seed before opening HTTP, failing closed on
errors. It does not reset initialized inventory, even when empty. Local Compose
keeps manual preparation. See [ADR 0009](docs/adr/0009-opt-in-hosted-database-preparation.md).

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
pnpm test:health
pnpm test:ssr
pnpm test:socket
pnpm test:secrets
```

`pnpm test:health` checks public GET and HEAD `/api/health`: 200, expected JSON
for GET, empty HEAD body and no cookies. It needs no login or live database;
`TEST_APP_ORIGIN` can point it at the published app. UptimeRobot uses HEAD, so a
browser GET alone does not establish monitor compatibility.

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

`pnpm test:deployment` uses the same explicit local/isolated test URL and a built
application to verify opted-in production initialization, concurrent starts,
retention across restarts and fail-closed startup. Set `TEST_DEPLOYMENT_IMAGE` to
the local production image ID to run the same checks against its default Docker
CMD on internal port 10000. See the [deployment guide](docs/deployment.md#local-verification).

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
successful missing-type/empty-inventory repair. Deletion checks actually delete and
restore only the random test schema: native modal keyboard/cancel/pending behavior,
RU/EN/UK and narrow sizing, duplicate submissions, two-tab 404, exact remaining
currency totals and cascade, failed/uncertain outcomes, late GET and DELETE races,
failed reconciliation, hidden→visible refresh generations, Products filter repair
and Overview count. Overview checks additionally cover real RU/EN/UK SSR summaries,
Chart.js rendering, saved-filter independence, narrow/reduced-motion layouts,
import/render failure and Retry, delayed imports after navigation/logout, resource
teardown, and real deletion followed by wake/navigation refresh. Production chart
chunks must stay absent from idle Login/Orders/Products, including link prefetch.
Map checks use mocked tiles by default; `MAP_REAL_PROVIDER=1` opts into one small
real OSM viewport without cache bypass, panning or bulk requests. Reset checks
cover the exact baseline, shared warning, cancel/pending/focus, stale GETs,
reconciliation failure/Retry, uncertain/later-finishing POSTs, session/route races,
and other tabs' details/confirmation/filter without resetting sessions.
The helpers refuse non-test schemas. Session/realtime checks enforce a strict
console gate on every page: unexpected warnings/errors, page errors and hydration
diagnostics fail. Only exact expected network diagnostics in explicit scenarios
and the scoped intentional canvas-failure message are allowed. Console reports
suppress raw text/arguments and query strings to avoid exposing credentials.
Stage 8 additionally proves actual chart-adapter dataset updates, RU/EN/UK known
auth messages/notices, component-entry motion and direct expired/revoked-cookie
SSR rejection. See [Stage 8 evidence](docs/acceptance.md#stage-8-quality-gate).
Tab-counter checks cover three authenticated
tabs across two browser sessions, SSR placeholders, no socket on login, the same
WebSocket across protected navigation and hidden/visible lifecycle events, RU/EN/UK,
narrow layout, same-browser logout and re-login while another browser stays counted.
The harness does not use
the normal app database or claim deployment verification. Only preferences and non-sensitive
transient notices use storage;
JWTs never enter Vuex, SSR payloads or Web Storage. See
[ADR 0005](docs/adr/0005-client-session-coordination.md) for lifecycle/fallback details.

`pnpm test:socket` requires the migrated local authentication tables. It creates
its own demo session, checks missing-auth rejection plus an authenticated
WebSocket upgrade and authoritative `tabs:count` payload, then logs out only that
session. It does not mutate inventory; `TEST_APP_ORIGIN` optionally changes the
default localhost origin. `test:api` additionally verifies exact multi-connection
counts, reconnect, browser-scoped logout, established JWT expiry and restart in
its isolated schema. The server event contract is in [api.md](docs/api.md).
Test results are recorded in [acceptance evidence](docs/acceptance.md).

For the Stage 6 production/browser failure gate, with the same explicit local
`TEST_DATABASE_URL`, built application and installed Chromium:

```bash
pnpm test:realtime
```

It creates its own random schema and production process/loopback port, then
checks real HTTP 101 upgrades, three tabs across independent browser sessions,
login/monitor exclusion, tab close, silent WebSocket frame loss, recovery, two
server restarts, browser-scoped logout and established JWT expiry. The loss relay
forwards real server frames, never mocked counts; it drops traffic until the
unchanged 25-second ping / 20-second timeout detects the missing connection.
Disconnection shows unknown/unavailable, not a stale total or zero. Expiry uses
an already-issued eight-hour token near its end, with a delayed client clock to
prove server enforcement. Sessions are not renewed. The script cleans up its own
browser/process/schema, including a process already terminated by a signal.
These are local Chromium checks, not public TLS/proxy or OS tab-suspension proof.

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

## Order creation

The plus beside Orders opens a RU/EN/UK modal form: required title (up to 255
characters), optional description (up to 2000) and required calendar date. Date
defaults to the browser's current local day; a manually selected day is stored as
UTC midnight unchanged. Migration 003 generates IDs automatically without changing
the reset baseline. After creation the empty order opens at `/orders?order=<id>`
with zero products and independent zero USD/UAH totals.

A pending form blocks double submission/dismissal. Lost/malformed/5xx responses
remain uncertain: load the current list without repeating POST; close/reopen for
a separate attempt. A confirmed creation survives failed read reconciliation,
which offers GET Retry. Other tabs use normal navigation/wake refresh.

## Product creation in an opened order

Use **Add product** in order details. The RU/EN/UK modal fixes the parent and
requires title, existing type, text serial number, New/Used condition, warranty
start/end and independent USD/UAH prices. New is the default; warranty dates and
prices start empty. Zero prices are allowed. Prices use a dot and up to two decimal
places, never floating-point arithmetic; warranty end cannot precede start.
There are no uploads, new types, order reassignment or editing of existing products.

Migration 004 generates product IDs without rewinding them on demo reset. The
transaction returns the created product and authoritative full order contents/
exact totals. Success keeps the selected order URL and updates it immediately.
Failed reconciliation retains the acknowledged product and offers GET Retry.
Unknown POST outcomes allow only read checking until a separate close/reopen,
never automatic creation retry. Products/Overview and other tabs refresh on
navigation/wake; Socket.io remains the active-tab counter only.

The [API contract](docs/api.md#product-creation-task-f) documents exact field,
calendar and numeric bounds. Serial numbers are strings (1–255 characters after
trimming), preserving letters, hyphens, leading zeroes and long numeric identifiers.
Migration 005 converts stored numbers to text without losing current values or
resetting data. Types remain available even when all products of a type were deleted.

## Order deletion and refresh

Use the delete action on an Orders row. Confirmation checks the current order
contents and explicitly warns how many owned products will also be deleted.
Cancel/Escape leaves data unchanged before submission. While DELETE is pending,
repeat submission and user dismissal are disabled; wait for the bounded result.

A successful deletion removes the order and all its products transactionally and
updates the current list immediately. A failed follow-up refresh keeps that known
removal, warns that other rows may be stale, and offers retry. If the response is
lost, **Check outcome** revalidates existence/data before another explicit delete
attempt; aborting a request is never presented as server rollback. An already
deleted order is recoverable, not a fatal page error. Logout/expiry/navigation
clear pending protected UI and ignore stale completions.

Other tabs refetch on navigation or return to visibility; overlapping wake events
share work, while a new hidden→visible cycle starts fresh rather than accepting a
pre-hide response. Ordinary background refresh keeps the existing rows, chart,
focus and table scroll instead of flashing a full loading message. A quiet status
appears after 200ms; failure explicitly warns that retained data may be outdated
and offers GET Retry. During navigation the current page stays intact until the
destination response is prepared, with old mutation/detail controls disabled.
There is no TTL or persistent per-page cache: cross-page navigation/wake reads
HTTP. Same-page selected-order query/history changes reuse the ready Orders list
and fetch the addressed detail (ADR 0010). First/no-snapshot loads, reset reconciliation and auth invalidation retain
blocking loading/error/clearing behavior. Details:
[ADR 0007](docs/adr/0007-client-mutations-and-inventory-reconciliation.md#user-requested-smooth-inventory-refresh).

## Individual product deletion

Trash actions in Products and opened-order contents show a native confirmation.
The current product is checked before Delete is enabled. Cancel leaves data
unchanged; pending submission blocks duplicate clicks and dismissal. Deleting the
last product leaves its order present and empty, with zero USD/UAH totals.
Confirmed success updates the initiating tab and refetches relevant data; other
tabs follow normal navigation/wake refresh. Socket.io remains a tab counter only.

Lost/malformed/5xx responses are uncertain. **Check outcome** sends GET only; if
the product still exists, the earlier DELETE may still finish. Close/reopen for a
separate new confirmation, never an automatic retry. Task D is merged in PR #24;
hosted verification remains separate. See [API](docs/api.md#individual-product-deletion-task-d).

## Active tab counter

The authenticated header shows the server's global count of connected tabs. Each
tab counts separately, including background tabs while connected; the login page
and health requests do not count. Protected navigation keeps the same connection.
Connecting and disconnected states show text, not a fabricated zero or stale total.
Logout/expiry clears the counter and disconnects the tab through the existing
session lifecycle. Lost connections may remain counted until heartbeat detection.
Socket.io retries transport failures; terminal denials revalidate the existing
session before a bounded reconnect attempt. Inventory still refreshes via HTTP,
not socket broadcasts. See the [contract](docs/api.md#socketio-active-tab-contract).

## Overview summary, chart, map and shared demo reset

Overview uses the current unfiltered products already loaded through Vuex. A
semantic table and total are available in SSR; domain type names are not translated.
The decorative Chart.js 4.6.3 bar chart imports only after the browser widget mounts,
updates for current data/language/motion preferences, and disposes on route leave.
Loading or chart failure never hides the summary; a failed chart has its own Retry.
The chart chunk is not fetched on other pages, even during navigation-link prefetch.
Empty inventory shows a textual empty state without importing the renderer. The
existing inventory loading/error states remain distinct from an empty dataset.

Leaflet 1.9.4 and its styles load only for the browser map. SSR retains the public
Trafalgar Square location and fictional-warehouse warning. Free OSM Standard tiles
have visible attribution and no SLA; denied/unavailable tiles have a local Retry.
No geolocation, directions or offline/bulk downloads. Provider terms/privacy:
[ADR 0008](docs/adr/0008-demonstration-map-and-free-osm-tiles.md).

**Restore demo data affects every tab and user.** Overview requires explicit native
confirmation before one POST to the existing endpoint. Sessions/preferences are
preserved. Confirmed success discards pre-reset reads and cached inventory before
loading fresh products; read failure offers read Retry, not another reset.
Timeout/lost/malformed/5xx responses are explicitly uncertain. Loading current data
cannot prove that the earlier POST finished or cannot finish later. A new reset
requires a successful current read and a separate explicit confirmation.
Other tabs still refresh on navigation/wake; there are no domain socket broadcasts.

## Scope and next work

See [scope](docs/scope.md), [implementation plan](docs/implementation-plan/index.md),
[handoff](HANDOFF.md) and [glossary](GLOSSARY.md). Stages 1–8 are complete locally
and merged, including the Overview gate `4cfd549` (PR #13) and Stage 8 `e253cb1`
([PR #14](https://github.com/hetmanchuk-b/dtt/pull/14)). The user-requested
[smooth-refresh follow-up](docs/acceptance.md#smooth-inventory-refresh-follow-up)
is verified locally on `codex/smooth-inventory-refresh`; publication/squash merge
is user-authorized through [PR #15](https://github.com/hetmanchuk-b/dtt/pull/15)
(the merge-status source).
The follow-up evidence records current commands and limits;
[Stage 8's quality gate](docs/acceptance.md#stage-8-quality-gate) remains separate
historical proof of the earlier baseline.
Stage 9 free deployment/monitoring is complete; Stage 10's final README-only
clean-start gate has not started. Tasks A/B/D/E are merged (PRs #22/#23/#24/#25).
Task F is verified and merged in PR #26. The user-requested string-serial follow-up
is verified locally on `codex/string-serial-numbers`; acceptance/publication are tracked
in the handoff. Task C and Stage 10 remain unstarted;
the user explicitly deferred the chart-transition fix until after D/E/F.
Local acceptance is separate from hosted verification of these refinements.

Orders follows screenshots 1–2 with deliberate scope differences: no global search
or Groups/Users/Settings. The user-requested plus creates an order through a modal
form; opened details provide product creation in that fixed parent. Order-delete and individual product-delete actions have
working confirmation. Counts are real. The reduced
list keeps readable titles and totals rather than hiding them; details show the
actual product type, not an invented availability status. Domain images use a
local placeholder. Confirmation follows screenshot 4's modal/footer structure,
with the actual order title and explicit product-count warning rather than the
ambiguous sample product row. Existing locale/logout controls remain available.

Products follows screenshot 3's row/column structure, type selector and scrolling,
with visible semantic column headers and full wrapping titles instead of inert
links. Only agreed fields are shown: title, type, warranty, independent prices and
related order link, a dedicated localized New/Used condition column and confirmed
product deletion. No specification filter or group/user fields are added. Narrow screens keep the same table in a bounded scroll
region, not a separate mobile card design.

The public app uses Render Free + Neon Free. A local build/container check does
not prove hosted deployment of newly implemented refinements.
