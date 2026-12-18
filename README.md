# Inventory demonstration

Nuxt 4 / Vue 3 / TypeScript / Vuex / Bootstrap / PostgreSQL / Socket.io.
Stages 1–3 are implemented locally: runtime, PostgreSQL domain layer, cookie-JWT
authentication and protected REST. Stage 4 is in progress: Tasks 4.1–4.2 add login,
cross-tab session lifecycle, an authenticated shell and protected Orders, Products
and Overview routes. Orders/Products render real read-only inventory through SSR
and isolated Vuex hydration; final inventory interactions belong to Stage 5.
`/` redirects to Orders or Login. Task 4.3 localization/preferences remain next.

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
locking, lifecycle and date/precision contracts. Local placeholder images and a
fallback-source helper are provided; actual image components belong to Stage 5.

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
a separate demo session, compares API inventory with 30 concurrent authenticated/
anonymous SSR responses, then logs out only its own session. It does not mutate
inventory. `TEST_APP_ORIGIN` optionally changes the default localhost origin.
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
races and trailing-slash/mixed-case URLs. It does not use the normal app database or
claim deployment verification. Only non-sensitive transient notices use storage;
JWTs never enter Vuex, SSR payloads or Web Storage. See
[ADR 0005](docs/adr/0005-client-session-coordination.md) for lifecycle/fallback details.

`pnpm test:socket` checks that the production port upgrades to WebSocket but rejects
missing authentication; positive authenticated upgrades are covered by `test:api`.
Test results are recorded in [acceptance evidence](docs/acceptance.md).

## Scope and next work

See [scope](docs/scope.md), [implementation plan](docs/implementation-plan.md),
[handoff](HANDOFF.md) and [glossary](GLOSSARY.md). Next is Task 4.3:
localization, preferences, browser-local clock and full shell interaction states.
Stage 4 is not complete. Active-tab
counting remains Stage 6. Free-hosting deployment (Render + Neon) remains pending;
local build/container verification does not prove deployment.
