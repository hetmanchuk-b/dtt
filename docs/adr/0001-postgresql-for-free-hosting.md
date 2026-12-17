# PostgreSQL for free hosting

Status: Accepted

Date: 2026-12-17

## Context

The application must be published on strictly free hosting and retain mutations
across restarts. It requires a Node.js runtime for Nuxt SSR, REST and Socket.io.
SQLite was initially selected for simpler local setup, with a persistent Docker
volume. However, the evaluated Render Free deployment cannot attach a persistent
disk and discards local filesystem changes on restarts, redeploys and idle
shutdowns. Retaining SQLite there would violate the agreed persistence behavior.

## Decision

Use PostgreSQL both locally and in deployment. Run the application on Render Free
and store deployed data in Neon Free PostgreSQL. Use Docker Compose with a
persistent database volume locally. Do not maintain separate SQLite and
PostgreSQL implementations.

## Consequences

- Data survives application restarts independently of Render's filesystem.
- Local setup includes a PostgreSQL container and connection configuration.
- Deployment requires accounts with both hosting providers.
- Free-tier quotas and idle behavior still apply. External HTTP monitoring
  reduces Render idle shutdowns but does not guarantee uninterrupted availability.
- This decision supersedes the initial SQLite selection.

## References

- https://render.com/docs/free
- https://render.com/docs/docker
- https://render.com/docs/websocket
- https://neon.com/docs/introduction/plans
