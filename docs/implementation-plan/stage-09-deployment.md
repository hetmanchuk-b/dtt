# Stage 9 — Free deployment and monitoring

## Work

- Configure Neon Free PostgreSQL, migrations and initial seed using server-only
  connection credentials. Use the provider's required TLS/pooling settings.
- Configure one Render Free application service from the repository Dockerfile.
  Serve Nuxt, REST and Socket.io under one origin and public port.
- Set runtime secrets, public origin, host/port and proxy-aware cookie behavior.
- Keep build configuration independent of database availability where feasible;
  run migrations through a documented deployment/startup procedure that does not
  rely on paid one-off jobs or reset data during redeploys.
- Verify HTTPS, direct nested-route SSR, authentication cookies, REST mutations,
  Socket.io upgrades and reconnection on the published application.
- Configure UptimeRobot Free for the public health endpoint at the agreed check
  interval. Do not query Neon from this endpoint or count monitoring as a tab.
- Select free plans only. Use available spend controls and avoid enabling paid
  upgrades or automatic overages. Record quotas and account setup requirements.
- Confirm that a Render redeploy preserves PostgreSQL changes and that reset
  remains available to the reviewer.
- Record the public URL and monitoring setup outcome. If account access is needed,
  complete the deployable configuration first, then request the specific missing
  access; do not mark deployment complete before verification.

## Ready when

- The published URL works through the required workflows using persistent data.
- HTTPS WebSocket connections work through the hosting proxy.
- Monitoring is configured and observed; free-tier limitations are documented
  without promising uninterrupted availability.

[Back to plan index](index.md).
