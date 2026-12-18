# Managing context in Pi

Run Pi from the `dzencode-tt` root so it loads the root `AGENTS.md`.
This guide is intended for the Pi coding agent from the pi-mono / Pi project.

## Where context lives

| File                          | Purpose                                                | When to read / update                                               |
| ----------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------- |
| `AGENTS.md`                   | Permanent rules, constraints, commands and context map | Loaded at startup; update when rules change                         |
| `HANDOFF.md`                  | Current state, unfinished task and next step           | Read at the start; update before handing off work                   |
| `docs/scope.md`               | Agreed requirements and exclusions                     | When choosing a task or clarifying behavior                         |
| `docs/implementation-plan.md` | Stages and completion criteria                         | Read the relevant stage; update its status                          |
| `docs/acceptance.md`          | Actual verification results                            | After verifying a stage; distinguish previous results from new ones |
| `docs/adr/`                   | Reasons behind significant architectural decisions     | When working on architecture                                        |
| `GLOSSARY.md`                 | Definitions of domain terms                            | When working on the data model and terminology                      |
| `testtask-data/`              | Original data example and mockups                      | As needed for the task; included in the Git repository              |

Separate `MEMORY.md`, `CONTEXT.md` and a second task list containing the same
information are unnecessary: they would create diverging versions of the current
state. `README.md` documents the current setup and verification commands.

## Starting the next task

Open a terminal in the project root and run `pi`. Provide a concrete task,
boundaries and completion criteria. For example:

```text
Continue Stage 2. Read HANDOFF.md, the scope and the Stage 2 section of the plan.
Check git status and testtask-data/app.js. Implement the PostgreSQL model,
migrations and a reproducible demonstration dataset according to the plan.
Do not move on to authentication or UI. Verify the stage's completion criteria,
then update the handoff, stage status and results of checks actually performed.
```

A large stage can be split into several sessions, each producing a separately
verifiable result: for example, the model and migrations first, then seeding and
integrity checks. Do not ask the agent to implement the entire project in one go.

## Branch and PR workflow

Use `main` plus short task branches. Each branch should produce one coherent,
reviewable result. A small stage can fit in one PR; split larger stages into
independent tasks, such as order details, product filtering and order deletion.
A permanent `develop` branch is unnecessary for this project.

1. Inspect `git status --short` and the handoff. If continuing an unfinished task,
   use its existing branch. Preserve staged and unstaged changes.
2. For a new task with a clean working tree, update `main` and create a branch:

   ```sh
   git fetch origin
   git switch main
   git pull --ff-only origin main
   git switch -c feat/order-details
   ```

   Use `feat/`, `fix/` or `docs/` names in Pi. Codex uses names such as
   `codex/feat-order-details`. If local `main` has diverged or changes prevent
   switching, inspect and resolve the situation without discarding user work.

3. Implement the bounded task, add relevant tests and make meaningful commits.
   Update the handoff in the same branch. Run the checks required by `AGENTS.md`;
   documentation-only edits need formatting and diff checks.
4. When publishing is authorized, push the task branch:

   ```sh
   git push -u origin feat/order-details
   ```

   Open a draft PR from that branch into `main`. Describe what changed, why,
   verification results and remaining limitations. Provide its URL to the user.
   If PR creation is unavailable, report the limitation and provide a compare URL.

5. Review the diff and behavior. Address feedback on the same branch, rerun checks
   affected by fixes, and mark the PR ready when review and checks are complete.
   The agent must obtain user authorization before merging.
6. Prefer **Squash and merge**, yielding one completed-task commit in `main`.
   After the merge is confirmed, update local `main` with `git pull --ff-only`.
   Delete the merged local and remote task branch when authorized. Start the
   next independent task from the updated `main`.

Do not push task commits directly to `main`, force-push by default, enable
auto-merge without authorization, or delete unmerged branches. Branch protection
and required CI checks can enforce the workflow on GitHub; documenting it does
not configure those settings.

Include the branch, PR URL when available, actual check results and next action
in the handoff. Distinguish these states explicitly:

- Implemented and verified on the task branch; PR pending review or merge.
- Merged into `main`; ready for subsequent independent work.

A stage is complete only when every task meets its completion criteria and has
been merged. Commit the pre-merge handoff with the task; record the confirmed
merge in the next handoff update rather than opening a separate PR just to record
the merge. Session history and `/fork` do not create Git branches.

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
