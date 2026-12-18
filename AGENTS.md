# Agent instructions

## Start here

- Work from the repository root. Communicate with the user in Russian.
- Read `HANDOFF.md` and inspect `git status --short` before changing files.
  Preserve existing staged and unstaged work; do not reset or overwrite it.
- Read `docs/scope.md` for agreed behavior and exclusions, then only the relevant
  stage in `docs/implementation-plan.md`. Read source files before editing them.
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

- Keep `main` as the integration branch. Implement each bounded task in a short
  branch based on up-to-date `origin/main`; do not push task commits directly to
  `main`. Do not introduce a permanent `develop` branch.
- Prefer one independently reviewable result per branch/PR. A small stage can use
  one branch; split large stages into separate tasks. Start each independent task
  from updated `main`, rather than from an unmerged task branch.
- Use descriptive names: `feat/order-details`, `fix/order-selection`,
  `docs/branch-workflow`. Codex-created branches use the `codex/` prefix, such as
  `codex/feat-order-details`; Pi can use the task prefixes directly.
- Before creating a branch, inspect Git status, fetch `origin`, and ensure the
  base is current. Preserve existing work; never reset, discard or silently stash
  changes to switch branches. Continue an existing task on its existing branch.
- Make focused, meaningful commits. Run relevant checks before pushing; use the
  implementation quality gates above, or formatting and diff checks for docs.
- When the user authorizes publishing the task, push its branch and open a draft
  PR targeting `main`. Describe the problem/result, scope, verification actually
  performed, and remaining limitations. Report the branch and PR URL to the user.
- Keep review fixes on the same branch. Review the diff and resolve failures
  before marking the PR ready. Do not merge without user authorization; do not
  enable auto-merge or force-push by default.
- Prefer squash merge: one completed task becomes one commit on `main`. After
  confirmed merge, update local `main` with a fast-forward pull and remove the
  merged task branch when authorized. Never delete an unmerged branch.
- Update `HANDOFF.md` alongside task code: record the branch, current task, actual
  checks and next action, and distinguish implemented/verified from merged.
  Record the PR URL once available. Mark an entire stage complete only after all
  its tasks meet completion criteria and are merged into `main`.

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
