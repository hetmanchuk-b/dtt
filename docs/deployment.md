# Free deployment preparation

Task 9.1 prepares deployment; it does **not** create provider resources or prove a
public deployment. Follow [Stage 9](implementation-plan/stage-09-deployment.md):
merge 9.1 first, then request 9.2 separately. Monitoring is Task 9.3.

## Prepared architecture

- One Render **Free Docker web service**, using the repository Dockerfile, serves
  Nuxt SSR, same-origin REST and Socket.io through one HTTP server/port.
- PostgreSQL lives in **Neon Free**, never in Render's ephemeral filesystem or
  a second Render database service. No persistent disk or paid jobs are required.
- Render terminates public HTTPS/WSS and forwards HTTP to `0.0.0.0:$PORT`.
  `APP_ORIGIN` remains the external HTTPS origin. Cookie security comes from that
  configured origin, not untrusted forwarded request headers. Same-origin/CSRF
  and Socket.io origin checks continue to use that exact origin.
- `/api/health` is a public, database-free process health check, not a database
  readiness probe and not an application tab. Builds do not connect to PostgreSQL.
- `render.yaml` describes the service. Auto-deploy is off to keep publication
  explicit; **creating a Blueprint still initiates its first deployment**.
  Do not import it as part of Task 9.1. No `preDeployCommand`, shell access or
  one-off job is assumed: those facilities are unavailable on Free.

## User actions for Task 9.2, not now

1. Sign in to Neon and Render; confirm email/account requirements. Authorize
   Render's GitHub integration for this repository only where possible.
2. Before creating resources, confirm **Free** plans, current quotas, and billing
   settings. Prefer no payment method; if onboarding requires a payment method,
   stop and discuss it rather than enabling it or assuming a zero bill. Do not
   upgrade a workspace, compute plan or database, or enable paid add-ons/overages.
3. Create a Neon Free project and database/role in a region close to the chosen
   Render region. Use a dedicated application database, not an existing shared
   database. Obtain its **direct** connection string and enter it only in Render's
   secret environment settings. Do not send credentials in chat/screenshots or
   commit them. Do not use `TEST_DATABASE_URL` for the public database.
4. After 9.1 is merged, create the Render service from `main` using `render.yaml`
   (or the equivalent settings below). Verify Free before approving creation.
   Do not add a Render PostgreSQL service, disk or extra background worker.
5. Set `APP_ORIGIN` to the actual assigned `https://<service>.onrender.com` origin,
   without a route, query or fragment. A custom domain is not required. If the
   final assigned hostname is known only after creation, update this setting to
   that hostname and redeploy before attempting login or accepting the deployment;
   do not assume that the requested service name guarantees the final hostname.
6. Confirm the public URL and perform the hosted acceptance checklist below with
   the assistant. Secrets stay in provider settings; screenshots must redact them.

Blueprint `sync: false` values are supplied during initial creation. Changes to
secrets on an existing service must be made in its environment settings; Blueprint
updates do not prompt for them again. Render-generated `JWT_SECRET` is server-only;
keep it stable across redeploys. Rotation invalidates existing signed sessions.

## Render settings

| Setting                | Value                                                           |
| ---------------------- | --------------------------------------------------------------- |
| Service type / runtime | Web Service / Docker                                            |
| Plan                   | Free                                                            |
| Branch                 | `main`, after Task 9.1 is merged                                |
| Dockerfile / context   | `./Dockerfile` / repository root                                |
| Build / start          | Dockerfile build and `CMD`; no native Node build/start override |
| Auto-deploy trigger    | Off; manually deploy verified changes                           |
| Health check           | `/api/health`                                                   |
| Region                 | Choose close to Neon before service creation                    |

| Environment variable        | Value / handling                                                                                           |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                  | `production`                                                                                               |
| `HOST`                      | `0.0.0.0`                                                                                                  |
| `PORT`                      | `10000`; must match the actual listener, not the public HTTPS port                                         |
| `APP_ORIGIN`                | Exact external HTTPS origin, e.g. `https://<assigned-host>.onrender.com`                                   |
| `DATABASE_URL`              | Server-only direct Neon URL with verified TLS; see below                                                   |
| `DATABASE_PREPARE_ON_START` | `true` on Render; absent/`false` retains manual local preparation                                          |
| `JWT_SECRET`                | Generated by the Blueprint, or securely generated and entered manually; at least 32 non-padding characters |

`POSTGRES_PASSWORD` is only for local Compose, not a separate Render setting.
Do not use a `NUXT_PUBLIC_` prefix for secrets or put them in Docker build arguments.
The production image contains Node and the database CLI, not pnpm/package.json;
its command remains `node runtime/server.mjs`. The Dockerfile already copies the
runtime, migrations, baseline and required production dependencies. Its `EXPOSE
3000` documents the local default; Render overrides `PORT` to 10000 at runtime.

## Neon connection and TLS

