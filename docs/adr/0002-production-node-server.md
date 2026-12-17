# ADR 0002: Shared Node HTTP server for Nuxt and Socket.io

Status: Accepted

## Context

The application must serve SSR pages, REST endpoints and Socket.io
through one public port in one deployable service.

The installed stack uses Nuxt 4.7.1 and Nitro 2.14.0.

## Decision

Use Nitro's `node` preset with static asset serving enabled.
A custom entry point, `runtime/server.mjs`, creates a Node HTTP server
using Nitro's exported listener and attaches Socket.io to that server.

Validate environment configuration before loading the Nitro output.

## Consequences

Production starts through `pnpm start` or the Docker entry point.
Socket compatibility checks must target this entry point.

The custom entry point owns server startup and must accommodate
future authentication, database lifecycle and shutdown behavior.

Socket authentication and the active-tab counter remain deferred
to their planned stages.
