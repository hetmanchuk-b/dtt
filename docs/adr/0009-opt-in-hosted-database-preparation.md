# ADR 0009: Opt-in hosted database preparation before HTTP startup

Status: Accepted for Task 9.1; hosted verification remains Task 9.2.

## Context

Render Free has no shell/SSH, one-off jobs or paid pre-deploy command facility.
The production image already contains the migration/seed CLI, but its normal CMD
opens HTTP without preparing a fresh database. An external manual migration
procedure is possible, but requires separate handling of production credentials
on a trusted workstation and can leave a new service answering process health
checks before the database has been prepared.

## Decision

- Add explicit `DATABASE_PREPARE_ON_START=true` for the Render service. Absent or
  `false` preserves the existing manual local lifecycle; other values fail config
  validation. This narrowly supersedes ADR 0003's no-startup-preparation rule for
  explicitly opted-in hosting only, not dev or ordinary local Compose.
- Before importing Nitro or listening on HTTP, reuse the existing transactional
  migration runner and guarded initial seed. Do not introduce a reset, a separate
  service/job, credentials at build time or a second baseline implementation.
- Initial seed remains marker-guarded, including after intentional deletion of all
  orders. Preparation failure exits nonzero with a credential-safe diagnostic.
  Migrations and seed are separate transactions; committed migrations are not
  rolled back if seed fails. Existing lock/checksum/refusal behavior is unchanged.
- Keep the health handler database-free. Opted-in process startup connects once;
  health requests do not prepare/query the database. Default startup and builds
  still require no live database.
- Use one direct Neon connection URL with verified TLS and the existing five-client
  application pool. This is a small single-instance choice, not a claim that the
  current transaction-scoped advisory lock forbids transaction pooling. Future
  pooled runtime or different migration needs require revisiting this procedure.
- Keep the Blueprint on `plan: free`, manual deploy triggering and no paid add-ons.
  Account setup, provider validation and public deployment are separate tasks.

## Consequences

A fresh hosted instance initializes safely without a paid deployment hook or
manual production CLI session. Cold wakes/redeploys recheck migrations and the
seed marker and require database connectivity before serving traffic. Monitoring
alone does not continuously query Neon. Startup failures remain visible to Render
as failed deployments, rather than an initialized-looking health response.

Concurrent deploys serialize migration batches and initial seeding, but a previous
instance may still serve requests. Future schema changes must remain compatible
with overlapping old/new versions. No automatic schema rollback is provided;
older code can refuse a database containing newer migration records. The Docker
CMD and one-service runtime contract remain unchanged.

See [deployment procedures](../deployment.md) for configuration, free-tier caveats
and the still-pending hosted acceptance gates.