For this one-instance demo, use a **direct** Neon endpoint (hostname without
`-pooler`) for startup preparation and ordinary runtime. The existing lazy `pg`
pool allows at most five simultaneous clients per process and releases idle
connections after 30 seconds. There is no extra pooler or second connection secret.

Use the provider hostname and percent-encoded credentials with TLS identity
verification, for example this **placeholder**, never a real committed credential:

```text
postgresql://<role>:<encoded-password>@<direct-host>/<database>?sslmode=verify-full
```

Neon recommends `verify-full`; Node uses its trusted CA certificates. Do not set
`NODE_TLS_REJECT_UNAUTHORIZED=0` or `rejectUnauthorized: false`. Do not blindly
copy libpq-only parameters such as `sslrootcert=system` into the Node connection
string. Neon examples can include `channel_binding=require`; the current pool
does not explicitly enable node-postgres's `enableChannelBinding` option, so do
not claim that this URL parameter proves channel binding is enabled. This guide
uses verified TLS rather than making that claim. Actual Neon connectivity and
certificate validation remain hosted checks in 9.2.

Neon generally recommends pooled endpoints for applications and direct endpoints
for migrations. Direct is a deliberate small-service choice here, not a claim
that transaction pooling is universally incompatible with migrations. The current
runner uses one transaction and `pg_advisory_xact_lock`, **not** a session advisory
lock. If pooling becomes necessary, reassess migration SQL and run migrations
through a separate direct connection before changing this procedure; a variable
named `DIRECT_DATABASE_URL` is not currently supported. Local test harnesses use
session `search_path` isolation and must not be pointed at a production pooler.

## Startup, first initialization and redeploy

`DATABASE_PREPARE_ON_START` accepts only the exact strings `true` and `false` and
defaults to `false`. With the explicit hosting opt-in, the production runtime:

1. Validates configuration.
2. Applies pending migrations transactionally under the migration advisory lock.
   Missing/changed applied migrations and out-of-order files cause failure.
3. Runs the existing guarded initial seed. A new domain receives six orders and
   twenty products. The durable `demo_state` marker makes this a no-op thereafter,
   **including when every order has deliberately been deleted**. Nonempty unmarked
   inventory is refused, never overwritten.
4. Only after success, imports Nitro and opens the shared HTTP/Socket.io listener.
   Failure exits nonzero with a generic diagnostic, without raw driver errors or
   a misleading healthy listener. Fix the configuration/connectivity/schema issue
   and redeploy; do not delete data or bypass checks to force readiness.

The preparation phase is a database operation **once per process start**, including
cold wakes, not part of health requests. After startup, health monitoring does not
query the database. The opted-in startup requires Neon to be reachable, while the
default/manual startup and build remain database-independent.

Migration batches and seed each have their own transaction. Seed failure does not
undo an already committed migration batch; rerunning is safe once the cause is
fixed. Concurrent runners serialize migrations and initial seed. Application
instances can overlap during deploys: future migrations must remain backward
compatible with the old running version. There is no automatic database rollback
or down migration, and redeploying older code can fail the missing-migration check.

Ordinary redeploy/cold start preserves domain changes and auth session rows; it
does not invoke `resetDemo`. Existing manual commands remain available on a trusted
local environment with securely supplied `DATABASE_URL`:

```bash
pnpm db:migrate
pnpm db:seed
# CLI equivalents inside an accessible local production container:
node scripts/database.mjs migrate
node scripts/database.mjs seed
```

Do not put real URLs on command lines/in shell history, print `.env`, or rely on
exec access to Render Free. Manual preparation is optional for hosting because the
opted-in runtime performs it. Local Compose keeps its existing manual lifecycle.
The authenticated, explicitly confirmed **Restore demo data** action is the only
normal reset path and affects all users; never use it as a deployment step.

## Local verification

Run the usual frozen install and quality gates. With Docker Desktop running:

```bash
docker compose up -d db
docker compose build app
# Supply TEST_DATABASE_URL securely for a LOCAL/ISOLATED database, never Neon demo.
pnpm test:deployment
```

The new check requires an existing `pnpm build`; it creates a random schema,
forces/verifies its search path, launches production processes on random loopback
ports, and cleans up only its own processes/schema. It checks default manual mode,
concurrent fresh initialization, mutation/session/empty-inventory retention and
fail-closed migration/seed/connectivity behavior. It also checks DB-free health
with an unreachable database when preparation is disabled. Raw child diagnostics
are captured for assertions, not printed.

To exercise the **same checks against the final Docker image**, obtain the local
image ID with `docker compose images -q app`, set `TEST_DEPLOYMENT_IMAGE` to it,
and rerun `pnpm test:deployment`. The harness uses the image's default `CMD`, an
internal `PORT=10000`, isolated loopback published ports and random owned container
names. Secret values are passed via child environment, not CLI arguments. It maps
local database hosts to `host.docker.internal` (Docker Desktop; host-gateway is
added for Linux). It removes only its own containers and test schema. Do not run
this harness against the public app or public database.

