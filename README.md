# Orders & Products — Inventory Management App

A demonstration web application for tracking incoming inventory. Create inventory receipts, add products, view warranty periods and prices in USD and UAH, filter products, and explore a summary by product type.

An **order** in this application means an inventory receipt, not a customer purchase order. Each product belongs to exactly one order.

Built as the **Orders & Products** technical test assignment, covering mandatory requirements and Junior+ additions. The stack is **Nuxt 4, Vue 3, TypeScript, Vuex 4, Bootstrap 5, PostgreSQL, and Socket.io**.

> [Ру-версия README](docs/README.ru.md)

- **Live demo:** <https://dzencode-tt.onrender.com>
- **Repository:** <https://github.com/hetmanchuk-b/dtt>
- **Demo credentials:** username `demo` / password `demo-inventory-2026`
- **Hosting note:** deployed on Render Free + Neon Free PostgreSQL 18 (Frankfurt). Free-tier cold starts and usage limits apply; no uptime guarantee.

> **Shared demo data:** all visitors use the same inventory. Changes affect everyone, not just your account. **Restore demo data** replaces the shared inventory with the original demonstration dataset after confirmation.

## Key features

### Orders (`/orders`)

- View orders with product counts, creation dates in two UTC formats, and separate totals in USD and UAH.
- Create an order through a modal form and add products inside an opened order.
- Open order details beside the list, or below it on narrow screens.
- Delete an order and all its products, or delete an individual product, with confirmation.

### Products (`/products`)

- Browse all products with serial numbers, warranty dates, New/Used condition, and separate prices in USD and UAH.
- Filter by type (`all`, `Monitors`, `Laptops`, `Keyboards`); the selection is saved locally. View total and filtered product counts.
- Follow a product's order link (`/orders?order=<id>`) to open its details.
- Delete an individual product with confirmation, keeping its parent order.

### Overview (`/overview`)

- View a product-type summary table and a bar chart of current product counts.
- Explore a map with a fictional demonstration warehouse, not a real inventory location.
- Restore the original demo dataset with confirmation; the reset applies atomically to everyone's inventory.
- The summary table is server-rendered; the **Chart.js** chart and **Leaflet** map load lazily. The map uses OpenStreetMap Standard tiles.

### Sign-in and navigation

- **`/login`** provides the demo sign-in form, language selector, and error/expiry notices.
- **`/`** redirects to `/orders` when authenticated or `/login` otherwise.

### Shell, localization, and real-time

- **Live clock** in the top bar displaying the browser's local time (24-hour format) with a stable SSR placeholder.
- **Active tab counter** powered by **Socket.io**: counts authenticated open tabs globally across browsers (including background tabs), excludes `/login` and `/api/health`, and shows connection states instead of stale counts. Socket.io is used strictly for the active-tab counter; domain data is not broadcast over sockets.
- **Internationalization (RU / EN / UK):** interface text, errors, and formatted dates are localized while keeping domain titles and product types unchanged. Russian is the default on first visit; selection is saved in `localStorage` (`inventory:locale`) and mirrored in the `inventory_locale` cookie for SSR.
- **Responsive layout & accessibility:** collapsible side navigation on narrow screens, horizontal scroll region for the wide products table, keyboard-accessible menus/modals/focus handling, and reduced-motion-aware route and component transitions.
- **Preferences persistence:** Web Storage stores only UI preferences (`inventory:locale`, `inventory:product-type`), never tokens or credentials. Preferences survive logout.

### Authentication and security

- **HttpOnly cookie JWT** (`inventory_session`, `SameSite=Lax`, `Secure` on HTTPS), valid for **8 hours** with no automatic refresh.
- Server-side session validation for protected SSR routes, REST API requests, and Socket.io connections.
- **Cross-tab logout propagation** (server-side revocation + browser-scoped disconnect) leaving other browsers signed in. Initial parallel logins are serialized with **Web Locks** (failing closed if unavailable in the browser context).
- **CSRF protection:** state-changing requests (`POST`, `DELETE`) require an exact `Origin` matching `APP_ORIGIN` and `X-Inventory-Request: 1`. API responses use `Cache-Control: private, no-store` (except `/api/health`).
- **Isolated SSR state:** a fresh Vuex store is created per request and explicitly hydrated; user state is never shared across requests.

### Data integrity and UX resilience

- **Exact money:** USD and UAH prices are stored independently as integer minor units in PostgreSQL and serialized as fixed-two-decimal strings in JSON—no exchange-rate conversion or binary floating-point rounding.
- **Dates:** order creation dates are UTC instants; warranty boundaries are inclusive `YYYY-MM-DD` calendar dates unaffected by timezone shifts.
- **String serial numbers:** product serial numbers are trimmed required strings (1–255 UTF-16 code units), preserving letters, hyphens, leading zeroes, and long numeric identifiers without numeric coercion.
- **Transactional mutations:** deleting an order removes its products atomically; deleting a single product leaves its parent order intact (even when empty).
- **Graceful refresh & uncertain outcomes:** mutations update the initiating tab immediately; navigating between pages or returning to a visible tab refetches current data without flashing a full blocker. Lost, malformed, or 5xx mutation responses are treated as uncertain and offer read-only verification instead of automatic retries.

