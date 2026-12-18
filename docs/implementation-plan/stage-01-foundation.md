# Stage 1 — Project foundation and runtime compatibility

Status: Completed locally. See [acceptance.md](../acceptance.md) for evidence.

## Work

- Check the repository, applicable instructions and installed Node/package-manager
  tooling. Initialize Git if needed; do not invent a remote repository URL.
- Scaffold Nuxt with TypeScript and SSR enabled.
- Configure linting, formatting, type checking and a unit-test runner.
- Add Bootstrap and the scoped-style convention.
- Define scripts for development, build, production startup and quality checks.
- Add environment validation and `.env.example` without working secrets. Keep
  database credentials and JWT signing material on the server.
- Prove that a Vuex store can be created per SSR request, serialized safely and
  hydrated without leaking state between requests.
- Prove Socket.io integration with the production Node HTTP server on the same
  public port as Nuxt. Select and document a supported Nitro integration or a
  small custom Node entry point after checking the installed version.
- Verify both a direct HTTP request and an actual WebSocket upgrade. Development
  success alone is insufficient; do not defer this compatibility check until UI
  implementation is complete.
- Establish `/api/health` without database access, authentication or sockets.
- Add a production Dockerfile and an initial Compose configuration. Check that
  the production build fits the selected hosting resources; adapt the build
  procedure if necessary without adding a paid service.

## Ready when

- A production container serves an SSR page and accepts a Socket.io connection
  through one port.
- Separate SSR requests cannot observe each other's store state.
- Missing required configuration fails clearly; no secret appears in browser
  bundles or SSR payloads.
- Initial lint, formatting, type checks and meaningful foundation tests pass.

[Back to plan index](index.md).