Also run existing isolated `test:db`/`test:api` and local production SSR/socket/
secret checks as applicable. None of these proves hosted HTTPS, provider billing
settings or public deployment.

## Free-tier constraints and pending hosted evidence

Official documentation consulted for Task 9.1 lists Render's 750 Free instance
hours per workspace/month, 15-minute idle spin-down, approximately one-minute wake
and no persistent disk, shell or one-off jobs. The Hobby workspace documentation
lists 500 included build pipeline minutes and 5 GB outbound bandwidth/month;
workspace-wide usage is shared. Payment methods can enable supplementary billing.
Pipeline spend limits are not a proven global bandwidth spending cap. Confirm
actual workspace allowances and no-overage behavior before creating services.

The consulted Neon Free plan lists 100 CU-hours/project/month, 1 GB Postgres
storage/project (20 GB account cap), 5 GB public transfer/project/month and
mandatory scale-to-zero after five idle minutes. Recheck these values and the
account's actual settings in 9.2; quotas change. Do not add snapshots, paid backups
or other products on the assumption they are free. If a free quota is exhausted,
accept suspension or discuss options, not an automatic paid upgrade.

Task 9.2 must record actual account/region/billing settings, provider Blueprint
validation, successful Neon TLS connection/cold wake, public nested-route SSR,
Secure/HttpOnly cookies, same-origin mutations, real HTTPS WebSocket upgrade,
reconnection/count correctness and persistence after redeploy. Use isolated data
for destructive checks, never casually reset the public demo. No provider access
or hosted evidence exists from Task 9.1 alone.

Task 9.3 must configure and observe the agreed free monitoring interval separately.
Monitoring may reduce Render sleep but cannot guarantee uptime or bypass quotas;
it must not keep Neon awake via database queries or count as an active tab.

## UptimeRobot monitoring (Task 9.3)

Current outcome: the HEAD compatibility fix is merged in PR #19 (`9d7e1bf`).
Assistant checks against the public URL pass for GET/HEAD. The user confirms the
monitor is **Up**, checks every **five minutes** and has **email notifications
enabled**. This is attributed Dashboard observation, not an independent billing/
check-history audit or email-delivery test. See
[acceptance evidence](acceptance.md#task-93-monitoring-and-head-health-compatibility).
The following settings document setup/reproduction, not a request to create a
second monitor.

Create a Free HTTP(s)/Website monitor named `dzencode-tt health` for
`https://dzencode-tt.onrender.com/api/health`, every **five minutes**, with email
alerts. No authorization, cookies, custom headers or Socket.io client are needed.
The consulted official Free page lists 50 monitors and five-minute checks, with
no credit card required. Do not enable paid one-minute checks, SMS/call credits
or add-ons. An additional monitor is not needed to resolve a failed request.

UptimeRobot can send **HEAD**, not just GET. Both must return 200; GET returns
`{"status":"ok"}` and HEAD has no body. The application has explicit GET and HEAD
routes sharing the same lightweight handler. Neither queries PostgreSQL or opens
a socket. A cold opted-in process start can still perform the separate startup
preparation described above; this is not a database query on each health request.

Verify the deployed revision, not just a browser GET:

```bash
# POSIX environment assignment; set TEST_APP_ORIGIN equivalently in other shells.
TEST_APP_ORIGIN=https://dzencode-tt.onrender.com pnpm test:health
```

This read-only check uses no session and verifies GET/HEAD status, JSON media type,
GET payload, empty HEAD body and absence of session cookies. If GET is 200 but
HEAD is 404, the deployed version lacks the HEAD route: merge/deploy the fix and
recheck. Creating a second monitor does not fix the route. A local passing check
is not evidence that Render has deployed it or that UptimeRobot is Up.

After redeploy, observe successful scheduled checks in UptimeRobot at the agreed
interval and record Up/recovery and email-alert configuration as actually observed.
Do not simulate downtime by stopping the public app or promise that monitoring
prevents cold starts, maintenance or free-quota suspension. Keep Render/Neon and
UptimeRobot usage within Free allowances.

## Official references

- [Render Blueprint reference](https://render.com/docs/blueprint-spec)
- [Render Docker](https://render.com/docs/docker)
- [Render Free](https://render.com/docs/free)
- [Render ports and HTTPS](https://render.com/docs/web-services)
- [Render WebSockets](https://render.com/docs/websocket)
- [Render build pipeline](https://render.com/docs/build-pipeline)
- [Render outbound bandwidth](https://render.com/docs/outbound-bandwidth)
- [Neon Free plans](https://neon.com/docs/introduction/plans)
- [Neon secure connections](https://neon.com/docs/connect/connect-securely)
- [Neon pooling](https://neon.com/docs/connect/connection-pooling)
- [node-postgres TLS](https://node-postgres.com/features/ssl)
- [UptimeRobot Free](https://uptimerobot.com/free-uptime-monitoring/)
