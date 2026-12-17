# Acceptance evidence

## Stage 2

Status: Completed locally (2026-12-17). This is new verification, not inherited
Stage 1 evidence. No public deployment is claimed.

### Implemented and verified

- Server-only lazy `pg` pool; importing database code and health/build execution
  do not establish connections. Pool closes through Nitro/process lifecycle hooks.
- Required order FK and atomic cascading product deletion. Reference fields map
  to the JSON domain structure with membership determined by `product.order`.
- Ordered SQL migration with checksum records and transactional advisory locking.
  Concurrent migration calls apply the schema once; repeats are no-ops and a
  tampered checksum is rejected. Cross-platform checksums normalize CRLF to LF.
- One baseline supplies initial seed and future authenticated reset: six orders,
  twenty products, three types, long titles, varied warranty dates, fractional
  prices and exactly one empty order. All photos use the bundled SVG placeholder.
  The shared fallback-source helper is tested, including stopping retries when
  the placeholder fails; actual UI event wiring remains in the UI stage.
- Concurrent seed calls initialize once. Repeated seed, including after deletion
  of all orders, leaves mutations unchanged. Nonempty unmarked inventory is refused.
- USD/UAH stored independently as bigint minor units. Exact numeric totals include
  a tested sum above bigint range (`368934881474191032.28` USD), without Number
  conversion. JSON prices/totals are decimal strings; the empty order has zero
  products and `0.00` totals for both currencies.
- Creation instants retain their UTC ISO value and warranties retain their exact
  calendar date with database timezone set to Pacific/Honolulu.
- Rejected invalid ownership/null FK, negative prices, inverted warranty boundaries
  and unsupported default currency. Deletion removes only the owned products.
- Failed deletion transaction restores products. A forced error during reset after
  delete/partial insert restores the previous complete inventory.
- Reset waits behind an uncommitted delete; concurrent readers see committed old
  inventory. Reset/delete races yield complete serial results, not partial seeds.
- Integration tests use random schemas and remove only their own schema. A review
  identified that URL `options` could override Pool search_path; fixed by overriding
  options in the URL and asserting current_schema before migrations/after reconnect.
  Adversarial verification on a separate temporary database passed with URL
  search_path=public: sentinel unchanged, only one public table (sentinel), zero
  leftover Stage 2 schemas. Follow-up independent review closed the finding.
- Final production Docker image includes working explicit migration/seed commands.
  On a separate temporary database, seeded 6/20, deleted order 1, ran Compose
  down/up without `-v`: retained 5 orders/16 products. Seed then reported already
  initialized and left data unchanged. Temporary databases were dropped; normal
  application inventory and the existing named volume were not modified/deleted.
- Application container graceful stop exited 0. Compose is left running locally.

### Commands and outcomes

- Before implementation: `pnpm lint`, `pnpm typecheck`, `pnpm test` passed
  (12 foundation tests).
- After implementation: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`,
  `pnpm test` (15 tests / 3 files), `pnpm build` passed.
- `pnpm test:db` / `node scripts/check-database.mjs`, with an explicitly supplied
  local test URL: passed the isolated integration checks above.
- `docker compose up --build -d`: final production build/start passed.
- `docker compose exec app node scripts/database.mjs migrate` and `seed`:
  executed successfully using a temporary database URL supplied inside the process
  without logging credentials; repeated seed was a no-op.
- `docker compose restart app`, `docker compose down`, `docker compose up -d`:
  persistence verified against isolated data. No volume deletion flags used.
- `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets`: passed on production
  port 3000; also passed with PostgreSQL stopped, confirming foundation/health
  independence. The database was then restarted.
- `git diff --check`: passed. Node 26.15.0 and pnpm 12.29.0 verified locally;
  PostgreSQL 17.12 used in Compose. Frozen-lockfile installs passed in Docker.

### Remaining boundaries

- Normal inventory database setup remains explicit; it was not automatically
  migrated/seeded as part of verification.
- Authentication, REST inventory routes, reset confirmation and UI are Stage 3+
  work; no unprotected domain route/reset CLI was added.
- Actual Neon/Render deployment and remote TLS behavior remain unverified.
- Existing css.devSourcemap deprecation warning remains; build succeeds.
- Foundation proof screen/socket behavior and the limited exact-value secret scan
  remain as described in Stage 1; no browser UI tests are claimed for Stage 2.

## Stage 1

The following is historical evidence recorded before Stage 2. Current foundation
rechecks are listed in Stage 2 above.

### Verified

- Nuxt application builds and serves SSR HTML.
- ESLint, Prettier, TypeScript checking and Vitest are configured.
- Bootstrap styles load.
- Vuex factory instances have independent state.
- Server-created Vuex state hydrates correctly in the browser.
- Fifteen concurrent/interleaved SSR requests return their requested locale.
- Production HTTP and Socket.io WebSocket traffic share port 3000.
- The health endpoint responds without querying PostgreSQL.
- Invalid environment configuration prevents dev and production startup.
- Production build succeeds without a JWT secret.
- Configured JWT secret and local database URL are absent from the
  scanned local build files and returned SSR HTML.
- Docker Compose starts the application and PostgreSQL.
- PostgreSQL data survives `docker compose down` followed by `up`.
- Application runs with a 512 MiB memory limit.
- Observed memory snapshot: 30.03 MiB; OOMKilled=false; Restarts=0.

### Commands

- pnpm lint
- pnpm format:check
- pnpm typecheck
- pnpm test
- pnpm build
- pnpm test:ssr
- pnpm test:socket
- pnpm test:secrets
- docker compose up --build -d
- docker compose ps

### Compatibility notes

- TypeScript is pinned to the compatible 5.9 release.
- Vuex 4.1.0 requires the committed pnpm patch exposing its type declarations.
- Local PostgreSQL uses localhost:5433; containers use db:5432.
- The SSR proof screen temporarily accepts ssrLocale and delays rendering.
  Replace this proof when implementing the application shell.
- The secret scanner checks exact configured values, not every possible leak.
- Memory evidence covers the foundation, not the completed application.
- Render deployment and hosting build verification remain pending.
- A css.devSourcemap deprecation warning appears during dev/build.
  Its source is not yet established; commands complete successfully.