## Scope notes

This implementation covers all mandatory requirements and Junior+ additions from the assignment (`docs/original-assignment.md`), plus a small set of follow-up improvements agreed for the demo (order creation, product creation inside an opened order, individual product deletion, related-order links, New/Used condition flag, and string serial numbers).

Deliberate differences from the sample screenshots:

- **Excluded features are omitted** (no inert controls): Groups, Users, Settings, global search, specification filter, and general editing of existing orders/products.
- **Domain ownership** follows `product.order` (correcting the sample `app.js` getter that returned all products for every order).
- **Product images** use a bundled local placeholder; no external image hosting or uploads are required.
- **Empty order** is included in the demonstration baseline (zero products, `"0.00"` USD/UAH totals).

See [docs/scope.md](docs/scope.md) for the full list of requirements and exclusions.

## Tech stack

| Layer        | Technology                                       |
| ------------ | ------------------------------------------------ |
| Framework    | Nuxt 4, Vue 3, TypeScript                        |
| State & UI   | Vuex 4, Bootstrap 5, scoped CSS                  |
| Data & API   | Nitro server routes, PostgreSQL (`pg`), REST     |
| Auth         | JWT (`jose`) in HttpOnly cookie, server sessions |
| Real-time    | Socket.io (single HTTP server with Nitro)        |
| Overview viz | Chart.js 4, Leaflet 1.9 + OpenStreetMap tiles    |
| Quality      | ESLint, Prettier, `vue-tsc`, Vitest, Playwright  |
| Packaging    | Docker, Docker Compose                           |

## Project structure

```text
app/          # Nuxt frontend: pages, components, layouts, middleware, Vuex store, i18n
server/       # Nitro API routes, auth/session logic, PostgreSQL migrations & baseline seed
runtime/      # Production HTTP entrypoint attaching Nitro + Socket.io (server.mjs) & config
shared/       # Shared validation/domain helpers for orders, products, and placeholders
scripts/      # CLI database tasks and verification scripts
tests/        # Unit, integration, and browser test suites
docs/         # Scope, API contract, deployment guide, ADRs, acceptance evidence
```

## Requirements and setup

- **For Docker Compose only:** Docker and Docker Compose (Node.js and pnpm are installed inside the container image).
- **For host development/tests:** **Node.js** `26.15.0` and **pnpm** `12.29.0` (plus Docker Compose for local PostgreSQL).

Copy `.env.example` to `.env` (git-ignored):

```bash
# macOS / Linux / Git Bash
cp .env.example .env

# PowerShell
Copy-Item .env.example .env
```

Generate a random `JWT_SECRET` (minimum 32 non-padding characters, distinct from the demo login password):

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Fill in `.env`:

- `POSTGRES_PASSWORD` — local PostgreSQL password (required by `compose.yaml`).
- `DATABASE_URL` — PostgreSQL connection string for host commands (`postgresql://inventory:<password>@localhost:5433/inventory`). The password must match `POSTGRES_PASSWORD`. Inside Docker Compose, `DATABASE_URL` is set automatically to `db:5432`.
- `JWT_SECRET` — the random secret generated above.
- `APP_ORIGIN` — exact application origin without a trailing slash (`http://localhost:3000` locally).
- `DATABASE_PREPARE_ON_START` — leave `false` for manual local migrations/seeding; opt-in `true` is intended only for hosted startup.

Never commit `.env` or share database/JWT secrets.

## Running the project

### Option 1: Docker Compose (production stack)

```bash
docker compose up --build -d

# First-time database preparation:
docker compose exec app node scripts/database.mjs migrate
docker compose exec app node scripts/database.mjs seed
```

Open **<http://localhost:3000/login>** (use `localhost`, not `127.0.0.1` or a LAN IP, because `APP_ORIGIN` is checked strictly and login requires Web Locks in a secure context) and sign in with `demo` / `demo-inventory-2026`.

- PostgreSQL runs inside Compose at `db:5432` and is exposed on host port `localhost:5433` with a named volume (`postgres_data`).
- Ordinary shutdown: `docker compose down` (**do not add `-v`**, as that deletes the database volume).

### Option 2: Host development

Install dependencies first (preserving the lockfile, workspace config, and Vuex patch):

```bash
pnpm install --frozen-lockfile
```

Start PostgreSQL, prepare the database, and start the dev server:

