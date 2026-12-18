# Agent instructions

## Start here

- Work from the repository root. Communicate with the user in Russian.
- Read `HANDOFF.md` and inspect `git status --short` before changing files.
  Preserve existing staged and unstaged work; do not reset or overwrite it.
- Read `docs/scope.md` for agreed behavior and exclusions, then the shared rules
  in `docs/implementation-plan/index.md` and only the relevant stage file linked
  there. Read source files before editing them.
- Load other context on demand: `GLOSSARY.md` for domain terms,
  `docs/adr/` for architectural decisions, `docs/acceptance.md` for past evidence.
- Explicit current user instructions take precedence over these files. If code
  and documentation disagree, inspect the evidence and report the discrepancy.
  Past successful checks are not proof that the current working tree passes.

## Scope and source material

- Implement mandatory requirements and Junior+ additions only. Do not expand
  into Middle/Middle+ features or excluded screenshot controls.
- Assignment materials are versioned: `docs/original-assignment.md`,
  `testtask-data/app.js`, and `testtask-data/design/1.png` through `4.png`.
  The original PDF was removed after transcription. Request any missing source
  material when needed rather than inventing its contents.
- Read `docs/original-assignment.md` for the page-verified Markdown transcription
  of the PDF. Use it on demand; agreed scope and clarifications remain in
  `docs/scope.md`. The transcription does not replace screenshots or `app.js`.
- Treat `app.js` as a domain reference, not executable application code: it has
  syntax errors and incorrect all-products getters. Ownership is `product.order`.
- Keep a dependency-ordered plan without duration estimates or time budgets.

## Architecture and invariants

- Nuxt 4, Vue 3, TypeScript, Vuex 4, Bootstrap, PostgreSQL and Socket.io.
  Use pnpm and preserve its lockfile, workspace settings and Vuex patch.
- One repository and one deployable application service. Production starts with
  `pnpm start`: `runtime/server.mjs` attaches Nitro and Socket.io to one HTTP server.
- Create Vuex state per SSR request and hydrate it explicitly. Never share user
  state across requests. Keep browser globals out of server execution.
- PostgreSQL is the source of truth. Use foreign keys and transactions; deleting
  an order removes its products atomically. Store and calculate money exactly;
  USD and UAH are independent prices, not exchange-rate conversions.
- Target authentication: JWT in an HttpOnly cookie, validated server-side;
  Web Storage is for preferences only. Follow scope for expiry and cross-tab logout.
- Socket.io's product role is the authenticated active-tab counter only.
  `/api/health` must not query the database or establish sockets.
- Use Bootstrap with scoped component styles; follow repository formatting.
- Hosting must remain strictly free. Do not introduce paid services.

## Commands and verification

- Inspect `package.json` for available commands. Tooling versions last recorded
  in `HANDOFF.md` are historical; verify the actual environment when needed.
- Install: `pnpm install --frozen-lockfile`.
- Develop: `pnpm dev`. Required runtime configuration is described by
  `.env.example` and `runtime/config.mjs`.
- Local production stack: `docker compose up --build -d`.
  Host database: `localhost:5433`; within Compose: `db:5432`.
- Quality gates for implementation: `pnpm lint`, `pnpm format:check`,
  `pnpm typecheck`, `pnpm test`, `pnpm build`.
- With production running on port 3000: `pnpm test:ssr`, `pnpm test:socket`,
  `pnpm test:secrets`. The last check also needs `.output` and local `.env`.
- Run relevant focused checks during work and required gates before declaring a
  stage complete. For documentation-only edits, check formatting and diff.
- Add meaningful tests for observable behavior and risks. Report commands,
  outcomes and anything not verified; do not claim deployment from a local build.

## Working safely

- Do not print or commit `.env`, database credentials or JWT signing secrets.
- Do not edit generated `.nuxt/`, `.output/` or `node_modules/` files.
- Ordinary shutdown: `docker compose down`; do not add `-v` and delete the database.
- Run destructive data checks against isolated test data, never the public demo.
- Keep changes scoped to the requested task. Avoid unrelated dependency upgrades.

## Branches and pull requests

- Use one branch per finished task, based on up-to-date `main`. A small stage
  can use one branch; split larger stages into independently reviewable tasks.
  Continue review fixes on the same branch. Do not push task commits to `main`.
- Use descriptive names such as `feat/order-details` or `docs/branch-workflow`.
  Codex-created branches use the `codex/` prefix. Preserve existing work when
  switching branches; do not discard or silently stash changes.
- Make meaningful commits and run the checks appropriate to the change. When
  publishing is authorized, push the branch and open a PR into `main` with a
  short description of the result and verification. Use a draft for unfinished
  work; Codex opens new PRs as drafts by default under its host instructions.
- Review the changes and resolve check failures before merging. Merge only with
  user authorization, preferably using squash merge. After a confirmed merge,
  deleting that task's local and remote branches is part of normal cleanup.
  Start the next independent task from updated `main`.
- Keep `HANDOFF.md` focused on implementation, checks and the next action.
  Distinguish implemented/verified from merged; stage completion depends on its
  acceptance criteria. A PR URL is optional and does not warrant an extra commit.

## Session handoff

- Work on one bounded task at a time; fetch supporting context when needed rather
  than loading every document and source file into each conversation.
- Before ending or compacting a substantial session, update `HANDOFF.md` with
  implemented work, unfinished work, checks actually run, blockers and the next
  concrete action. Keep it a current snapshot, not a conversation transcript.
- Update stage status in the plan and evidence in `docs/acceptance.md` when a
  stage changes. Record meaningful architectural decisions in an ADR.
- Do not duplicate requirements across new memory files. See
  `docs/agent-workflow.md` for the user's Pi session workflow.
