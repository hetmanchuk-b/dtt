# Implementation Plan

Status: Stages 1–8 completed locally and merged. Overview task merges:
`5f581f0` ([PR #10](https://github.com/hetmanchuk-b/dtt/pull/10)),
`50d4a7d` ([PR #11](https://github.com/hetmanchuk-b/dtt/pull/11)),
`b35dd98` ([PR #12](https://github.com/hetmanchuk-b/dtt/pull/12)) and
`4cfd549` ([PR #13](https://github.com/hetmanchuk-b/dtt/pull/13)).
Stage 8 is merged as `e253cb1` ([PR #14](https://github.com/hetmanchuk-b/dtt/pull/14)).
The user-requested smooth-refresh follow-up is implemented/verified locally and
merged as `045e2a8` ([PR #15](https://github.com/hetmanchuk-b/dtt/pull/15));
see [acceptance evidence](../acceptance.md#smooth-inventory-refresh-follow-up).
Stage 9 acceptance is complete: Tasks 9.1–9.2 are merged as `df2e55a` (PR #17)
and `15db007` (PR #18); HEAD health compatibility is merged as `9d7e1bf` (PR #19).
Public application: <https://dzencode-tt.onrender.com>. Public GET/HEAD checks pass;
the user confirms UptimeRobot Up, five-minute checks and email alerts enabled.
Final Task 9.3 evidence is merged as `298b3d5` (PR #20). Stage 10 has not started.
The user requested eight [pre-Stage-10 follow-ups](pre-stage-10-refinements.md).
Their requirements were merged in PR #21. Task A (presentation/product condition)
is verified and merged as `c69cc95` (PR #22). Task B (related-order URL navigation)
is merged as `79c33ee` (PR #23). Task D (individual product deletion) is verified
and merged as `dbdd503` (PR #24). Task E (order creation) is verified and merged as
`40359e9` (PR #25). Task F is verified and merged as `d938eda` (PR #26).
The separately requested string-serial follow-up is verified and merged as
`d142baf` (PR #27). Task C is canceled by explicit user decision: leave the chart
transition unchanged, without investigation or a fix. Stage 10 documentation and
handoff are completed on `docs/stage-10-readme-handoff` (PR pending merge;
clean-start verified by the user, Render deployment verification left to the user).
Local acceptance is separate from merge status; see each stage and
[HANDOFF.md](../../HANDOFF.md) for details.

## Purpose and rules

Deliver the confirmed scope in [scope.md](../scope.md). This is a dependency-ordered
implementation plan, not a schedule: it has no calendar dates, duration estimates,
deadlines or time budgets. Session lifetime, monitoring intervals and other runtime
behavior remain part of the product requirements, not planning constraints.

Stage 1 evidence: [acceptance.md](../acceptance.md). Document creation does not mean
later stages have started. Update stage status and validation evidence as work
is completed.

- Implement every mandatory requirement and every Junior+ addition.
- Do not add Middle or Middle+ features to demonstrate extra technologies.
- Use Vuex as required; do not substitute Pinia.
- Keep one repository and one deployable application service. Avoid a monorepo
  and an independently deployed API unless a demonstrated compatibility issue
  requires reconsidering this decision.
- Keep PostgreSQL as the shared source of truth. Vuex represents application
  state; Web Storage holds preferences, not authentication credentials.
- Keep the deployed application strictly within free plans.
- Record domain terms in [GLOSSARY.md](../../GLOSSARY.md) and meaningful trade-offs
  in ADRs. Do not create an ADR for every ordinary implementation choice.
- Preserve the agreed feature exclusions even where screenshots contain extra
  controls.

## Target architecture

| Area            | Approach                                                                      |
| --------------- | ----------------------------------------------------------------------------- |
| Application     | Vue 3, Nuxt SSR and TypeScript                                                |
| Navigation      | Nuxt routes: login, orders, products and overview                             |
| State           | Request-isolated Vuex store with explicit hydration                           |
| HTTP API        | Same-origin REST handlers in the application server                           |
| Database        | PostgreSQL, migrations, foreign keys and transactions                         |
| Authentication  | Demo account, JWT in an HttpOnly cookie, server validation                    |
| Realtime        | Socket.io, authenticated active-tab count only                                |
| Styling         | Bootstrap with scoped component styles and shared design tokens               |
| Localization    | RU, EN and UK; Russian default; persisted language selection                  |
| Chart           | Product counts by type; Chart.js 4.6.3, browser-only lazy bar renderer        |
| Map             | One fictional warehouse; Leaflet 1.9.4 with free best-effort OSM raster tiles |
| Tests           | Vitest and Vue Test Utils are initial candidates for unit/component tests     |
| Local execution | Docker Compose: application and PostgreSQL with a volume                      |
| Deployment      | Render Free application, Neon Free PostgreSQL                                 |
| Monitoring      | UptimeRobot Free checking a lightweight public health endpoint                |

Select compatible stable dependency versions during setup and commit the lockfile.
Do not assume that the newest framework or mapping prerelease is appropriate.
Library candidates may change for compatibility without changing product scope.

## Stages and navigation

Read the shared rules here, then only the relevant stage file. Execute stages in
dependency order; tasks within a stage follow its explicit dependencies.

| Stage | Plan                                                                                  | Local status                 |
| ----- | ------------------------------------------------------------------------------------- | ---------------------------- |
| 1     | [Project foundation and runtime compatibility](stage-01-foundation.md)                | Completed locally            |
| 2     | [Database, domain model and demonstration dataset](stage-02-database.md)              | Completed locally            |
| 3     | [Authentication and protected REST API](stage-03-authentication-api.md)               | Completed locally            |
| 4     | [Application shell, SSR, localization and preferences](stage-04-application-shell.md) | Completed locally            |
| 5     | [Orders and Products](stage-05-orders-products.md)                                    | Completed locally            |
| 6     | [Authenticated active-tab counter](stage-06-active-tabs.md)                           | Completed locally            |
| 7     | [Overview, chart, map and demo reset](stage-07-overview.md)                           | Completed locally and merged |
| 8     | [Quality checks and acceptance evidence](stage-08-quality.md)                         | Completed locally and merged |
| 9     | [Free deployment and monitoring](stage-09-deployment.md)                              | Completed and merged         |
| 10    | [README, repository handoff and clean-start verification](stage-10-handoff.md)        | Completed (PR pending merge) |

Stage 6 is split into **6.1 → 6.2 → 6.3**: server counter, client integration,
then end-to-end verification and the stage gate. Each task has its own branch/PR;
start the next from updated main after the preceding task is merged. Public
hosting verification remains Stage 9.

Stage 7 follows **7.1 → 7.2 → 7.3 → 7.4**: Overview summary/lazy chart,
lazy demonstration map, confirmed shared demo reset, then integration/lazy-loading
evidence and the stage gate. Details and acceptance criteria are in
[Stage 7](stage-07-overview.md). Planning does not start implementation; each task
needs a user request and follows the branch/merge dependencies in that file.

Stage 9 follows **9.1 → 9.2 → 9.3**: deployment preparation and local
verification, publication and hosted verification, then monitoring and stage
acceptance. Each task has its own branch/PR; start the next from updated main
after the preceding task is merged. Stage 9 acceptance combines automated hosted
checks and user-reported provider observations; final evidence merge remains
separate from acceptance. See
[Stage 9](stage-09-deployment.md) for scope and acceptance criteria.

## User-requested follow-ups before Stage 10

The [eight-item follow-up plan](pre-stage-10-refinements.md) tracks presentation
changes, related-order links, the chart-transition defect, individual product
deletion, order/product creation and the new/used flag. Tasks A/B are merged;
Task D is verified and merged in PR #24 ([evidence](../acceptance.md#pre-stage-10-task-d-individual-product-deletion)).
Task E is verified and merged in PR #25 ([evidence](../acceptance.md#pre-stage-10-task-e-order-creation)).
Task F is verified and merged in PR #26 ([evidence](../acceptance.md#pre-stage-10-task-f-product-creation)).
The user subsequently requested serial identifiers as strings; that bounded
follow-up is verified and merged in PR #27 ([evidence](../acceptance.md#string-serial-identifiers-follow-up)).
Task C is canceled by explicit user decision; the current chart transition is
left unchanged, not counted as fixed. These follow-ups no longer block Stage 10.
They are explicit user additions/refinements to the previous scope, not Stage 10
implementation. Stage 10 is the next bounded task and needs a separate request.

## Requirement coverage

| Requirement                      | Implementation and proof                                   |
| -------------------------------- | ---------------------------------------------------------- |
| Vue 3, components, routing       | Stages 1, 4 and 5; routed component UI                     |
| Vuex                             | Stages 1 and 4; request isolation and hydration checks     |
| Bootstrap and CSS architecture   | Stages 1, 4 and 5; scoped responsive layouts               |
| Modern JavaScript and TypeScript | Typed client/server implementation and type checks         |
| REST                             | Stage 3; authenticated inventory endpoints                 |
| Nuxt SSR                         | Stages 1, 4 and 8; initial HTML and isolation verification |
| Animations                       | Stages 4 and 5; route/component transitions                |
| Live clock                       | Stage 4; browser-local clock without hydration mismatch    |
| Socket.io active tabs            | Stage 6; real multi-tab and cross-browser checks           |
| Orders and Products behavior     | Stages 2, 3 and 5; acceptance scenarios                    |
| i18n                             | Stage 4; RU/EN/UK UI, errors and date formats              |
| JWT                              | Stage 3; cookie, expiration and protected API              |
| Web Storage                      | Stage 4; language and filter persistence                   |
| Lazy loading                     | Stage 7; production chunk/network gate passed in 7.4       |
| Charts and Maps                  | Stage 7; inventory chart and demonstration warehouse       |
| Unit tests                       | Relevant implementation stages and Stage 8                 |
| Linters and formatters           | Stages 1 and 8; executable checks                          |
| Docker and persistent database   | Stages 1, 2, 9 and 10                                      |
| Git and readable README          | Stages 1 and 10                                            |
| Public deployment                | Stage 9; verified free-hosting URL                         |
| Clean-start self-check           | Stage 10; README-only reproduction                         |

## Technical references

- [Nuxt deployment](https://nuxt.com/docs/4.x/getting-started/deployment)
- [Vue SSR and request isolation](https://vuejs.org/guide/scaling-up/ssr.html)
- [Vuex modules](https://vuex.vuejs.org/guide/modules.html)
- [Socket.io server initialization](https://socket.io/docs/v4/server-initialization/)
- [Render Docker](https://render.com/docs/docker)
- [Render WebSockets](https://render.com/docs/websocket)
- [Render Free limitations](https://render.com/docs/free)
- [Neon plans](https://neon.com/docs/introduction/plans)
- [UptimeRobot Free](https://uptimerobot.com/free-uptime-monitoring/)
- [Leaflet](https://leafletjs.com/)
- [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/)
