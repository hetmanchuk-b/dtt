# Development handoff

## Current state

Stages 1 and 2 are completed locally. Stage 3 has not started.
Stage 2 evidence is in `docs/acceptance.md`; deployment remains unverified.

Read `AGENTS.md` first for repository rules and context-loading guidance.
For the next stage, read the relevant sections of:

- docs/scope.md
- docs/implementation-plan.md
- docs/acceptance.md
- docs/adr/
- GLOSSARY.md
- package.json
- compose.yaml
- runtime/server.mjs
- runtime/config.mjs

## Tooling and compatibility

- Node.js 26.15.0.
- pnpm 12.29.0.
- TypeScript is pinned to a compatible 5.9 version.
- Vuex 4.1.0 uses a committed pnpm patch exposing type declarations.
- Preserve patches/, pnpm-lock.yaml and pnpm-workspace.yaml.

## Architecture

- Nuxt SSR with request-isolated Vuex stores.
- Vuex hydration uses Nuxt useHydration.
- Nitro node preset with serveStatic enabled.
- runtime/server.mjs attaches Nitro and Socket.io to one HTTP server.
- Production starts through pnpm start or Docker.
- Environment validation runs before dev and production startup.
- Build does not require a JWT secret or an available database.
- Server-only lazy PostgreSQL pool, schema, ordered migrations, exact currency
  serialization, transactional deletion/reset and reproducible baseline exist.
- Read `docs/adr/0003-inventory-storage-and-reset.md` before using the data layer.
- Startup never migrates/seeds. Use `pnpm db:migrate` then `pnpm db:seed`, or the
  documented container commands. Reset is only a server primitive, not an endpoint.
- Socket authentication and the active-tab counter are not implemented yet.

## Local infrastructure

- docker compose up --build -d
- Application: http://localhost:3000
- Host database address: localhost:5433
- Database address inside Compose: db:5432
- PostgreSQL data persists in a named volume.
- docker compose down preserves data; do not add -v for ordinary shutdown.
- Application container has a 512 MiB memory limit.
- Secrets are in ignored .env; never print or commit them.

## Verification

Quality checks:

- pnpm lint
- pnpm format:check
- pnpm typecheck
- pnpm test
- pnpm build

With the production application running on port 3000:

- pnpm test:ssr
- pnpm test:socket
- pnpm test:secrets

The secret check also requires a local .output build and .env.
Stage 1 handoff evidence is historical. During Stage 2, all checks above were
rerun and passed; Vitest now has 15 tests in three files. Foundation SSR, socket
and secret checks also passed with the Compose database stopped.

Stage 2 checks actually performed:

- PostgreSQL 17.12 integration against random isolated schemas: concurrent ordered
  migrations, checksum rejection, concurrent seed/no-op and nonempty refusal,
  6 orders/20 products/3 types/one empty order, ownership and FK constraints,
  warranty semantics across a non-UTC database timezone, independent exact sums
  (including values beyond bigint totals), cascade, rollback, atomic reset failure,
  reset/delete serialization, reconnect and repeated-reset reproducibility.
- Adversarial URL `options` attempting search_path=public: the test forced its own
  schema; a public sentinel was unchanged and no test schemas remained.
- Final Docker image rebuilt successfully; packaged migration/seed commands ran
  against a separate temporary database. After deletion and Compose down/up,
  5 orders/16 products remained; seed did not restore them. Temporary databases
  were removed, not the application database or volume.
- Graceful app container stop exited 0. Independent review found a test-isolation
  defect, then confirmed its fix. `git diff --check` and formatting passed.

The normal application database was deliberately not migrated/seeded during
verification; use the explicit setup commands when preparing local inventory.

## Temporary proof and known limitations

- app/app.vue is a foundation proof screen.
- ssrLocale query handling and the artificial SSR delay are temporary.
- Replace the proof and adapt its test when implementing the application shell.
- Socket.io currently emits foundation:ready without authentication.
- css.devSourcemap deprecation warning remains unresolved.
  Dev and build complete successfully.
- Secret scanning checks exact configured values only.
- Memory observation covers the foundation, not the finished application.
- Deployment and actual Render build verification remain pending.

## Next work

Implement Stage 3 authentication and protected REST according to
`docs/implementation-plan.md`. Do not expose existing read/delete/reset primitives
without server-side authentication and mutation protection.
The supplied reference is `testtask-data/app.js`; screenshots are in
`testtask-data/design/` and the original PDF is `testtask-data/JavaScript _ VueJS.pdf`.
These files are available locally but `testtask-data/` is Git-ignored and will not
be included in a clean clone. Preserve the originals; request them if absent.
The reference has missing commas and incorrect all-products getters; use
`product.order` for ownership as agreed in scope.

First read the Stage 3 section, scope authentication contract and ADR 0003.
Reuse the existing server-only inventory functions and the single baseline.
Prices in JSON are exact decimal strings; warranty boundaries are calendar dates,
not JavaScript Date instants. Wire the shared photo error helper when building
image components in the later UI stage. The SSR proof screen is still unchanged.

## Pi context preparation (2026-12-17)

- Added root `AGENTS.md` with permanent rules and on-demand context navigation.
- Added `docs/agent-workflow.md` with session-start and handoff prompts.
- Clarified plan status: Stage 1 completed locally; Stages 2-10 pending.
- No application code changed as part of this preparation.
- Documentation formatted with Prettier; `git diff --check` passed.
- Existing working-tree edits to `.gitignore` and `HANDOFF.md` were present
  before this preparation; preserve them and inspect Git status before continuing.

Keep the agreed mandatory and Junior+ scope.
Use Vuex, PostgreSQL and one deployable application service.
Do not introduce Middle/Middle+ features or paid services.
