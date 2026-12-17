# Acceptance evidence

## Stage 1

### Verified

- Nuxt application builds and serves SSR HTML.
- ESLint, Prettier, TypeScript checking and Vitest are configured.
- Bootstrap styles load.
- Vuex factory instances have independent state.
- Server-created Vuex state hydrates correctly in the browser.
- Fifteen concurrent/interleaved SSR requests return their requested locale.
- Production HTTP and Socket.io WebSocket traffic share port 3000.
- The health endpoint responds without querying PostgreSQL.
- Invalid environment configuration prevents dev and production startup.
- Production build succeeds without a JWT secret.
- Configured JWT secret and local database URL are absent from the
  scanned local build files and returned SSR HTML.
- Docker Compose starts the application and PostgreSQL.
- PostgreSQL data survives `docker compose down` followed by `up`.
- Application runs with a 512 MiB memory limit.
- Observed memory snapshot: 30.03 MiB; OOMKilled=false; Restarts=0.

### Commands

- pnpm lint
- pnpm format:check
- pnpm typecheck
- pnpm test
- pnpm build
- pnpm test:ssr
- pnpm test:socket
- pnpm test:secrets
- docker compose up --build -d
- docker compose ps

### Compatibility notes

- TypeScript is pinned to the compatible 5.9 release.
- Vuex 4.1.0 requires the committed pnpm patch exposing its type declarations.
- Local PostgreSQL uses localhost:5433; containers use db:5432.
- The SSR proof screen temporarily accepts ssrLocale and delays rendering.
  Replace this proof when implementing the application shell.
- The secret scanner checks exact configured values, not every possible leak.
- Memory evidence covers the foundation, not the completed application.
- Render deployment and hosting build verification remain pending.
- A css.devSourcemap deprecation warning appears during dev/build.
  Its source is not yet established; commands complete successfully.
