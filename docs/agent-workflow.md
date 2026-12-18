# Managing context in Pi

Run Pi from the `dzencode-tt` root so it loads the root `AGENTS.md`.
This guide is intended for the Pi coding agent from the pi-mono / Pi project.

## Where context lives

| File                                | Purpose                                                | When to read / update                                               |
| ----------------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------- |
| `AGENTS.md`                         | Permanent rules, constraints, commands and context map | Loaded at startup; update when rules change                         |
| `HANDOFF.md`                        | Current state, unfinished task and next step           | Read at the start; update before handing off work                   |
| `docs/scope.md`                     | Agreed requirements and exclusions                     | When choosing a task or clarifying behavior                         |
| `docs/implementation-plan/index.md` | Shared rules and navigation to per-stage plans         | Read shared rules and the relevant stage file; update stage status  |
| `docs/acceptance.md`                | Actual verification results                            | After verifying a stage; distinguish previous results from new ones |
| `docs/adr/`                         | Reasons behind significant architectural decisions     | When working on architecture                                        |
| `GLOSSARY.md`                       | Definitions of domain terms                            | When working on the data model and terminology                      |
| `testtask-data/`                    | Original data example and mockups                      | As needed for the task; included in the Git repository              |

Separate `MEMORY.md`, `CONTEXT.md` and a second task list containing the same
information are unnecessary: they would create diverging versions of the current
state. `README.md` documents the current setup and verification commands.

## Starting the next task

Open a terminal in the project root and run `pi`. Provide a concrete task,
boundaries and completion criteria. For example:

```text
Continue Stage 2. Read HANDOFF.md, the scope, docs/implementation-plan/index.md
and docs/implementation-plan/stage-02-database.md.
Check git status and testtask-data/app.js. Implement the PostgreSQL model,
migrations and a reproducible demonstration dataset according to the plan.
Do not move on to authentication or UI. Verify the stage's completion criteria,
then update the handoff, stage status and results of checks actually performed.
```

A large stage can be split into several sessions, each producing a separately
verifiable result: for example, the model and migrations first, then seeding and
integrity checks. Do not ask the agent to implement the entire project in one go.

## Branch and PR workflow

Use `main` plus one branch per finished task. A small stage can fit in one PR;
large stages can be split into independently reviewable tasks. Continue an
existing task and its review fixes on the same branch.

1. Check Git status and preserve existing work. For a new task with a clean
   working tree, update `main` and create a descriptive branch:

   ```sh
   git switch main
   git pull --ff-only origin main
   git switch -c feat/order-details
   ```

   Pi can use `feat/`, `fix/` or `docs/` names; Codex uses the `codex/` prefix.
   If switching or updating fails, inspect the cause without discarding changes.

2. Implement the task, make meaningful commits and run the checks appropriate
   to the change, as listed in `AGENTS.md`.
3. When publishing is authorized, push the branch and open one PR into `main`:

   ```sh
   git push -u origin feat/order-details
   ```

   Describe what changed and how it was checked. A draft is useful for unfinished
   work; Codex opens new PRs as drafts by default under its host instructions.

4. Review the diff and behavior, address feedback on the same branch and fix
   failed checks. Merge only after the user authorizes it, preferably with
   **Squash and merge** so one task becomes one commit on `main`.
5. After a confirmed merge, delete the merged task's local and remote branches
   as normal cleanup. Start the next task from updated `main`.

Keep the handoff focused on what is implemented, what was checked and what comes
next. Distinguish implemented/verified work from merged work. Stage completion
follows its acceptance criteria; merge status is recorded separately. Including
a PR URL is optional and does not require an extra commit.

Do not push task commits directly to `main` or delete unmerged branches. This
workflow does not require a permanent `develop` branch or additional GitHub
protection settings. Session commands such as `/fork` do not create Git branches.

## Continuing and switching sessions

- `pi -c` continues the most recent session; `pi -r` lets you select a saved one.
- `/compact` reduces the current session's history. First ask the agent to save
  an up-to-date handoff, then provide compaction instructions, for example:
  `/compact Preserve the current task, constraints, changed files, verification results, unfinished actions and next step.`
- For the next independent stage, start a new session with `pi` and begin with
  the current handoff. Previous experiments should not occupy its context.
- `/tree` lets you return to a branch point in the history; `/fork` creates a
  separate session from an earlier message. These commands manage conversation
  history, not file isolation: working-directory changes remain shared.

Compacted history can lose details. Verifiable facts and decisions should remain
in the repository. Do not copy long logs into `AGENTS.md` or the handoff; the
command, result, reason for failure and next action are sufficient.

## What to save before stopping

Ask the agent to update `HANDOFF.md`:

```text
Finish the current safe operation and prepare a handoff.
Record the current stage and subtask, what is implemented, what remains,
important changed files, verification commands and results, known failures
and the first concrete step for the next session. Identify unverified
assumptions. Do not include secrets or present previous checks as new ones.
```

If a task is interrupted, explicitly record which changes are unfinished and
which processes or containers are still running. Do not mark an entire stage
complete based on a single subtask. A handoff does not require a commit;
preserve the Git index state and uncommitted changes.

## Moving the project to another machine

The Git repository includes `docs/original-assignment.md`, `testtask-data/app.js`
and the mockups in `testtask-data/design/`. The original PDF was removed after
its contents were transcribed and visually verified. A clone includes the
assignment text and supporting materials. The original `app.js` is a reference
with syntax errors, so ESLint and Prettier exclude `testtask-data/`.
Configure secrets locally on the other machine using `.env.example`.

This workflow does not require replacing Pi's system prompt or installing
extensions. Start with the existing files and built-in session management.

Pi documentation:
[usage and context files](https://github.com/earendil-works/pi/blob/main/packages/coding-agent/docs/usage.md).
