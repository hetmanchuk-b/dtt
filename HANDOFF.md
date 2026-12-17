# Development handoff

## Current state

Stages 1–3 are completed locally. Stage 4 is planned but not started; its three
ordered tasks are recorded in `docs/implementation-plan.md`. Deployment is pending.
Stage 2 and the repository instructions were committed and pushed to origin/main
as `e50a3ac`. Stage 3 is recorded in a separate authentication/API commit.
Check Git status and recent history before changing anything.

Read `AGENTS.md`, the relevant stage, scope, and current acceptance evidence first.
Documentation is English; communicate with the user in Russian.

## Architecture and important paths

- Nuxt SSR, Vue 3/TypeScript, request-isolated Vuex with explicit hydration,
  Bootstrap, one production HTTP server with Socket.io (`runtime/server.mjs`).
- `server/database/`: lazy PostgreSQL pool, ordered transactional SQL migrations,
  exact currency serialization, ownership/FK cascade, repeatable-read order detail,
  atomic baseline seed/reset. Startup never migrates or seeds.
- `server/auth/`: public demo account scrypt verification, JOSE JWT, bounded login
  hashing/attempts, persistent browser-session families and revocation.
- `server/utils/api.ts`: safe error/status envelope, authentication helper,
  HttpOnly cookie attributes, strict Origin/custom-header checks and bounded JSON.
- `server/api/`: protected auth/session/logout, order list/detail/delete,
  products/type/counts, confirmed demo reset. Health remains public and DB-free.
- `runtime/socket.mjs`: authenticated/origin-checked transport; session-room logout
  and expiry disconnection. No active-tab counting yet.
- Nitro-bundled and runtime-imported modules share only the lazy infrastructure
  pool through a process-global Symbol (maximum five connections), not user state.
- Contracts and decisions: `docs/api.md`, ADRs 0003 and 0004.

## Authentication contract

- Public demonstration credentials are documented in `docs/api.md`, separate from
  server secrets. JWT is only in the HttpOnly host-only cookie; never Web Storage.
- JWT lifetime is exactly eight hours with no refresh/automatic renewal. Validate
  signature, issuer/audience/subject/header type/timestamps/UUID and PostgreSQL row.
- All mutations require exact Origin=APP_ORIGIN and `X-Inventory-Request: 1`.
  Login/reset require bounded application/json objects. Reset body is exactly
  `{ "confirm": true }`; its future dialog must explicitly warn about all users.
- Session rotation consumes the old identifier once. Parallel login using one
  cookie produces 200/409; loser does not change cookies. On LOGIN_SESSION_CHANGED,
  refetch session; if absent, explicitly logout to clear stale context before login.
- Retired identifiers remain until expiry to link old-cookie logout to their whole
  family. Family transaction locks serialize rotation/logout. Logging out an old
  rotated cookie also disconnects its replacement; another browser is unaffected.
- Initial cookieless logins cannot be identified as one browser by the server.
  Stage 4 must coordinate initial login across tabs and explicitly propagate
  logout to UI/route state. Shared cookie + durable server revocation already
  protect subsequent API/socket access in all tabs.

## Local infrastructure and tooling

- Verified Node 26.15.0 / pnpm 12.29.0; TypeScript 5.9; committed Vuex patch.
  Preserve lockfile/workspace settings/patch. Only required backend dependencies
  were added (pg previously; jose, cookie and compatible h3 in Stage 3).
- Compose runs locally: app http://localhost:3000, PostgreSQL host localhost:5433,
  container db:5432, existing named volume and 512 MiB app memory limit.
- `docker compose down` preserves data; never add `-v` for ordinary shutdown.
- Normal application database was deliberately not migrated/seeded in verification.
  Before using local API inventory, explicitly run:
  `docker compose exec app node scripts/database.mjs migrate` then `seed`.
  Host equivalents: `pnpm db:migrate`, `pnpm db:seed` with correct host URL.
- Secrets remain in ignored `.env`; never print or commit them.

## Verification actually performed during Stage 3

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`
  (19 tests / four files), `pnpm build` passed. Unit checks include exact JWT expiry,
  wrong claims/algorithm/type/signature, scrypt credentials and login limits.
- `pnpm test:db` passed against random isolated schemas after migration 002:
  prior Stage 2 integrity, money, seed/reset/cascade/rollback/concurrency checks.
- `pnpm test:api` passed against a random schema and its own production process:
  authentication, body/ID/filter validation, CSRF, no-store including 404, exact
  domain data, cascade, stale404, reset confirmation/reproducibility, forced reset
  rollback with redacted 503, authenticated sockets, browser-scoped logout,
  concurrent rotation/stale-cookie logout, JWT expiry on existing sockets, durable
  sessions/revocation after process restart and Secure flags for HTTPS APP_ORIGIN.
- Integration URLs force their random search_path even if URL options conflict;
  schema is asserted before migrations. Checks also passed with hostile public
  search_path options. Temporary schemas/databases were cleaned up.
- Final Docker build and frozen-lockfile installs succeeded. On a separate temporary
  database, packaged migrations/seed and authenticated HTTP/WebSocket worked;
  deletion/reset/logout passed. Graceful container stop with a used pool exited 0.
  The temporary override/database were removed; normal Compose configuration was
  restored and left running. No original inventory or volume was deleted.
- `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets` passed on production
  port 3000. Socket smoke now expects unauthenticated rejection after WebSocket
  upgrade; positive authentication is checked by test:api and Docker proof.
- Independent security review found concurrent-login orphan-session risk; fixed
  with atomic consumption and family revocation, regression passed and review closed.
- `git diff --check` passed. Full evidence is in `docs/acceptance.md`.

## Known limits and next action

- `app/app.vue` remains the temporary public SSR locale proof. It exposes no
  inventory/session data. Login UI and protected page SSR are not implemented.
- Temporary ssrLocale query/artificial delay should be replaced in Stage 4 and
  the SSR proof test adapted without losing request-isolation coverage.
- Socket.io emits authenticated `foundation:ready`, not an active-tab counter.
- Existing css.devSourcemap warning remains; builds succeed. Secret scanning checks
  exact configured values only. No real deployed TLS/browser-cookie verification
  or Render/Neon deployment is claimed.
- Next: implement only Task 4.1 (login, session lifecycle and cross-tab coordination)
  from `docs/implementation-plan.md`. First inspect the existing store/plugin/proof,
  authentication helpers and API contract; load modern-web-guidance before UI work.
- Continue with Task 4.2 (authenticated layout/routes and inventory SSR), then 4.3
  (localization, preferences and shell states). Each has its own completion checks.
  Update task status and evidence separately; Stage 4 remains incomplete until all
  three tasks and the stage completion gate pass.
- Original source materials are locally available in Git-ignored `testtask-data/`;
  a clean clone needs them transferred separately. Use product.order for ownership.

## Stage 4 planning-only update

- Decomposed the existing scope into Tasks 4.1–4.3 with dependencies, boundaries and
  verification criteria; no application code or stage completion status changed.
- Formatting and diff checks passed for this documentation update. Stage 3 runtime
  and test results above are historical and were not rerun for this planning task.
