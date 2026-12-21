# Stage 9 — Free deployment and monitoring

Status: Stage 9 acceptance completed. Tasks 9.1–9.2 are merged (`df2e55a`,
PR #17; `15db007`, PR #18); the HEAD health fix is merged as `9d7e1bf` (PR #19)
and public GET/HEAD checks pass. The user confirms UptimeRobot Up, five-minute
checks and email notifications enabled. Final evidence documentation PR merge
is pending; Stage 10 has not started.

## Dependencies and workflow

Proceed in order: **9.1 → 9.2 → 9.3**. Use a separate branch/PR for each task;
start the next task from updated main after the preceding task is merged.
Configuration readiness alone does not prove public deployment or monitoring.
Use free plans only; do not enable paid upgrades or automatic overages.

## Task 9.1 — Deployment preparation

Status: Completed locally and merged as `df2e55a` (PR #17). Configuration and procedures:
[deployment guide](../deployment.md), `render.yaml` and
[ADR 0009](../adr/0009-opt-in-hosted-database-preparation.md). Local verification:
[acceptance evidence](../acceptance.md#task-91-deployment-preparation).
Provider/account and hosted checks remain Task 9.2, not blockers to configuration
preparation and not evidence of public deployment.

### Work

- Check the repository Dockerfile and runtime for one Render Free application
  service serving Nuxt, REST and Socket.io under one origin and public port.
- Prepare and document migration and initial seed procedures that do not rely on
  paid one-off jobs or reset existing data during startup or redeploys.
- Keep builds independent of database availability where feasible.
- Document Neon Free PostgreSQL connection requirements, including the provider's
  required TLS/pooling settings, and Render runtime configuration: server-only
  secrets, public origin, host/port and proxy-aware cookie behavior.
- Verify the deployable configuration locally and submit a separate PR. Do not
  provision services or claim a public deployment as part of this task.

### Ready when

- Deployment configuration and procedures are documented and locally verified.
- Initial setup is distinguished from ordinary startup/redeploy and explicit demo
  reset; existing data is not silently reseeded.
- Missing account access or provider-only checks are listed explicitly.

## Task 9.2 — Publication and hosted verification

Depends on Task 9.1 being merged.

Status: Hosted acceptance completed and merged as `15db007` (PR #18). The user published <https://dzencode-tt.onrender.com> with Neon
PostgreSQL 18 and confirmed session/data continuity, deletion persistence after
redeploy and demo restore. Hosted SSR, cookie and WSS/reconnection checks passed.
Both Free plans, Frankfurt regions and no paid options are user-confirmed. Manual
destructive checks on the public demo were an explicit user-authorized exception
to the usual isolation rule; no automatic destructive tests were run there.
See [acceptance evidence and verification boundaries](../acceptance.md#task-92-hosted-deployment-verification).

### Work

- With the user's participation, configure Neon Free and Render Free accounts and
  services. Request specific missing access only after deployable configuration
  is ready; enter secrets through provider settings, never through chat or Git.
- Verify current free-tier quotas and available spend controls. Avoid enabling
  paid upgrades or automatic overages; record account setup requirements.
- Apply migrations and initial seed safely, then deploy the application.
- Verify HTTPS, direct nested-route SSR, authentication cookies, REST mutations,
  Socket.io upgrades and reconnection through the hosting proxy.
- Confirm that a Render redeploy preserves PostgreSQL changes and that the demo
  reset remains available to the reviewer.
- Record the public URL and actual hosted verification evidence. Keep destructive
  checks isolated from the public demo data.

### Ready when

- The published URL works through the required workflows using persistent data.
- HTTPS WebSocket connections and reconnection work through the hosting proxy.
- Data persistence across a redeploy is verified, not inferred from configuration.
- Account/access blockers are resolved; deployment is not marked complete based
  only on a local build or prepared configuration.

## Task 9.3 — Monitoring and stage acceptance

Depends on Task 9.2 being merged and its public URL being available.

Status: Completed using combined automated checks and user-operated monitoring
observations. The initial HEAD 404 was fixed in merged PR #19; public GET/HEAD
checks now pass. The user confirms Up, a five-minute interval and email alerts
enabled. Final evidence is on `codex/monitoring-acceptance`, based on `9d7e1bf`;
its documentation PR is not yet merged. Email delivery/history export and an
independent provider billing audit were not tested or claimed. See
[acceptance evidence and boundaries](../acceptance.md#task-93-monitoring-and-head-health-compatibility).

### Work

- Configure UptimeRobot Free for the public `/api/health` endpoint at the agreed
  five-minute interval, subject to verified current free-plan availability.
- Verify that health checks do not query Neon, establish Socket.io connections or
  count as active application tabs.
- Observe monitoring checks and record the outcome, public URL, free-tier quotas
  and limitations without promising uninterrupted availability.
- Update acceptance evidence, stage status and HANDOFF with the actual results
  and any remaining blockers.

### Ready when

- Monitoring is configured and observed against the public deployment.
- Hosted workflow, persistence and monitoring evidence is recorded.
- Free-tier limitations and account setup requirements are documented.

[Back to plan index](index.md).