```bash
docker compose up -d db
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Stop the Compose `app` service first if it already occupies port `3000`. Open **<http://localhost:3000/login>**.

### Option 3: Host production build

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

`pnpm build` does not require a running database or `JWT_SECRET`. `pnpm start` runs `runtime/server.mjs`, which serves both Nitro and Socket.io on a single HTTP server. Make sure local PostgreSQL is running and port `3000` is free.

## Database

- **Migrations** (`server/database/migrations/001`–`005`): applied transactionally in order with checksums via `pnpm db:migrate`. Safe to rerun.
- **Seeding** (`pnpm db:seed`): initializes **fresh** inventory only (6 orders, 20 products, 3 product types, 1 empty order). A durable marker ensures subsequent runs are no-ops, even after all orders are deleted; non-empty unmarked databases are refused rather than overwritten.
- **Demo reset** (`POST /api/demo/reset` from `/overview`): restores the same baseline (`server/database/baseline.mjs`) transactionally for **all tabs and users**, requiring `{ "confirm": true }` and user confirmation in the UI. Sessions and preferences are preserved.
- **Hosted opt-in initialization:** setting `DATABASE_PREPARE_ON_START=true` runs migrations and guarded initial seed before accepting HTTP traffic (failing closed on error). It never resets already-initialized data.

## API overview

All protected endpoints require a valid `inventory_session` cookie. `POST`/`DELETE` requests also require matching `Origin` and `X-Inventory-Request: 1`. Full contracts, payload limits, and error codes are documented in [docs/api.md](docs/api.md).

| Method   | Endpoint                   | Description                                            |
| -------- | -------------------------- | ------------------------------------------------------ |
| `POST`   | `/api/auth/login`          | Sign in and set the HttpOnly session cookie            |
| `GET`    | `/api/auth/session`        | Validate current session and return user/expiry        |
| `POST`   | `/api/auth/logout`         | Revoke browser session and disconnect its sockets      |
| `GET`    | `/api/orders`              | List orders with counts and independent USD/UAH totals |
| `POST`   | `/api/orders`              | Create a new empty order                               |
| `GET`    | `/api/orders/:id`          | Fetch order summary and its owned products             |
| `DELETE` | `/api/orders/:id`          | Delete an order and all its products atomically        |
| `POST`   | `/api/orders/:id/products` | Add a product to an existing order                     |
| `GET`    | `/api/products`            | List products (`?type=` optional), types, and counts   |
| `GET`    | `/api/products/:id`        | Fetch a single product with its parent order title     |
| `DELETE` | `/api/products/:id`        | Delete a single product while keeping its parent order |
| `POST`   | `/api/demo/reset`          | Restore the shared demo baseline (`confirm: true`)     |
| `GET`    | `/api/health`              | Public DB-free process health check (`HEAD` supported) |

## Verification

Standard quality checks:

```bash
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm build
```

Runtime checks against a running production instance (default `http://localhost:3000`, override with `TEST_APP_ORIGIN`):

```bash
pnpm test:health   # Public GET/HEAD /api/health
pnpm test:ssr      # Concurrent SSR/locale checks (needs migrated/seeded DB)
pnpm test:socket   # Auth rejection and authenticated WebSocket tab counter
pnpm test:secrets  # Ensures secrets are absent from build output (needs .output + .env)
```

Isolated integration and browser checks require explicitly setting `TEST_DATABASE_URL` to a **dedicated local/isolated PostgreSQL database** (never the public demo). They run inside randomly named disposable schemas and clean up after themselves:

```bash
# macOS / Linux / Git Bash
TEST_DATABASE_URL='postgresql://test_user:local_password@localhost:5433/inventory_test' pnpm test:db

# PowerShell
$env:TEST_DATABASE_URL = 'postgresql://test_user:local_password@localhost:5433/inventory_test'; pnpm test:db

pnpm test:db          # Migrations, seed, constraints, exact money, cascade, concurrency
pnpm test:api         # HTTP/CSRF/auth/WebSocket integration against an isolated server
pnpm test:deployment  # Opt-in startup initialization & restart persistence
pnpm test:session     # Playwright Chromium suite for auth, SSR, i18n, orders, products, overview
pnpm test:realtime    # Playwright Chromium suite for Socket.io tab counter, loss, restart, expiry
```

For browser suites, install Chromium once: `pnpm exec playwright install chromium`.

## Deployment and monitoring

- **Application:** Render Free (Docker, Frankfurt)
- **Database:** Neon Free PostgreSQL 18 (Frankfurt)
- **Monitoring:** UptimeRobot pings `/api/health` every 5 minutes (`HEAD` request). The health endpoint does not query PostgreSQL or create Socket.io connections, so it does not count as an active tab or continuously wake database compute.

See [docs/deployment.md](docs/deployment.md) for deployment configuration and procedures.

## Git workflow

- One branch per task created from up-to-date `main` (e.g. `feat/...`, `docs/...`), with no direct task pushes to `main`.
- Meaningful commits with relevant checks run before merging.
- Changes are merged into `main` via pull request (preferably squash merge), after which the task branch is deleted.

## Documentation

- [docs/scope.md](docs/scope.md) — agreed requirements, Junior+ additions, and exclusions
- [docs/original-assignment.md](docs/original-assignment.md) — transcribed test assignment
- [docs/api.md](docs/api.md) — full REST and Socket.io contracts
- [docs/deployment.md](docs/deployment.md) — free-tier hosting and deployment guide
- [docs/acceptance.md](docs/acceptance.md) — recorded verification evidence
- [docs/adr/](docs/adr/) — architectural decision records
- [GLOSSARY.md](GLOSSARY.md) — domain terminology
