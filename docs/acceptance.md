# Acceptance evidence

## Stage 10 — README, repository handoff and clean-start verification

Status: Completed on `docs/stage-10-readme-handoff`, based on `main` at `bb57792`
(PR #28). Published for review without merge.

### Implemented

- Rewrote [README.md](../README.md) as a clear, reviewer-facing overview covering
  features across `/`, `/login`, `/orders`, `/products` and `/overview`, scope
  notes and screenshot exclusions, corrected `product.order` ownership, stack,
  project layout, API overview, verification commands, deployment/monitoring notes,
  repository URL (<https://github.com/hetmanchuk-b/dtt>), demo credentials, and
  branch/commit Git workflow.
- Added Russian companion [docs/README.ru.md](README.ru.md) with matching content
  and cross-links between both READMEs.
- Clarified clean-start setup details: Docker-only vs host requirements, copy
  commands for `.env.example` → `.env` (POSIX and PowerShell), `JWT_SECRET`
  generation command, matching `POSTGRES_PASSWORD`/`DATABASE_URL` passwords,
  `http://localhost:3000/login` requirement (strict `APP_ORIGIN` and Web Locks),
  and PowerShell example for `TEST_DATABASE_URL`.
- Updated Stage 10 status in `docs/implementation-plan/stage-10-handoff.md`,
  `docs/implementation-plan/index.md` and `HANDOFF.md`.

### Checks actually run

- `pnpm exec prettier --check README.md docs/README.ru.md` — passed.
- `git diff --check` — passed.
- Clean-start verification from a fresh checkout/env/empty database following the
  README was performed and confirmed by the user.
- Documentation-only change: application build/test suites were not rerun.
- Public Render deployment verification (`https://dzencode-tt.onrender.com`) is
  intentionally left to the user and was not performed in this session.

## String serial identifiers follow-up

Status: Implemented/verified locally on `codex/string-serial-numbers`, based on clean
updated main `d938eda` (Task F and presentation, PR #26). Not published/merged or
hosted-verified. Explicit user request changes the inherited numeric serial model
only; C/Stage 10 remain separate unstarted requests.

### Implemented

- Immutable migration 005 converts existing serial integers to text via `::text`
  after dropping the numeric check. Preserve current rows/values, IDs, ownership,
  prices, demo state and sequences; no normal database reset. Baseline serials now
  have string representation with the same visible values; old migrations remain
  unchanged. Serial identifiers remain non-unique.
- API input/output, creation DTO/acknowledgement checks, detail types/parser and
  form use required strings, never Number. Trim surrounding whitespace only;
  preserve letters/case/hyphens/interior text/leading zeroes/long numeric values.
  Numeric JSON values are rejected rather than coerced. Bound text to 1–255
  UTF-16 units and reject NUL/unpaired surrogates consistently with PostgreSQL.
- Native text form removes numeric keyboard/pattern/coercion, disables identifier
  correction/capitalization, updates RU/EN/UK hints/errors and retains required/
  maxlength validation. Long serials wrap in opened-order contents on narrow
  screens. No editing workflow, dependency, auth/socket or mutation-recovery change.
- Independent review found the initial SQL length check counted Unicode code
  points instead of UTF-16 units. Fixed it to add astral-point counts; reviewer
  accepted the fix. Direct SQL regression accepts 127 emoji plus ASCII (255 units)
  and rejects 128 emoji (256 units). No remaining concrete review findings.

### Checks actually run

- Lint, format, typecheck, **571 tests / 49 files**, production build and diff gates
  passed. Existing sourcemap deprecation remains.
- Parent reran full isolated database suite after the Unicode fix: actual 004
  integer-schema upgrade preserves all rows/relations/prices/IDs/demo state/
  sequence values, concurrent/rerun migration is safe, exact DTO round trips and
  Unicode bounds hold. Seed/reset and previous create/delete/cascade/reset,
  precision/date/generated-ID regressions passed.
- Full isolated production API suite passed: strict string JSON input, numbers/
  empty/oversized/invalid Unicode rejected, case/hyphen/leading-zero/long-digit
  values preserved across product list/GET, full detail, creation, restart and
  reset. Existing auth/origin/no-store/rollback/concurrency checks passed.
- Full isolated production Chromium session suite passed, including creation of
  `000001`, trimmed `001-AB-CZ`, `90071992547409931234567890`, `0`, Cyrillic text and
  a 255-unit serial; exact API/SQL/SSR/reload/detail values retained. Text keyboard/
  pattern/maxlength semantics and invalid empty/oversized forms verified. Long
  serials fit narrow details without page overflow; inspected the temporary
  `inventory-string-serial-narrow.png` artifact. Existing F/E/deletion/reset/
  navigation/localization/focus/socket regressions passed under strict diagnostics.
- Local Docker rebuilt; migration 005 applied explicitly without reset or volume
  deletion. Fresh SSR/socket/secrets/health checks passed. No public mutations or
  hosted-deployment claim; destructive suites used random schemas on loopback-
  validated PostgreSQL with `.env` URL kept only in process memory.
- Thirteen CRLF-only checkout artifacts were verified against Prettier and normalized
  without unrelated tracked content changes. Modern Web Guidance informed text
  identifier input; no Firefox/WebKit/assistive-technology claim.

Next: user may check the local result; publication/merge needs separate
string-serial authorization. C and Stage 10 need separate bounded requests.

## Pre-Stage-10 Task F product creation

Status: Implemented/verified locally on `codex/product-creation`, based on clean
updated main `40359e9` (Task E, PR #25), then merged as `d938eda` (PR #26).
No independent hosted F verification. Checks below are historical F evidence with
its original numeric serial contract; the later user-requested string contract
and current follow-up evidence are recorded above.

### Implemented

- Add product in opened-order details opens a native RU/EN/UK form in a fixed
  parent. Required title, existing type, numeric serial, New/Used condition,
  warranty start/end and independent USD/UAH prices. New defaults to 1; type,
  serial, dates and prices start empty. Zero allowed, negatives/excess precision
  rejected. No uploads, new types, reassignment or general editing.
- Protected POST `/api/orders/:id/products` accepts only strict required fields/
  nested keys. Trimmed title 1–255 UTF-16 units, integer serial 0–2147483647,
  numeric condition 0/1, real calendar days years 0001–9999 with end >= start.
  Decimal-string prices normalize exactly to cents, bounded by PostgreSQL bigint
  minor units; USD/UAH are independent, with no Number/exchange-rate arithmetic.
  Existing session/origin/header/no-store/safe-error contracts remain unchanged.
- Migration 004 generates product IDs above existing/reserved baseline IDs 1–20.
  Reset does not rewind the sequence or change baseline data. Parent-first table/
  row locking serializes insert against child deletion, parent cascade and reset.
  One transaction returns the created product and full authoritative order snapshot
  including exact count/totals. Server owns standard placeholder/default metadata.
- Acknowledged success invalidates earlier list/detail reads and publishes summary/
  full contents immediately without changing the selected URL. Failed reads retain
  acknowledged contents with explicit GET Retry until a fresh detail succeeds.
  Missing parent is recoverable 404: remove stale selection/summary and refresh.
  Other tabs/Products/Overview use normal navigation/wake, never domain sockets.
- E's early global navigation guard now revokes both forms before session awaits;
  pending navigation blocks reopening. Query/route/session/disposal invalidation
  ignores old POST/check responses. Pending duplicate/Escape/Cancel guards, labelled
  native required controls and stable warning/status focus preserve keyboard use.
- Lost/malformed/unexpected/all 5xx outcomes remain uncertain. Checks invalidate
  pre-check reads and send GET only, cannot infer completion/identity, and never
  unlock creation. A separate close/reopen is required; no automatic POST retry.
- Low warranty years render through explicit ISO UTC rather than Date.UTC's 1900
  remapping. Fixed two observed focus defects: preserve reads removing a ready
  detail warning Retry, and missing-parent 404 removing the dialog invoker. No
  chart C investigation. Decision: [ADR 0007](adr/0007-client-mutations-and-inventory-reconciliation.md#pre-stage-10-task-f--product-creation-in-a-fixed-order).

### Checks actually run

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (**534 tests /
  49 files**), `pnpm build` and diff checks passed. Existing sourcemap deprecation
  remains.
- Parent independently reran complete isolated DB/API suites successfully: legacy
  migration, strict field/type/body/auth/origin/calendar/Unicode/price bounds,
  concurrent unique IDs, full snapshots/exact bigint prices, zero and low warranty
  years, unchanged unrelated data, monotonic IDs after reset/reconnect, rollback,
  parent-first create/delete/cascade/reset races and empty-inventory type choices.
  Existing order/deletion/session/socket/API checks also passed.
- Independent review found a P2 Retry-focus defect; fixed and covered in workspace
  unit tests, with follow-up reviewer approval. Parent reproduced a missing-parent
  focus loss locally via non-mutating mocked 404 and added repair/regression.
  Browser helper asserts keyboard focus for both cases and the full runtime gate
  passed. No remaining concrete production review findings.
- Full isolated production Chromium session suite passed, including required/
  invalid fields, New/Used/defaults/empty dates and prices, numeric serial zero,
  exact independent fractional/zero/maximum prices, low warranty years, existing
  and newly created empty parents, unchanged unrelated data, fixed URL/ownership,
  Products filter/condition and Overview counts through navigation/wake, and
  second-tab refresh. Keyboard/Cancel/RU/EN/UK/narrow sizing, duplicate/pending
  Escape, genuine stale-parent 404, success with list/detail read failures and
  GET-only Retry, uncertain 503/lost/malformed full refs, and delayed POST/check
  responses across query/navigation/session/logout were verified. Existing
  E/order/product deletion/reset/SSR/socket/preferences checks also passed under
  strict diagnostics.
- Early browser attempts needed deterministic waits for the old E dialog's close
  event to clear its form, native keyboard focus, a disabled blank select, and
  warning-free invalid-date fault injection. These were scoped harness fixes,
  not skipped scenarios; the passing full run used a frozen final host build.
- Rebuilt/recreated local Docker app and explicitly applied migration 004 without
  reset or volume deletion. Fresh local SSR/socket/secrets/health checks passed.
  Parent inspected local desktop/narrow form top/footer screenshots without
  submitting creation; safe Cancel and logout completed. Rebuilt/rechecked the
  final focus-fix Docker image, migration rerun was a no-op, and mocked-404 heading
  focus passed without inventory mutation. Also inspected isolated desktop/narrow
  UK long-field top/footer captures. Artifacts remain temporary, not committed.
- All destructive tests use random disposable schemas on hostname-validated
  loopback PostgreSQL. `.env` URL stays in process memory; no public mutations.
  Eleven CRLF-only checkout artifacts were verified against Prettier and normalized
  without unrelated tracked content changes. Modern Web Guidance informed native
  form/dialog/focus/validation/scrolling. No Firefox/WebKit/assistive-tech claim.

### Same-branch presentation follow-up

- User-authored refinements committed separately as `2ba3c15`: Orders heading gap
  reduced to 0.5rem, serial hints shortened, visible price hints removed. These
  choices are retained; removed dangling price aria-describedby references and
  tested the remaining serial hint without restoring removed copy.
- Products exposes New/Used in a dedicated semantic Condition column (RU/EN/UK),
  no longer inside the row-header/title. Kept existing domain data, filter, order
  links, seven native column headers and named keyboard-scrollable table region.
  Increased table minimum width only to accommodate the extra column; no cards/
  mobile redesign or condition editing. Modern Web Guidance informed semantics.
- Lint/format/typecheck, all 534 tests, build and diff checks passed. Extended unit/
  production browser assertions for localized column/cells, no duplicate title
  badges, removed price-hint references and the user-selected 8px Orders gap.
  Full isolated production Chromium session suite passed, including F/E and
  deletion/reset/navigation regressions. Desktop/narrow table screenshots inspected.
- Local Docker rebuilt without reset/volume deletion; health, SSR and secrets
  checks passed. No new public demo mutation/deployment or other-browser claim.

F and the presentation follow-up were published/merged with user authorization
in PR #26. The subsequently requested string-serial follow-up is recorded above;
C and Stage 10 remain separate bounded requests.

## Pre-Stage-10 Task E order creation

Status: Implemented/verified locally on `codex/order-creation`, based on clean
updated main `dbdd503` (Task D, PR #24), then merged as `40359e9` (PR #25).
No independent hosted E verification. Checks below are historical E evidence;
current Task F evidence is recorded above.

### Implemented

- Plus beside Orders opens a RU/EN/UK native modal with required title, optional
  description and a required calendar date defaulting to the browser's local day.
  Manual calendar selection maps to UTC midnight unchanged, without a time picker.
- Protected POST `/api/orders` accepts only `{ title, description?, date }`.
  Trimmed title is 1–255 UTF-16 units, description up to 2000; reject wrong types,
  NUL/unpaired surrogates, unknown body/query keys and nonexistent/out-of-range
  days. Dates support leap years and years 0001–9999. Existing cookie/session,
  origin/header, bounded JSON, no-store and safe-error contracts are preserved.
- Migration 003 supplies generated order IDs above existing/reserved baseline IDs.
  Reset does not rewind the sequence. Transactional insert/read returns 201 with
  the empty summary: zero products, exact independent zero USD/UAH totals. Existing
  table locking serializes creation against reset; baseline data is unchanged.
- Acknowledged success cancels pre-mutation reads, adds the returned summary and
  opens B's selected-order query URL, preserving unrelated query/hash. Follow-up
  read failure retains the known row and offers GET Retry. Other tabs/Overview
  refresh through navigation/wake, not domain socket broadcasts.
- Duplicate/pending dismissal guards, labelled native fields, validation feedback
  and stable focus. An early global middleware revokes form intent before named
  session middleware awaits; the plus remains disabled until matching navigation
  completion. Query/route/session/disposal changes ignore old completions.
- All lost/malformed/unexpected/5xx results stay uncertain. Checking invalidates
  older list reads and sends GET only, cannot infer the new ID from matching data
  and never unlocks Create. A separate close/reopen is required for another
  attempt; no automatic POST retry or idempotency infrastructure is introduced.
- Product creation/general editing and chart C are not part of E. Extended
  [ADR 0007](adr/0007-client-mutations-and-inventory-reconciliation.md#pre-stage-10-task-e--order-creation),
  API contract, scope, plan and README describe actual behavior only.

### Checks actually run

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (**374 tests /
  45 files**), `pnpm build` and diff checks passed. Existing sourcemap deprecation
  remains.
- Parent independently ran full isolated database/API suites successfully:
  migration upgrade from legacy IDs, concurrency/unique generated IDs, low-year/
  leap-day UTC mapping, strict body/query/Unicode/byte-limit/auth/origin rejection,
  empty exact summaries, monotonic IDs after reset/reconnect, rollback and existing
  deletion/reset/session/socket regressions. Test schemas were cleaned up.
- Full isolated production Chromium session suite passed. New E scenarios cover
  keyboard/Cancel/required validation, RU/EN/UK, west-of-UTC local defaults and
  narrow overflow, optional description, leap-day/0001/0099/9999 persistence,
  independent zero totals/unchanged unrelated data, selected URL/history/reload/
  shared-login return and other-tab wake/navigation. Pending Escape/Cancel/double
  submission stay blocked. Failed post-success GET retains the created row and
  selection, with GET-only Retry. 503/lost/malformed responses keep Create disabled
  after read-only checking. Delayed POST/check responses across route/query/logout
  and delayed session-validation navigation cannot reopen old intent.
- Independent review found no concrete production defects. Fixed its browser DTO
  assertion finding (missing existing `description`) and covered pending Escape/
  post-success read failure gaps. Follow-up review accepted the early query-intent
  guard/cleanup; parent inspected final scenarios and full-run evidence.
  Earlier suite attempts exposed the old title-margin selector (now wrapper-owned),
  assertions needing native focus/detail-recovery waits and one accidental rebuild
  during the run. Final suite used a frozen host build and passed the full strict
  browser diagnostics gate, including existing SSR/socket/reset/deletion checks.
- Local `docker compose up --build -d app` and explicit migration 003 passed,
  keeping the existing DB/container/volume and initialized data. Fresh local
  Docker `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets` and
  `pnpm test:health` passed. This is not hosted deployment or Stage 10 acceptance.
- Parent inspected desktop 1440×960 and narrow 375×812 form screenshots from the
  local production app, plus isolated-suite desktop/narrow (including long UK text)
  artifacts. The local app capture did not submit creation; Cancel returned safely and
  the temporary session logged out. Artifacts stay in the OS temp directory, not
  committed. Modern Web Guidance informed native forms/dialog/focus/validation/
  progressive scroll containment. No Firefox/WebKit/assistive-technology claim.
- Destructive checks use random schemas on hostname-validated loopback PostgreSQL,
  with `.env` URL passed only in process memory. No public demo mutations or volume
  deletion. Seventeen verified CRLF-only checkout artifacts were normalized without
  unrelated tracked content changes.

E was published/merged with user authorization in PR #25. The separately
requested F follows it; C and Stage 10 remain separate bounded requests.

## Pre-Stage-10 Task D individual product deletion

Status: Implemented/verified locally on `codex/product-deletion`, based on main
`79c33ee`, then merged as `dbdd503` (PR #24). No independent hosted D verification.
Checks below are historical Task D evidence; current E evidence is recorded above.
No chart-stutter investigation is claimed here.

### Implemented

- Trash actions in Products and opened-order product lists share a native
  translated confirmation: current product GET before enabling Delete, safe Cancel,
  pending dismissal/double-submit guards and keyboard focus recovery.
- Protected GET/DELETE `/api/products/:id` reuse existing session/origin/header,
  canonical PostgreSQL ID and no-store/safe-error rules. Missing product returns
  PRODUCT_NOT_FOUND; invalid ID returns INVALID_PRODUCT_ID. DELETE returns
  `{ deleted: true, order: <updated parent summary> }`.
- The product transaction locks the parent before its child, matching order
  cascade/shared-reset ordering, and deletes only the selected row. Parent, other
  orders/products and original demo-reset baseline remain; the last product leaves
  an empty order with zero count and independent exact zero currency totals.
- Confirmed success/absence invalidates old reads, removes the known product and
  retains the selected order/URL. Returned parent summary updates list counts/
  totals; opened details recompute from remaining decimal minor units while fresh
  list/detail data loads. Failed reconciliation retains the known removal and
  offers read-only Retry. Other tabs and Overview use existing navigation/wake
  refresh; Socket.io remains active-tab-only.
- Timeout/lost/malformed success/all 5xx outcomes stay explicitly uncertain.
  Check performs GET only; a still-present product keeps Delete disabled because
  the earlier request may still complete. A separate close/reopen is required
  for a new confirmation. Late old-context GET/DELETE responses are ignored after
  route/query/session invalidation/disposal. Abort is not presented as rollback.
- No schema/dependency changes, creation/general editing, auth redesign or public
  demo mutations. Decision: [ADR 0007](adr/0007-client-mutations-and-inventory-reconciliation.md#pre-stage-10-task-d--individual-product-deletion).

### Checks actually run

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (**298 tests /
  42 files**), `pnpm build` and diff checks passed. Existing sourcemap deprecation
  remains. Sixteen verified CRLF-only checkout artifacts were normalized without
  unrelated tracked content changes.
- Extended isolated database suite passed: migration/seed, exact independent
  totals, single/concurrent deletion, empty parent, unrelated data, rollback,
  parent-first locks and product-delete/order-cascade/reset races.
- Extended production API suite passed: authenticated reads, strict IDs/404,
  anonymous/cross-origin/header rejection, concurrent duplicate DELETE, exact
  returned parent summary and empty-parent retention, safe rollback diagnostics,
  session/logout/expiry/restart/socket baseline.
- Final full production Chromium session suite passed. New product helper covers
  safe initial focus/keyboard Cancel, RU/EN/UK/narrow modal, Products deletion,
  deleting all four opened-order products while keeping the parent/URL, exact
  totals, second-tab/Overview wake, stale GET404, uncommitted 503 and lost committed
  DELETE with GET-only checking, and delayed GET/DELETE across navigation/logout.
  Existing Orders/Products/navigation/SSR/locale/socket/reset/deletion checks pass.
- All destructive suites used random schemas on hostname-validated loopback
  PostgreSQL. Local `.env` URL stayed in process memory. Initial setup failed
  because Docker Desktop was stopped; started Desktop and the existing database
  with `docker compose up -d --wait db`, then all suites passed. No database reset
  or volume deletion. One old test selected the first dialog; two browser Retry
  selectors matched new trash buttons. Scoped them to their actual dialogs/warnings.
- Independent review reported no concrete defects; the parent independently ran
  the runtime checks. Modern Web Guidance informed native modality, pending
  cancellation fallback, focus and progressive scroll containment.
- Rebuilt/recreated only local app via `docker compose up --build -d --no-deps app`.
  `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets`, `pnpm test:health` passed
  on this fresh Docker build. Existing database container/volume preserved.
- Inspected temporary Products desktop/narrow, opened-order desktop/narrow and
  `inventory-product-confirmation-narrow.png` screenshots. No screenshot files
  committed. No Firefox/WebKit, assistive-technology or public hosted D claim.

Task D is merged; the separately authorized Task E follows it. F/C and Stage 10
remain separate requests.

## Pre-Stage-10 Task B related-order navigation

Status: Implemented/verified locally, then merged as `79c33ee` (PR #23), based
on main `c69cc95`. No independent hosted Task B verification. Checks below are
historical Task B evidence; current Task D evidence and C deferral are above.

### Implemented

- Native Products links open `/orders?order=<id>` with the corresponding details.
  User open/switch/close actions push URL history, preserving unrelated query/hash.
  Back/Forward, reload and pasted links recover the selection; authoritative
  missing/deleted selections are replaced away with the existing translated notice.
- Scalar canonical PostgreSQL integer validation rejects repeated, malformed,
  noncanonical and out-of-range IDs. No credentials or copied order data in URLs.
- Initial selected details use request-local AsyncData and the existing protected
  API/public parser. SSR includes selected products, then hydrates without another
  initial read. Captured session context, invalidation and AsyncData abort guards
  prevent stale responses (including old 401s) from affecting a newer session.
- Same-page Orders query/history navigation reuses the ready list. A shared
  predicate keeps global navigation ownership and named loading middleware in
  agreement; normal cross-page/wake/mutation refresh remains unchanged.
- Anonymous selected links carry only `/login?order=ID`; login opens that internal
  selected Orders URL. Ordinary login defaults to plain Orders, explicit UI logout
  to plain login. External redirect/returnTo query values cannot control navigation.
- No endpoint/schema/dependency changes, new mutations, general editing, auth
  redesign or domain socket broadcast. Decision: [ADR 0010](adr/0010-query-based-order-selection.md).

### Checks actually run

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (**273 tests /
  40 files**), `pnpm build` and diff checks passed. Existing sourcemap deprecation
  remains. Fourteen CRLF-only checkout artifacts were checked against Prettier and
  normalized without unrelated tracked content changes.
- Final full isolated production Chromium session harness passed. New helper
  `scripts/check-order-navigation.mjs` verifies actual native middle-click and
  keyboard links, selected SSR/reload, two concurrent independently selected SSR
  pages, SPA open/switch/close Back/Forward, preserved query/hash, malformed and
  missing IDs, and real login from clean contexts with validated/unsafe intent.
- Selection/history still works while `/api/orders` is routed to 503: zero list
  requests, all six rows retained. The existing session/inventory browser suite
  also passed: delayed details across switch/close/navigation/logout, expiry,
  SSR isolation, exact prices/dates, locales, focus/scrolling, socket lifecycle,
  mutation reconciliation and shared reset/deletion races.
- Unit regressions cover strict ID parsing, destination builders, navigation reuse,
  query/initial detail hydration, missing/late responses, and initial 200/401 after
  session A → B replacement even when transport ignores abort. Cancellation
  removes listeners and suppresses outdated authentication side effects.
- Independent review found a global navigation skip mismatch and initial-reader
  session race; both fixed and covered. Final re-review reported no blockers.
- Early browser iterations failed on preserved explicit logout behavior and helper
  assumptions. Explicit logout now retains its plain login contract; helper tests
  use Products and actual SPA history. Expected anonymous `/api/auth/session` 401
  diagnostics use the existing scenario-scoped allowance, not a broad exemption.
- Browser checks used the final build, an ephemeral production server and a random
  schema on hostname-validated loopback PostgreSQL. Local `.env` URL was passed
  only in process memory, never printed. No public data mutations/provider changes.
- Rebuilt/recreated only the local Docker app with
  `docker compose up --build -d --no-deps app`. Existing DB container/volume kept.
  `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets` and `pnpm test:health`
  passed against the fresh local production container.
- Modern Web Guidance informed native link semantics and focus recovery.

Publication and squash merge were subsequently user-authorized and completed in
PR #23. Local Docker availability is not evidence of hosted Task B acceptance.

## Pre-Stage-10 Task A presentation

Status: Implemented and verified locally, then merged as `c69cc95` (PR #22),
based on requirements PR #21. Local Docker was rebuilt after merge; public
Task A deployment was not independently verified. Checks below are historical
Task A evidence; current Task B evidence is recorded above.

### Implemented

- Removed the Products scrolling hint, its unused localized strings and the
  description reference. Kept filtered/total counts, the caption-named focusable
  scroll region, focus outline, horizontal scrolling and semantic table headers.
- Reduced both page heading bottom margins from 3rem to 1.5rem (48 → 24px).
  No heading top offset, horizontal gap or sidebar/layout redesign.
- Shared `ProductCondition.vue` shows New/Used text badges, not color-only state,
  in Products and opened-order product lists. RU: Новый / Б/У; EN: New / Used;
  UK: Новий / Вживаний. Existing domain titles remain unchanged.
- The API already returned numeric `isNew` from `products.is_new`; client parsing
  previously discarded it. Retain/validate exact 0/1 in the allowlisted product
  state and snapshots used for SSR/hydration/details. Missing, string, boolean or
  out-of-range values are rejected rather than silently labeled Used.
- No schema, API, authentication, dependencies, money/date semantics, sockets,
  mutation permissions or demo baseline changed. Existing condition editing and
  new product forms remain outside Task A.

### Checks actually run

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (**260 tests /
  38 files**), `pnpm build` and `git diff --check` passed. Build retains the
  pre-existing `css.devSourcemap` deprecation warning.
- Initial full formatting check found fifteen CRLF-only checkout artifacts.
  Confirmed each normalized file exactly matches Prettier output, then normalized
  line endings without unrelated tracked content changes.
- Extended production Chromium session harness passed against the fresh build:
  strict hydration diagnostics, concurrent authenticated/anonymous SSR isolation,
  condition labels matching API flags for every displayed product in RU/EN/UK,
  absent hint in Products SSR/DOM, and computed 24px margins at desktop/narrow
  widths. Existing keyboard focus/arrow scrolling, filtering, dates, exact prices,
  details, session/socket, navigation, reset and deletion checks also passed.
- Ran the session harness via a wrapper reading ignored local `.env`, validating
  a loopback database hostname, then setting `TEST_DATABASE_URL` only in memory.
  It used its own random PostgreSQL schema and ephemeral production server; no
  public demo mutations or provider access.
- Inspected desktop (1920×1080) and narrow (390×844) screenshots for Products and
  opened Orders. Text badges are readable; narrow content stays within the page,
  the table still scrolls, and order details remain below the list. Artifacts:
  temporary `inventory-products-{desktop,narrow}.png`,
  `inventory-orders-{open,narrow}.png` (not committed).
- Modern Web Guidance informed preservation of semantic table naming, keyboard
  access, visible textual state and scoped layout spacing.

Public deployment and standalone `test:ssr` / `test:socket` / `test:secrets` were
not rerun for Task A. The isolated session harness includes SSR/socket coverage;
this does not certify publication of these local changes.

## Task 9.3 monitoring and HEAD health compatibility

Status: Task 9.3 and Stage 9 acceptance completed using the local/hosted checks
and attributed user observations below. The HEAD fix is merged as `9d7e1bf`
([PR #19](https://github.com/hetmanchuk-b/dtt/pull/19)) and public GET/HEAD checks
pass. Final evidence branch: `codex/monitoring-acceptance`, based on that main
commit; its documentation PR merge is pending. Stage 10 has not started.

### Failure and fix

- The user created an UptimeRobot monitor and reported Down: HEAD request to
  `https://dzencode-tt.onrender.com/api/health` returned 404 from North America.
  Assistant public probes reproduced GET 200/ok and HEAD 404; browser GET success
  had not covered the monitor's actual method. No provider-region outage inferred.
- Added explicit `server/api/health.head.ts`, re-exporting the existing DB-free
  GET handler. H3 suppresses the HEAD body; GET JSON behavior remains unchanged.
  No DB/session/socket import, middleware bypass or catch-all method route added.
- Added `pnpm test:health`, a public unauthenticated GET/HEAD contract check for
  status/media type, GET payload, empty HEAD body and no Set-Cookie. The deployment
  harness now invokes it on every ready process, including manual mode with an
  unreachable DB; the API socket-count gate invokes it with three connected tabs.
- Deployment/API guides and README now document HEAD monitoring, five-minute Free
  setup, no authentication, recovery checks and limitations. A second monitor or
  paid feature is not needed to fix missing HEAD routing.

### Checks actually run

- New `pnpm test:health` first failed against the previous local production build,
  reproducing the regression before the route was added.
- Node 26.15.0 / pnpm 12.29.0: frozen install, lint, format:check, typecheck,
  **258 tests / 38 files**, production build and diff checks passed. Existing
  css.devSourcemap deprecation remains. Seven existing CRLF-only checkout artifacts
  were verified against HEAD/Prettier and normalized without tracked content
  changes. No dependency/lockfile/database changes.
- Updated isolated deployment checks passed as host production processes and
  against the final Docker image, including DB-unavailable GET/HEAD health. Updated
  isolated API checks passed, including health GET/HEAD without a tab-count change.
  Local-only DATABASE_URL was supplied as TEST_DATABASE_URL within child env,
  never printed. Only owned random schemas/containers were mutated/cleaned up.
- Compose app image rebuilt/recreated with the existing DB volume preserved.
  After health readiness, local `test:health`, `test:ssr`, `test:socket` and
  `test:secrets` passed. No public inventory mutations or provider changes.

### Hosted monitoring outcome and boundaries

- After the authorized merge and the Render redeploy instruction, the user
  reported UptimeRobot **Up**. The user separately confirmed a **five-minute**
  interval and **email notifications enabled**. This is user-observed recovery
  from the earlier HEAD 404, not assistant access to the monitor Dashboard.
- `TEST_APP_ORIGIN=https://dzencode-tt.onrender.com pnpm test:health` passed
  after the Up report and again while finalizing this evidence: public GET/HEAD
  return 200, GET JSON is correct, HEAD body is empty and neither sets cookies.
  These are live checks of deployed behavior, not inferred from local builds.
- Targeted Prettier checks for all seven changed Markdown files and
  `git diff --check` passed for the final documentation-only update; no new
  build/unit/browser/integration suite is claimed for these status edits.
- The documented Free workflow was used for setup; no UptimeRobot credentials,
  billing audit, exported check history or actual email-delivery test was obtained.
  Up/interval/email configuration are user-confirmed. No controlled public outage
  was induced, and no uninterrupted-availability or notification-delivery guarantee
  is made. Free-tier quotas/limitations remain in the deployment guide.
- Monitoring is process health, not database readiness, and does not open sockets
  or count as a tab. Opted-in cold process startup still performs its separate
  one-time database preparation. Stage 10 clean-start/final handoff is separate.

## Task 9.2 hosted deployment verification

Status: Hosted acceptance completed on `codex/hosted-deployment-verification`,
based on main `df2e55a` (Task 9.1 / PR #17 merged), then merged as `15db007`
([PR #18](https://github.com/hetmanchuk-b/dtt/pull/18)).
Acceptance combines assistant-run checks and explicitly attributed user-operated
browser/redeploy checks. Public application:
<https://dzencode-tt.onrender.com>. Monitoring is recorded separately above.

### User-operated deployment and observations

- The user created a Neon project and selected PostgreSQL **18**, rather than the
  locally tested Compose PostgreSQL 17. Direct connection and `sslmode=verify-full`
  were instructed; no secret URL, JWT signing key or provider account access was
  requested or obtained. Actual secret settings/TLS negotiation were not inspected.
- The user created a Render Docker web service through the Dashboard, following
  the documented runtime variables and Free-plan instructions. `render.yaml` was
  not imported/validated as a Blueprint. The user reported successful build and
  publication at the URL above.
- The user confirmed both providers use Free plans, both regions are Frankfurt,
  and nothing paid is enabled. This is user attestation, not Dashboard/API audit;
  exact current account quotas and payment-method details were not supplied.
- The user confirmed successful login, Orders/Products/Overview and the instructed
  baseline/two-tab checks. These are user-reported browser observations, not an
  automated hosted browser suite.
- On request, the user performed Render Manual Deploy and reported success:
  authentication remained valid and all data remained present.
- The user explicitly chose to perform the remaining manual checks on the public
  demo instead of creating an isolated Neon branch. This was a user-authorized
  exception to the repository's usual isolation rule, not a change to that rule.
  After being warned that restore resets the shared inventory for every user, the
  user followed the instructed empty-order deletion → Render Manual Deploy →
  verify deletion remains absent workflow and confirmed success. The user also
  confirmed Restore demo data works. These are user-reported hosted domain
  mutation/persistence/reset results, not assistant-executed destructive tests.
  No additional public mutations are needed or authorized by this evidence.

### Assistant checks actually run against the public service

- Read-only HTTP checks: `/api/health` returned 200 with `{"status":"ok"}`;
  `/login` returned 200 and SSR HTML containing a form. Anonymous `/orders`,
  `/products` and `/overview` returned 302 to `/login`; `/api/orders` returned 401.
  Health was checked again after the reported redeploy and returned 200/ok.
- `TEST_APP_ORIGIN=https://dzencode-tt.onrender.com pnpm test:ssr` passed:
  30 authenticated/anonymous inventory SSR requests, protected-route redirects,
  RU/EN/UK isolation, cache/privacy headers, exact inventory values and stable
  clock placeholders. `pnpm test:socket` with the same origin passed authenticated
  WSS transport/count and missing-auth rejection through the public proxy.
- An additional temporary Node check passed hosted session cookie flags
  Secure/HttpOnly/SameSite=Lax/Path=/ and host-only scope, automatic WebSocket
  reconnection with an authenticated count after closing its own engine, and
  rejection of its retired cookie on all three protected SSR routes after logout.
  It did not record raw HTTP 101 headers or prove exact global count transitions.
- After the user reported the deletion/redeploy/restore checks, both hosted
  `test:ssr` and `test:socket` were run again and passed. This independently
  rechecks current read/auth/socket behavior, not the earlier mutation sequence.
- Checks created and logged out only their own temporary auth sessions, disconnected
  their own sockets, suppressed cookies/response diagnostics, and did not change
  public orders/products. No destructive integration harness was pointed at Neon.

### Verification boundaries and follow-up

- Free plans, Frankfurt regions and no paid options are confirmed by the user.
  Exact current account quotas/payment-method details remain unrecorded; no direct
  billing-settings audit was performed. Do not infer an independent zero-charge
  guarantee from these confirmations.
- Hosted workflows, mutation persistence and reset are accepted using the combined
  automated/manual evidence above. No independent provider-settings/TLS negotiation
  audit, dedicated cold-wake test or isolated PostgreSQL 18 integration suite was
  run. Task 9.1's local integration evidence remains PostgreSQL 17; hosted PG18
  browser/deploy observations do not imply those suites were rerun on PG18.
- Free-tier quotas/limitations are documented in the deployment guide from official
  provider sources; actual account usage was not exported. Monitoring and stage
  acceptance in Task 9.3 must retain those limitations, not promise an SLA.
- No monitoring configuration/observation or full hosted browser regression suite
  was part of Task 9.2. No uninterrupted-availability claim is made; subsequent
  user-authorized monitoring work is recorded in Task 9.3 above.

## Task 9.1 deployment preparation

Status: Implemented and verified locally on `codex/deployment-preparation`, based
on main `a272de2` (Stage 9 plan / PR #16 merged), then merged as `df2e55a`
([PR #17](https://github.com/hetmanchuk-b/dtt/pull/17)). This task prepared
configuration only; no provider resources, public URL or monitoring were created
within Task 9.1. Subsequent hosted evidence is recorded separately above.

### Implementation and decisions

- `render.yaml` prepares one Free Docker web service, manual deploy triggering,
  port 10000, DB-free health and server-only runtime secrets. The existing Docker
  CMD/image layout already contains the migration/seed dependencies and remains
  unchanged. No database, credentials or JWT secret are required during its build.
- Exact `DATABASE_PREPARE_ON_START=true` opts hosted startup into the existing
  locked/checksummed transactional migration runner followed by marker-guarded
  initial seed, before importing Nitro/opening HTTP. Default/manual local startup
  remains unchanged; ambiguous flag values are refused. No reset path is added.
  Errors exit nonzero with one generic message and no healthy listener.
- Redeploy preparation does not restore deletions, even an intentionally empty
  domain, or clear sessions. Migration and seed transactions remain separate;
  overlapping old/new versions still require backward-compatible migrations.
  See [ADR 0009](adr/0009-opt-in-hosted-database-preparation.md).
- [Deployment guide](deployment.md) records exact settings/user actions, direct
  Neon connection/verified TLS rationale, free-tier/billing constraints, startup
  and optional manual procedures, local checks and deferred hosted acceptance.
  Official Render/Neon/pg sources were researched; account-specific quotas,
  Blueprint validation, TLS and public proxy behavior are not claimed verified.

### Checks actually run

- Node 26.15.0 / pnpm 12.29.0. Frozen install, lint, format:check, typecheck,
  **258 tests / 38 files**, production build and `git diff --check` passed.
  Initial lint found import ordering in the new unit test; fixed before rerunning.
  The existing `css.devSourcemap` deprecation remains. Initial format:check found
  38 existing CRLF-only checkout artifacts; each was verified against Prettier and
  normalized without tracked content changes. No dependency/lockfile changes.
- New unit tests verify the strict opt-in/default flag, migration-before-seed
  sequencing and propagation of migration/seed refusal. The new `test:deployment`
  passed both as host Node production processes and against the final locally
  built Docker image's default CMD on internal port 10000. It proves manual mode,
  concurrent fresh initialization, retained mutations/empty domain/session rows,
  failed migration/seed/connectivity with generic output and no listener, and
  DB-free health when the connection is unavailable in manual mode.
- Docker Desktop was initially stopped, then started successfully. `docker compose
up -d db`, `docker compose build app` and `docker compose up -d app` passed;
  the existing DB volume was preserved. The Docker build used no runtime secrets
  or accessible build-time database. After explicit health readiness, local
  production `test:ssr`, `test:socket` and `test:secrets` passed. Compose is left
  running on localhost:3000; no ordinary application inventory was reset.
- Existing isolated `test:db` and `test:api` passed, including migration/seed locks,
  exact totals/cascade/rollback, auth/CSRF/revocation/expiry, restart and HTTPS-origin
  cookie flags. Integration invocations supplied ignored local DATABASE_URL as
  TEST_DATABASE_URL only within child process environments, without printing it.
  All destructive checks used owned random schemas/containers and cleaned them up.
- Independent read-only review found a P2 in the new harness: the health assertion
  was inside an overly broad catch. Fixed by catching only fetch failures; host
  and Docker startup suites passed again. Follow-up review found no remaining
  concrete issues; reviewer did not run suites. No provider/auth failures occurred.

### Remaining boundaries

- No account access, provider provisioning, public deployment or monitoring was
  attempted. The Blueprint was checked against official field documentation and
  formatted locally, not validated/applied through Render's API or Dashboard.
- Neon TLS/cold wake, actual free/account settings, public HTTPS/SSR/cookies,
  WebSocket upgrades/reconnection and persistence across a hosted redeploy remain
  Task 9.2. Monitoring setup/observation remains Task 9.3.
- Browser session/realtime suites were not rerun for this server-startup-only
  change; focused startup, existing DB/API and local SSR/socket/secret coverage
  are the evidence for Task 9.1, not a new full browser or public quality gate.

## Smooth inventory refresh follow-up

Status: Implemented and verified locally on `codex/smooth-inventory-refresh`, based
on updated `main` `e253cb1` (Stage 8 / PR #14 merged). This is the user's requested
post-stage UX fix, not Stage 9 or a public deployment. Publication/squash merge is
user-authorized; [PR #15](https://github.com/hetmanchuk-b/dtt/pull/15) is the
merge-status source. PostgreSQL/API/dependencies/lockfile remain unchanged.

### Behavior and safeguards

- Ordinary same-resource wake reads keep ready rows, product filter, chart instance,
  focus and horizontal table scroll. Public `activity` metadata tracks pending/error
  separately from the last displayed ready resource. A quiet translated status
  appears only after 200ms of continuous waiting, without replacing the list or
  restarting its entry transition; fast reads do not flash a loader. Metadata
  updates during one operation do not restart that delay. Failure retains the
  snapshot with an explicit RU/EN/UK may-be-outdated warning and GET Retry, not a
  false empty list or a silent failure. Retry repairs only its own disappearing
  focus target. Initial/no-snapshot and reset/auth clearing remain blocking.
- Client navigation prepares one bounded response while the old page remains
  displayed. Nuxt global middleware establishes exact destination identity before
  named auth/inventory awaits, including unknown-session recovery; recording intent
  does not fetch or publish protected data. Matching successful afterEach commits
  the stage. Cancelled/older route identities and stale revisions cannot overwrite
  newer work; invalidated prepared results require a fresh read. An interrupted
  background read resumes after cancellation rather than keeping a pending flag.
- Outgoing workspace presentations survive Nuxt's out-in leave interval without a
  persistent per-page cache. Orders selection/detail/delete intent is suspended and
  old controls, including close/Escape, are blocked until departure resolves. The
  old Orders page-level clear guard was replaced so selected details no longer
  vanish while waiting. Session invalidation/changed expiry drops outgoing data;
  reset clear still forgets lastReady/staging. Successful detail revalidation keeps
  its ready content; missing/failed/auth-invalid detail states remain explicit.
- Reads still occur on route/wake, with existing overlap coalescing and fresh
  hidden→visible generations. No TTL, KeepAlive, data storage, polling or domain
  socket events. Saved-type repair waits for a successful full response, not
  activity metadata/frozen outgoing data; a restored absent preference retains an
  explicit option during pending/error. Exact prices/dates and initial SSR/hydration
  remain unchanged. Decision details: ADR 0007's smooth-refresh section.

### Tests and review

- Unit/component additions cover retained slot DOM/value/focus, fast/slow indicator,
  continuous pending status, translated failure/Retry, supplied outgoing views,
  timer/disposal/SSR behavior, temporary view identity/cancellation/session cleanup,
  staged routing, late middleware, invalidation, unknown→authenticated intent,
  rejected auth commit, resuming a cancelled read, retained selected details,
  departure controls and successful-only filter repair.
- New `scripts/check-inventory-refresh.mjs` extends the existing isolated production
  harness: held Orders → Products GET keeps outgoing rows/details, disables old
  controls and records no blocking loader insertion; live same-table focus/scroll
  survives held wake/503/translated warning/GET Retry. It also checks cancelled and
  newer same-resource destinations, an unknown-session history/programmatic
  transition with a real valid cookie, and logout during a held pre-logout GET.
  No normal/public inventory mutation. Existing reset/deletion, stale-response,
  preferences, lazy chunk/widget lifecycle and session regressions remain active.
- Existing browser expectations deliberately changed only for ordinary retained
  refresh: chart identity now survives wake; stale read warnings retain the table/
  summary; component-entry motion is tested after explicit initial/reset-style
  invalidation, not an ordinary wake. Reset/read-failure and 401/logout still assert
  old protected data is absent. A map late-import login fixture now explicitly
  waits for hydration before filling the form; its first no-wait run failed before
  reaching Orders. The new unknown-state test uses router/history navigation since
  that layout deliberately hides navigation links until authentication resolves.
- Initial read-only design advice identified the need for staging and outgoing
  view scoping. Independent code review found an unknown-session navigation intent
  gap (P1) and unguarded outgoing detail close/Escape (P2); both were fixed with
  dedicated unit/browser regressions. Focused read-only follow-up found no remaining
  defects; reviewers did not execute suites. A delegated UI worker hit a Codex
  usage limit; its retained patch was inspected, integrated and completed directly,
  without switching providers or relying on unrun worker checks.

### Checks actually run

- Node **26.15.0**, pnpm **12.29.0**. Frozen install, lint, format:check, typecheck,
  **247 tests / 37 files**, production build and diff checks passed. Existing Nuxt
  css.devSourcemap build deprecation remains. Seventeen checkout files initially
  failed formatting solely due to local core.autocrlf=true; verified that
  normalization changed no tracked content. No line-ending policy or dependencies
  were changed to hide a failure.
- Extended `pnpm test:session` passed against the final build, with strict browser
  console/runtime/hydration diagnostics and all existing SSR/ownership/exact-money/
  locale/keyboard/motion/mutation/widget/session cases. New held-GET cases above
  passed, including unknown-session recovery and blocked detail Escape.
- `pnpm test:db`, `pnpm test:api`, full `pnpm test:realtime` passed against owned
  random schemas/ephemeral production processes. Normal/public inventory and the
  existing PostgreSQL volume were preserved. Test URLs were supplied through child
  environment from ignored local configuration, never printed.
- `docker compose up --build -d` rebuilt local production. An immediate SSR probe
  failed before readiness had been checked; after explicitly verifying health,
  `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets` passed. No check was
  disabled or automatically retried in application code. Compose is left running
  at localhost:3000 for user inspection; reload the browser to load the new bundle.
- Inspected fresh OS-temp `inventory-refresh-navigation.png` and
  `inventory-refresh-stale-narrow.png`: outgoing list/details stay visible, the
  delayed status is quiet, and a readable warning/Retry precedes the retained table.
  All map tiles were mocked. Production lazy assertions passed: Chart.js
  `/_nuxt/CT26ORVa.js`, Leaflet `/_nuxt/CvoVkcqw.js`, map CSS
  `/_nuxt/warehouse-map.B6brusav.css` remain absent on unrelated idle routes.

Coverage remains agreed Chromium desktop/390px with existing keyboard/focus and
reduced-motion checks; no Firefox/WebKit, screen reader, added zoom matrix or
public HTTPS/proxy/free-hosting/monitoring/README-only clean start claim. Stage 8's
historical evidence below remains separate from this application UX change.

## Stage 8 — Quality gate

Status: **Completed locally**, based on `main` `4cfd549`, on
`codex/stage-08-coverage-audit`; subsequently merged as `e253cb1` through
[PR #14](https://github.com/hetmanchuk-b/dtt/pull/14).
Audit and criteria were agreed before implementation (recorded below). The fresh gate covers the implemented mandatory
and Junior+ scope through Stage 7, not public deployment or README-only clean
startup. Stages 9–10 remain pending. No production application code, dependency,
lockfile, baseline, SQL aggregation or Vuex architecture changes were needed.

### Coverage gaps closed

- `tests/product-type-chart-mapping.test.ts` executes the actual chart adapter with
  an observed Chart.js constructor seam: exact initial/updated labels and counts,
  dataset label, RU/EN/UK locale changes, reduced/full motion options/update mode,
  empty updates, reuse of one instance and destroy. The existing real Chart.js
  failed-context/registry cleanup test is retained; real browser rendering remains
  part of the session gate, not replaced by this seam.
- `tests/login-form.test.ts` now asserts literal RU/EN/UK text for all supported
  session error codes and unknown/prototype-key fallback, retranslating the same
  mounted form. `tests/session-notice.test.ts` mounts the real Login page with
  LanguageSelect and verifies SESSION_EXPIRED/SIGNED_OUT as separate status
  notices, reactive language selection and notice clearing, not form errors.
- `scripts/check-preferences.mjs` keeps route transition evidence and independently
  observes positive `.inventory-results` entry transitions on a held pending →
  ready Products read under normal motion. The same flow verifies zero duration
  and no entry transition under reduced motion; no extra browser/viewport added.
- `checkSignedOutSsr` in `scripts/check-ssr.mjs`, called by isolated `test:api`,
  sends raw saved revoked/expired cookies to Orders, Products and Overview with
  redirects disabled. It asserts login redirects, no-store/Vary, no protected
  rows/summary or token in HTML, including revoked-cookie rejection after restart.
  Browser cookie expiry/client redirects cannot satisfy this server-side proof.
- Existing deterministic exact SQL currency aggregation/empty-order tests and
  observable Vuex mutation/controller/component tests remain the architecture-
  appropriate proof. No duplicate JavaScript aggregator or artificial actions.

### Strict console gate and safe fault expectations

- New `scripts/browser-diagnostics.mjs` is installed on every browser context/page
  in the existing session/realtime harnesses, including early fixture execution and
  contexts previously missing listeners. Unexpected `console.warn`/`console.error`,
  page errors and hydration diagnostics fail the gate. There is no disable flag,
  broad console-text exemption or replacement of existing browser assertions.
- Explicit test route fulfill/abort injections register only the exact failed
  resource URL/type/status or network code on that page, once, bound to the
  originating scenario even if the handler finishes later. Failed fulfillment
  revokes its allowance. Route/unroute handler identity is preserved. Hydration
  and page errors cannot be permitted by console expectations.
- Anonymous/login/logout/expiry scenarios explicitly opt into the known
  `/api/auth/session` 401 resource diagnostic for their operation only. The server
  restart test additionally expects only that endpoint's connection-refused
  resource diagnostic while deliberately stopping its production process. These
  scopes do not permit other statuses/resources, warnings or application errors.
- Deliberately denied canvas rendering has an exact, single-use Chart.js error
  expectation around each failed render/Retry. Other canvas failures or unexpected
  diagnostics still fail. Raw console arguments/text and URL queries are not
  printed; reports keep scenario, category and source path. Ten focused tests in
  `tests/browser-diagnostics.test.ts` exercise failure detection, early pages,
  one-use/page/source/type/status/scenario boundaries, delayed callbacks, cleanup,
  handler removal, normal anonymous protocol and deliberate server-offline scopes.
- The first strict runs exposed **test-fixture** noise previously missed by late
  listeners: storage initialization on opaque about:blank and repeated native
  canvas readback hints. Fixtures now initialize storage only on a real origin;
  pixel probes copy into a dedicated willReadFrequently canvas. No application
  exceptions were suppressed. A separate run failed on unexpected
  `ERR_NETWORK_CHANGED` during logout/import; its cause was not established and
  it received no exemption or automated retry. Subsequent full runs passed cleanly.
- Visual review also found captures of transient chart resize/deletion revalidation.
  Reset's narrow snapshot now polls for settled page width (persistent overflow
  fails), and desktop deletion waits for enabled confirmation/exact count before
  capturing. Full session checks were rerun after these snapshot improvements.

### Fresh commands and observable evidence

- Node **26.15.0**, pnpm **12.29.0**. `pnpm install --frozen-lockfile`, `pnpm lint`,
  `pnpm format:check`, `pnpm typecheck`, `pnpm test` (**212 tests / 35 files**),
  `pnpm build` and diff checks passed. Nuxt's existing css.devSourcemap build
  deprecation is documented, not disabled. Initial format check flagged five
  CRLF checkout artifacts; verified differences were line endings only and
  normalized working copies to LF without tracked content changes. No repository
  line-ending policy or dependency upgrade was introduced.
- Extended `pnpm test:session` passed repeatedly with the strict collector,
  including the final production-build run after snapshot changes. It exercises
  direct inventory SSR/hydration/isolation, the existing 24 mixed-locale/session
  requests, Orders/Products/detail/filter/preferences, real delete/reset/exact
  baseline and uncertain outcomes, clocks, keyboard/focus, desktop/390px,
  reduced/full motion, tab/session lifecycle and current widget failure/Retry/
  teardown. No unexpected console, runtime or hydration diagnostics remained.
- Production network/build assertions again prove no chart/map JS/CSS/assets/tiles
  on unrelated idle routes including link prefetch, with activation on Overview.
  Current artifacts: Chart.js `/_nuxt/CT26ORVa.js`, Leaflet `/_nuxt/CNgo7ny5.js`,
  styles `/_nuxt/warehouse-map.B6brusav.css`. These are discovered from the fresh
  build; prior-stage chunk hashes are historical, not acceptance constants.
- `pnpm test:db`, `pnpm test:api` and `pnpm test:realtime` passed against disposable
  random schemas and owned ephemeral production processes. Existing constraints,
  cascade, rollback, seed/reset concurrency, safe errors, CSRF, cookie flags,
  auth/revocation/expiry/restart and actual HTTP 101/heartbeat/reconnect/cross-browser
  sessions remain covered. New raw invalid-session SSR assertions passed.
  Wrappers supply ignored local DATABASE_URL as TEST_DATABASE_URL only in child
  environment; no credentials printed and no normal/public inventory reset.
- `docker compose up --build -d` rebuilt/recreated local production while preserving
  the existing database volume. Against localhost:3000, `pnpm test:ssr`,
  `pnpm test:socket`, `pnpm test:secrets` passed. Compose remains running.
- Reviewed source screenshots `testtask-data/design/1.png`–`4.png` and fresh OS-temp
  Orders open, Products desktop/narrow, deletion desktop/narrow, Overview/map/reset
  narrow PNGs. Structural layouts, long-title wrapping, exact empty-order totals,
  local table scrolling, visible focus, bounded confirmations and map attribution
  are retained. This is structural review with README's explicit exclusions, not
  pixel-perfect screenshot equivalence or a new mobile design. Map pixels are
  mocked tiles, not evidence of a live provider basemap.
- Independent focused review found no concrete defects in the new tests,
  diagnostics, SSR and motion proof. The reviewer read code but did not run suites.

### Coverage matrix and remaining boundaries

The audit matrix below identifies existing requirement-level assertions; the
five proof gaps are closed by the additions and actual results above. Tooling,
Nuxt SSR/Vuex isolation, Bootstrap/scoped structure, inventory behavior, money/date
semantics, RU/EN/UK/preferences, authentication and active tabs, lazy chart/map and
shared reset all have concrete local evidence. Previously passing checks alone
were not used to close this stage.

User-approved browser coverage stays headless Chromium desktop/390px with existing
keyboard/focus/reduced-motion tests. No Firefox/WebKit, screen-reader, extra
narrow/zoom or full WCAG audit was added. All OSM tiles in these runs were mocked;
no provider traffic or load tests. Prior bounded real-provider evidence remains
Task 7.2/ADR 0008. No public HTTPS/proxy/free-tier/monitoring or clean README-only
startup verification: these remain Stages 9–10. No paid service, broad testing
framework, mandatory CI or coverage percentage added. Publication/squash merge is
user-authorized through PR #14; do not start later stages automatically.

## Stage 8 — Coverage audit and agreed criteria

Historical pre-implementation audit; its proof gaps are closed by the later
[Stage 8 gate](#stage-8-quality-gate) above.

Audit baseline: `main` **`4cfd549`** (Task 7.4 merged via PR #13). Read-only
inspection of requirements, implementation, assertions and past evidence; **no
application suites were rerun and Stage 8 is not complete**. Two focused reviewers
inspected backend and frontend coverage independently; the parent checked their
findings against the repository. No application defect was established. Audit
notes do not turn historical passing checks into a current gate result.

### Existing coverage verified by inspection

| Area                              | Concrete assertions                                                                                                                                                                                                                                                                                            |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Money, ownership, empty orders    | `tests/inventory.test.ts` checks baseline fields and exact money formatting beyond Number safety; `scripts/check-database.mjs:75–108` checks per-order independent sums, empty totals and a literal sum beyond bigint column range.                                                                            |
| Dates, locales, local clock       | `tests/i18n-dates.test.ts`, `tests/local-clock.test.ts`; browser timezone/ticking and translated inventory/form states in `scripts/check-preferences.mjs`; warranty rendering in `scripts/check-products.mjs`.                                                                                                 |
| Vuex and preferences              | `tests/store.test.ts`, `tests/vuex-hydration.test.ts`, controller/component tests cover request isolation, explicit hydration, stale responses, errors, 401 cleanup and preference restoration; browser cookie/storage/blocked-storage cases are in `scripts/check-preferences.mjs`.                           |
| API/authentication/integrity      | `tests/auth.test.ts`, `scripts/check-api.mjs`, `scripts/check-database.mjs` cover eight-hour JWT/expiry, revocation, cookie flags, origin protections, filters, cascade, reset rollback, stale IDs and reset/delete concurrency.                                                                               |
| SSR isolation and real HTML       | `scripts/check-ssr.mjs` checks real inventory, anonymous protection and token omission on all protected routes; `scripts/check-preferences.mjs:77–113` concurrently mixes RU/EN/UK/invalid locales and authenticated/anonymous requests.                                                                       |
| UI behavior and failure recovery  | `scripts/check-orders.mjs`, `scripts/check-products.mjs`, `scripts/check-deletion.mjs`, `scripts/check-demo-reset.mjs` plus component/controller unit tests cover details, filter, cancel/confirm, deadlines, uncertainty, refresh races and the complete delete → Overview → reset → Products/Orders flow.    |
| Lazy widgets and layouts          | `scripts/check-overview.mjs`, `scripts/check-warehouse-map.mjs` assert production deferred chunks, real widgets, local failures/Retry, late imports, native teardown, attribution, narrow/reduced-motion behavior. Focus, scrolling and route transitions are also covered by `scripts/check-preferences.mjs`. |
| Active tabs and session lifecycle | `scripts/check-realtime.mjs` covers HTTP 101, independent browsers, heartbeat loss/reconnect, restarts, cross-tab logout and server expiry despite a delayed client clock; related unit tests cover controllers and admission races.                                                                           |

### Concrete evidence gaps to resolve before the Stage 8 gate

These are gaps in regression proof, **not confirmed product defects**. Coverage
additions have not been implemented. The criteria below are now user-approved;
this documentation update does not start implementation or a fresh gate.

1. **Chart adapter values.** `tests/overview.test.ts` verifies groups passed to a
   mock renderer, while the real adapter test in `tests/product-type-chart.test.ts`
   covers failed-context cleanup only. Browser canvas pixels/hash prove rendering
   and change, not exact labels/counts. Add a focused test of the actual
   `app/inventory/product-type-chart.ts` adapter's initial/update dataset mapping,
   translated label/locale, motion options and disposal.
2. **Component-entry motion.** `scripts/check-preferences.mjs:421–429` asserts
   reduced-motion zero duration for inventory content, but its positive
   `transitionrun` probe at `:437–453` observes route roots only. A controlled
   pending → ready transition should positively establish the component effect
   under normal motion and preserve the no-motion check under reduce.
3. **Invalid-session SSR.** API/socket expiry and revocation are covered, but direct
   protected SSR requests with the saved expired/revoked cookie are not. Add raw
   requests for Orders/Products/Overview with redirects disabled, checking the
   login redirect and absence of protected inventory/token in HTML; do not let
   browser cookie expiry erase the credential before this server assertion.
4. **Known localized auth messages.** Existing message tests check nonempty key
   parity and unknown-code fallback; browser tests check invalid credentials in
   every language and conflict mainly in Russian. A compact parameterized
   component test should exercise actual known error/notice presentation in
   RU/EN/UK and reactive language changes. This does not require a new full
   browser suite for every code, nor a claim that current translations are wrong.
5. **Console diagnostics.** `scripts/check-session.mjs:50–52` and the widget helpers
   collect page errors and hydration text; other console warnings/errors are not
   comprehensively collected. Stage 8 explicitly calls for inspecting console
   warnings. The user approved failing the gate on unexpected warnings/errors,
   with narrowly scoped expected diagnostics for individual intentional
   fault-injection scenarios; the harness has not yet been changed.

A reviewer initially flagged missing concurrent locale isolation in the standalone
SSR helper. This was **not retained as a project gap**: the existing 24-request
mixed-locale/session check in `scripts/check-preferences.mjs:77–113` already
provides that evidence through the full session harness.

### User-approved criteria

- **Architecture-aligned wording:** test Vuex mutations/controllers/components
  observably, unit-test exact money representation, and verify actual exact
  aggregation/empty totals in isolated PostgreSQL. `app/store/index.ts` has no
  actions; asynchronous work lives in controllers and aggregation in the
  `order_totals` SQL view. The user approved updating the plan, **not introducing
  redundant actions or JavaScript aggregation**. No production architecture change.
- **Browser baseline unchanged:** retain headless Chromium desktop/390px and the
  existing keyboard/focus/reduced-motion checks. Do not add Firefox/WebKit,
  screen-reader, extra narrow or zoom passes in Stage 8. Their absence remains a
  documented coverage limit, not a full browser/WCAG guarantee.
- **Strict console gate:** unexpected `console.warn`/`console.error` must fail the
  gate. Existing page-error/hydration checks remain. Expected diagnostics may be
  allowed only for the specifically identified message within its individual
  fault-injection scenario; no global warning/error suppression. This criterion
  is agreed but not implemented or verified yet.
- Missing CI and a numeric coverage threshold are not automatically defects:
  neither is required by scope. No new framework/pipeline/service is mandatory.

### Gate and stage boundaries

After the agreed coverage work is implemented, run the required lint/format/typecheck/unit/
production build plus focused isolated session/database/API/realtime checks and
local production SSR/socket/secret checks. Record actual outcomes and remaining
limits; do not reuse the Task 7.4 run as a fresh Stage 8 result. Local CRLF checkout
behavior previously caused format failures despite unchanged content; any durable
line-ending policy change must be explicit rather than hidden by disabling checks.

Public HTTPS/proxy/free-hosting/monitoring remain Stage 9; clean README-only startup
and submission handoff remain Stage 10. No public/shared inventory was mutated by
this audit. Audit documentation receives formatting/diff checks only.

## Task 7.4 — Integration, lazy-loading evidence and stage gate

Status: Completed locally (2026-12-19) on `codex/overview-stage-gate`, based on
updated main `b35dd98` (Task 7.3 squash merge, PR #12). **Stage 7 passed its local
completion gate.** Task 7.4 publication/squash merge is user-authorized;
[PR #13](https://github.com/hetmanchuk-b/dtt/pull/13) is the merge-status source.
Stages 8–10 and public deployment have not started.

### Integration and failure evidence

- Extended the existing production Chromium `test:session` helpers; no new test
  framework, application feature, dependency or baseline copy. One authenticated
  SPA now deletes order 1 through its real confirmation UI (four products), shows
  five remaining orders, navigates to Overview with 16 products and a ready real
  chart, confirms the exact single reset POST, then shows 20 products with grouped
  counts **Keyboards 6 / Laptops 7 / Monitors 7**, a ready chart and exactly one map
  marker. Products/Orders navigation shows 20/6 rows. The same scenario verifies
  every public product field/ownership/date/independent exact price and all order
  counts/totals against the versioned baseline, including the empty order.
- Added RU/EN/UK browser checks for held inventory reads (loading, not zero), 503
  failure (no stale summary/chart), successful empty responses (zero with translated
  empty text, no canvas), and surviving independent map/reset controls. Chart
  grouping/readiness/unit tests, real deletion/wake pixel changes and existing
  failed import/render Retry/late import/disposal checks remain passing.
- Tile denial now checks translated local failure in all three languages, visible
  location, usable reset and unaffected real chart. Keyboard Enter retries the map
  with deterministic local tiles; exactly one marker returns. Existing map keyboard,
  attribution, route return, delayed import/logout and listener cleanup checks pass.
- Reset's successful-read-but-still-unknown warning is checked in RU/EN/UK without
  dismissing the native modal (via the existing preferences controller). No automatic
  POST retry or certainty inferred from a matching baseline. Existing timeout with
  actual later POST execution, failed reads, pre-reset GET invalidation, multi-tab
  detail/filter/selection repair, reset/delete overlap and session guards pass.
- The first extended session run failed because the new locale loop left Ukrainian
  selected for a later Russian assertion. Restored Russian at scenario end; the full
  suite then passed. This was test isolation, not an application change. Focused
  independent read-only review of the three changed helpers reported no defects;
  the reviewer did not execute tests.

### Production lazy-loading artifacts

- Build inspection identified Chart.js **`/_nuxt/CT26ORVa.js`**, Leaflet
  **`/_nuxt/DSmGzEcL.js`** and Leaflet styles
  **`/_nuxt/warehouse-map.B6brusav.css`**. Runtime diagnostic signatures and the
  production client manifest locate the actual minified dependencies rather than
  assuming filenames; a new assertion rejects co-bundled chart/map libraries.
- Cold contexts for Login, Orders and Products record requests through hydration,
  network idle and a further two-second opportunity for automatic link prefetch:
  **no chart/map library, map styles, marker assets or tiles requested**. Overview
  activation fetches the discovered libraries/styles and renders the real widgets.
  Repeated SPA visits, held imports after leave/logout, import/render/tile failure,
  explicit Retry and native observer/listener teardown pass without duplicate
  canvases/markers. SSR remains enabled for the page/text summary/location.
- Chart.js 4.6.3 / Leaflet 1.9.4 remain pinned. Free best-effort OSM provider,
  fictional Trafalgar Square point (51.508, -0.128), visible attribution/privacy and
  request policy remain as recorded in ADR 0008; no provider/configuration changes.
  This run mocked **all tiles** and did not contact OSM. Task 7.2's bounded real
  four-tile viewport is prior provider evidence, not a repeated or deployment test.

### Commands and environment actually verified

- Node **26.15.0**, pnpm **12.29.0**; clean initial tree, `git fetch origin` confirmed
  current main before branch creation. Frozen install passed.
- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`
  (**186 tests / 32 files**), `pnpm build`, and `git diff --check` passed.
  Existing Nuxt css.devSourcemap deprecation remains; no build failure. Initial
  format check flagged 11 freshly checked-out Task 7.3 files: local
  `core.autocrlf=true` had converted LF to CRLF. Verified all differences were
  line endings only, normalized those working copies to LF (no tracked content
  change), then the full formatting check passed.
- Extended `pnpm test:session` passed against the fresh production build, including
  direct protected SSR, 30 concurrent authenticated/anonymous locale-isolation
  requests, hydration, exact money/calendar dates, preferences, keyboard/scrolling,
  narrow viewport/reduced motion, session/logout/expiry and active tabs. No browser
  runtime/hydration errors. Inspected OS-temp `inventory-overview-narrow.png`,
  `inventory-warehouse-narrow.png` and `inventory-demo-reset-narrow.png`: readable
  content, bounded dialog and attribution; mocked tiles are not a real basemap.
- `pnpm test:db` and `pnpm test:api` passed (migration/seed/exact totals, FK/cascade,
  rollback and reset/delete concurrency, CSRF/auth/safe errors, expiry and restart).
  `pnpm test:realtime` passed the full regression: same-browser/independent-browser
  sockets, actual HTTP 101, no monitoring count, tab close/replacement, unmodified
  heartbeat loss/reconnect, two production restarts, cross-tab logout and server
  JWT expiry despite a delayed client clock. No runtime/hydration errors.
- Database commands received ignored `.env`'s DATABASE_URL as TEST_DATABASE_URL in
  child environment only, without printing configuration. Each harness created
  and cleaned its own random test schema; normal local/public inventory was not
  reset. Existing PostgreSQL volume preserved.
- `docker compose up --build -d` rebuilt/recreated local production. Against
  localhost:3000, `pnpm test:ssr`, `pnpm test:socket` and `pnpm test:secrets` passed.
  Compose is left running. This is local production, not public deployment.

### Limits and next boundary

Coverage is headless Chromium on Windows, not Firefox/WebKit or an assistive-
technology audit. No public HTTPS, hosting/proxy/cold-start/free-tier/monitoring
checks were performed. Those remain Stage 9; Stage 8 consolidates project-wide
quality evidence. Task 7.4 publication/squash merge is authorized through PR #13;
do not start a later stage automatically.

## Task 7.3 — Confirmed shared demo reset and reconciliation

Status: Completed locally (2026-12-19) on `codex/overview-demo-reset`, based on
updated main `50d4a7d` (Tasks 7.1–7.2 merged via PRs #10–11). Subsequently merged
as `b35dd98` via [PR #12](https://github.com/hetmanchuk-b/dtt/pull/12).
Task 7.4's later stage-gate evidence is above; public deployment is not started.

### Implemented and verified

- Overview now has an inventory-independent Restore demo data action and labelled
  native confirmation dialog. RU/EN/UK warning explicitly names **every tab and
  user**, loss of shared inventory changes and preservation of sessions/preferences.
  Safe Cancel gets initial focus; native modality/Tab/Escape, viewport-bounded
  layout and progressive overscroll containment follow Modern Web Guidance and
  the existing deletion pattern. No custom focus trap, body scroll locking or
  inert screenshot controls. Pending submission disables dismissal/double submit;
  stable status content receives focus, with read-Retry focus repair.
- A framework-independent local reset controller uses the existing exact
  `{ confirm: true }` POST, same-origin cookie/custom-header/JSON contract,
  eight-second deadline, no automatic retry and local session epoch. Navigation,
  logout, changed expiry and disposal clear protected confirmation state, abort
  transport and ignore late callbacks; abort is never presented as rollback.
- Confirmed `{ restored: true }` clears both in-flight inventory reads and
  lastReady before a new full products GET. No preserved pre-reset fallback,
  synthetic baseline, second cache or permanent deletion tombstone. A failed read
  keeps the known reset-success notice distinct and offers GET Retry without
  showing the old summary/chart as current. Map failure remains local/unrelated.
- Ordinary validation/origin/rate rejections preserve reads and require a new
  confirmation. 401 invalidates the session. Timeouts, lost/malformed responses,
  unexpected statuses and **all 5xx including 503** are explicitly uncertain: a
  server error can hide a lost COMMIT acknowledgement. Unknown outcomes retain a
  may-be-outdated warning until explicit current-data reading, which also clears
  old requests/snapshots. Even successful baseline-matching GETs never establish
  what happened to the earlier POST or whether it can still finish later. A new
  mutation requires a successful read plus a separate new confirmation; the
  unknown-outcome warning remains visible. No operation-tracking service added.
- Route departure revokes intent **before** destination middleware's GET wait, not
  just at unmount. Open/submit/read stay disabled/guarded throughout that interval.
  Only failure of the matching latest destination unlocks the action and restores
  Overview's products read resource; older cancelled navigation cannot unlock a
  newer pending departure. The router completion hook is removed on disposal.
- Existing navigation/wake refresh revalidates surviving detail/confirmation in
  other tabs; valid saved filters survive reset, missing types repair only after
  successful full reads. A selection already cleared as absent stays closed when
  reset restores its numeric ID. Sessions/socket count are not reset; no live
  inventory push, polling or domain Socket.io events. Server/API/database/baseline
  implementation and dependencies/lockfile/workspace/Vuex patch are unchanged.
- Independent reviews found and resolved route-leave timing, new-reset-during-leave,
  503 uncertainty and reopened unknown-warning issues. Follow-up found no remaining
  concrete defects; reviewers checked code/scenarios but did not run tests.
  Decisions are recorded in ADR 0007's shared-reset section.

### Checks actually run

- `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm format:check`,
  `pnpm typecheck`, `pnpm test` (**186 tests / 32 files**) and `pnpm build` passed.
  Node 26.15.0 / pnpm 12.29.0. Existing css.devSourcemap deprecation remains.
- New controller/component coverage: cancel/no POST, exact transport, duplicate
  submission/pending focus, rejection/401/service errors, deadline/malformed/5xx
  uncertainty, fresh-read requirement/separate confirmation, success vs failed
  read Retry, invalidated GET/lastReady, late POST/read after session/disposal,
  route-departure lock and latest-only cancellation recovery. Existing tests pass.
- Full production Chromium `test:session` passed with the new focused
  `scripts/check-demo-reset.mjs`, which refuses non-`session_<uuid>` schemas.
  Real UI reset restores the versioned baseline: six orders, twenty products,
  three types, exact independent currency prices/totals, ownership/dates/titles,
  original product fields and zero totals for the empty order. Orders/Products/
  Overview agree after navigation. Old chart/map/session regressions remain passing.
- Browser cases: all-locale shared warning/cancel/focus, 390px/reduced motion,
  pending Escape/duplicate block, held pre-reset GET plus failed new read/Retry,
  malformed successful POST followed by matching-baseline GET still unknown,
  actual reset POST executing **after timeout and an earlier current GET**, stale
  detail/confirmation/filter in other tabs, cleared IDs not reopening, late delete
  response after reset, 400/503/401, logout, old POST released during held Orders
  middleware GET, blocked new action in that wait and cancelled navigation recovery.
  No runtime/hydration errors. Inspected OS-temp `inventory-demo-reset-narrow.png`.
- Isolated `pnpm test:db` and `pnpm test:api` passed, including exact seed/reset,
  constraints/cascade, reset failure rollback, reset/delete concurrency, auth/CSRF,
  safe errors, expiry/restart/socket/cookie contracts. Their normal test schemas
  and the session harness's random schema/process are cleaned up. Normal/public
  inventory was not reset/deleted; local ignored `.env` supplies DATABASE_URL as
  TEST_DATABASE_URL only in child environment, with no credential output.
- `docker compose up --build --quiet-build -d` preserved the existing volume and
  rebuilt local production. `pnpm test:ssr` (30 mixed requests), `pnpm test:socket`
  and `pnpm test:secrets` passed against port 3000. Compose remains running.
- Harness-only corrections stopped waiting on a previous reset's already-ready
  state (now await the new POST response), model distinct hidden→visible returns,
  use supported known type preferences and model real cookie loss with mocked 401.
  The completed browser suite passes without weakening application assertions.

### Limits and next action

- Local Chromium/HTTP evidence, not Firefox/WebKit, assistive technology, public
  HTTPS/proxy/free-hosting or deployment verification. Map tiles are mocked in
  this task; no additional requests to the real OSM provider were necessary.
- Full `test:realtime` was not rerun. The Stage 7 gate remains 7.4 even though the
  focused reset tests and DB/API integrity checks pass. No later task started.
- User authorized publication/squash merge via PR #12. Start 7.4 only after confirmed merge,
  updated main and a new implementation request on a fresh branch.

## Task 7.2 — Lazy demonstration warehouse map

Status: Completed locally (2026-12-19) on `codex/overview-warehouse-map`, based
on updated `main` at `5f581f0` (Task 7.1 / PR #10 merged). Publication/squash
merge is user-authorized; [PR #11](https://github.com/hetmanchuk-b/dtt/pull/11)
is the merge-status source. Tasks 7.3–7.4 and public deployment are not started.

### Implemented and verified

- Selected/pinned **Leaflet 1.9.4**, not the 2.0 beta, with `@types/leaflet 1.9.21`.
  Only these packages and transitive GeoJSON types were added; other lockfile
  resolutions, workspace settings and the Vuex patch are unchanged.
- Verified current official OSM Standard raster tile policy, terms, attribution
  and Leaflet release/reference. No account, key, payment card or paid fallback.
  Donation-funded capacity is limited; service can be blocked without notice and
  has no SLA. Sources and privacy/provider trade-offs are recorded in
  [ADR 0008](adr/0008-demonstration-map-and-free-osm-tiles.md).
- One configuration holds **51.508, -0.128**, Trafalgar Square, London, United
  Kingdom (public square), localized readable names, zoom and tile URL. The point
  is explicitly a fictional warehouse/test data, not a real facility/private
  address. SSR text remains independent of map availability and inventory state.
- Browser-mounted dynamic import loads the Leaflet adapter and CSS; no SSR browser
  APIs, global SSR changes or app-wide library styles. One noninteractive local
  CSS pin avoids default marker image-path/asset issues. Visible linked OSM
  attribution, localized map/marker/control names and keyboard instructions remain
  within the 390px viewport. Focused arrows pan, +/-/controls zoom, Tab leaves;
  wheel zoom and touch dragging/pinch are disabled to preserve page scrolling.
  Animations are disabled, including with reduced motion. Modern Web Guidance's
  performance/code-splitting guidance informed the implementation; no gated
  volatile scroll-axis-lock API was used.
- Native browser tile images use anonymous CORS and origin-preserving referrers;
  no app credentials/fetch wrapper/proxy, secrets in URLs, cache bypass, offline
  download or bulk/look-ahead tile prefetch. `keepBuffer: 0` requests only the
  current map viewport. Library/render/tile failure or a 15-second tile deadline
  preserves text/chart/session and offers local Retry. Late imports/events cannot
  revive a disposed widget or overwrite an already failed tile batch.
- Cleanup destroys the instance, tile/map events and deadline. Browser probing
  found Leaflet 1.9.4 retains a native container scroll listener after `remove()`;
  explicit `DomEvent.off(container)` fixes it and native listener probes pass on
  repeated route return. Independent initial review found an inert marker button;
  fixed with `keyboard: false`, `interactive: false` and image semantics.
  Independent read-only follow-up reviewed the final implementation and browser
  harness and found no remaining concrete defects; reviewers did not run checks.
- Unit/component tests cover config, all-locale SSR without map execution, render
  error/Retry, locale update, late import after disposal, repeated entry, real
  Leaflet pin/control/tile options, coarse-pointer scrolling, deadline/load/error,
  partial initialization cleanup/container reuse and idempotent removal.
- Extended the existing isolated `test:session` harness with
  `scripts/check-warehouse-map.mjs`. Every regression context mocks OSM tiles,
  including incidental Overview visits in older tests. Actual production Leaflet
  JS/CSS, pin, attribution, locale/SSR/hydration, 390px keyboard/wheel behaviour,
  native listener teardown, denied tiles, failed import/Retry and held imports
  after navigation/genuine independent-session logout pass. No browser runtime or
  hydration errors. Narrow mocked-tile screenshot `inventory-warehouse-narrow.png`
  in OS temp was inspected; it is not a real-provider basemap screenshot.
- Final local production chunks: `/_nuxt/BegzxC5H.js` (**149,743 bytes**) and
  `/_nuxt/warehouse-map.B6brusav.css` (**14,697 bytes**). Network checks confirm
  both load on Overview and neither map code/styles, marker image requests nor
  tiles load on fresh Login/Orders/Products, including two seconds of idle link
  prefetch. No global navigation/prefetch changes were necessary.

### Checks actually run

- `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm format:check`,
  `pnpm typecheck`, `pnpm test` (**158 tests / 30 files**) and `pnpm build` passed.
  Node 26.15.0 / pnpm 12.29.0. Existing css.devSourcemap deprecation remains.
- Full isolated production Chromium `pnpm test:session` passed, including existing
  inventory/deletion/chart/preferences/session/tab-counter regressions and new map
  checks. The wrapper reads ignored `.env` and passes local DATABASE_URL as
  TEST_DATABASE_URL only to the child; no credentials printed. Destructive
  scenarios remain restricted to the harness's random schema, never normal data.
- One explicit `MAP_REAL_PROVIDER=1` run passed against real OSM: **one 390px
  viewport / four successful tile requests**, no panning/zooming, routing or cache
  bypass. Observed actual browser Referer/User-Agent and absence of app cookies,
  authorization/custom auth headers and no-cache headers. This was before the
  final marker image-role-only change; final full regression uses mocked tiles
  and deliberately does not repeat the provider check. Not a load/offline test.
- Docker Desktop initially stopped / database refused connection; started Desktop
  and existing Compose DB, then `docker compose up --build -d` passed with frozen
  installs and the existing volume preserved. Rebuilt localhost:3000 passed
  `pnpm test:ssr` (30 mixed requests), `pnpm test:socket` and `pnpm test:secrets`.
  Compose is left running; no migration/reset of normal inventory was needed.
- Initial harness-only corrections used the live harness cookie, checked actual
  network deferral rather than treating Overview's permitted SSR prefetch metadata
  as eager execution, and expanded narrow navigation before clicking links. Final
  implementation and complete browser rerun passed.

### Limits and next action

- Local Chromium/HTTP only; no Firefox/WebKit, assistive-technology, public HTTPS,
  proxy/referrer-policy or hosting verification. OSM coverage is one successful
  bounded viewport, not future availability. Browser listener probes and tests
  are not a heap-profile proof of every internal Leaflet resource.
- Full `test:db`, `test:api` and `test:realtime` were not rerun for this UI-only
  task. The Stage 7 gate remains 7.4; reset UI is exclusively 7.3. No API/database,
  domain socket, geolocation, directions or unrelated features were added.
- User authorized publication/squash merge of Task 7.2 via PR #11. Begin 7.3 only after its
  confirmed merge, updated main, a fresh task branch and a new user request.

## Task 7.1 — Overview summary and lazy chart

Status: Completed locally (2026-12-19) on `codex/overview-summary-chart`.
Publication/merge authorized; merge status: [PR #10](https://github.com/hetmanchuk-b/dtt/pull/10).
Stage 7 remains in progress; map/reset UI and its integration gate are not started.
Stages 1–6 and the Stage 7 plan are merged (`7ce947c`, `75b4187`).

### Implemented and verified

- Extended the existing authenticated Overview route with a real total and semantic
  table of product counts by type. `overviewSummary` derives one deterministic,
  locale-independent model from the full successfully loaded products resource.
  Domain type names are unchanged; Products' saved filter never narrows the model.
  Pending/error/idle/unrelated resources are not treated as an empty dataset.
  Empty success shows zero and an explicit empty state without loading the chart.
- Selected and pinned **Chart.js 4.6.3** (registry stable version verified during
  implementation), adding only it and `@kurkle/color` to the lockfile. Only the bar
  controller/element/category/linear modules are registered; no Vue wrapper or
  chart-wide auto registration. Existing resolutions/workspace/Vuex patch preserved.
  Official references: [integration/tree shaking](https://www.chartjs.org/docs/latest/getting-started/integration.html)
  and [instance update/destroy API](https://www.chartjs.org/docs/latest/developers/api.html).
- The adapter is dynamically imported only in the mounted browser widget. The page,
  title, inventory states and complete text summary remain SSR-visible. Canvas is
  decorative with `aria-hidden`, not a second incomplete accessibility representation.
  Bootstrap/scoped styles, stable 20rem chart height, narrow wrapping and live
  reduced-motion preference follow the Modern Web Guidance accessibility guide;
  no volatile canvas APIs are used.
- Data/locale/motion changes update the existing chart instance; disposal destroys it,
  removes the media listener and ignores delayed imports. Local loading, failed
  imports/renders/updates and Retry never hide the summary. The existing inventory
  wake deliberately hides pending reads and therefore disposes/recreates the widget;
  no inventory-controller or session runtime behavior was changed.
- Independent read-only review found a P2 context-less render leak: Chart.js can
  register an instance with `canvas=null`, invisible to `getChart(originalCanvas)`.
  Fixed by destroying the returned instance directly, with lookup only for thrown
  constructors. A real Chart.js regression checks an unchanged instance registry
  after three failed context attempts. Follow-up review found no remaining concrete
  defects; reviewers did not run the checks independently.
- Added `scripts/check-overview.mjs` to the existing isolated session harness. It
  asserts its random `session_` schema before destructive checks and restores only
  those isolated baseline data. It verifies all-locale direct SSR without JS,
  hydrated chart/summary agreement despite a saved Products filter, actual painted
  canvas pixels, 390px layout, reduced motion, repeat navigation, observer/listener
  cleanup, real deletion followed by wake/navigation, import failure/Retry,
  null-context render failure/Retry, and held imports released after leave/logout.
- Production build/network evidence identifies `/_nuxt/CT26ORVa.js`, **142,483 bytes**,
  containing the renderer and tree-shaken library. It is requested on Overview but
  absent on Login/Orders/Products, each in a fresh context including a two-second
  idle opportunity for visible-link prefetch. No global routing/prefetch/SSR change
  was needed. Screenshot `inventory-overview-narrow.png` in OS temp was inspected.

### Checks actually run

- `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm format:check`,
  `pnpm typecheck`, `pnpm test` (**151 tests / 28 files**) and `pnpm build` passed.
  Node 26.15.0 / pnpm 12.29.0. Existing css.devSourcemap deprecation remains.
  Prettier normalized checkout line endings; unrelated files have no content diff.
- Full isolated `scripts/check-session.mjs` passed against the production build,
  including existing session/SSR/inventory/preferences/deletion/tab-counter checks
  and new Overview phases. No browser runtime/hydration errors. A resize assertion
  initially ran before Chart.js's observer settled; it now polls observable layout.
  The existing navigation/wake overlap check also initially failed: it released the
  held destination GET before the wake's asynchronous session check finished.
  It now awaits the shared session refresh before release, preserving the intended
  overlap assertion without changing application behavior; the full rerun passed.
- Integration wrapper loads ignored `.env` and passes local DATABASE_URL as
  TEST_DATABASE_URL only in the child environment; it prints no credentials.
  Only the harness's own random schema is deleted/reset, never normal/public data.
- `docker compose up --build -d` passed with frozen installs and the existing volume
  preserved. Rebuilt port-3000 production passed `pnpm test:ssr` (30 mixed requests),
  `pnpm test:socket` and `pnpm test:secrets`. Compose remains running.

### Limits and next action

- Full `test:realtime`, `test:db` and `test:api` were not rerun for this UI-only task;
  previous evidence remains historical. New browser checks use local production
  Chromium, not Firefox/WebKit, assistive technologies or public hosting/proxies.
  Native browser observer/canvas cleanup plus unit lifecycle/registry tests are not
  a heap-profile proof of every internal Chart.js resource.
- No map, reset UI, extra API/cache, domain socket events, deployment, paid service
  or excluded controls added. Stage 7 completion still requires Tasks 7.2–7.4.
  User authorized publication/squash merge in PR #10; begin 7.2 only after its
  confirmed merge and a new implementation request.

## Task 6.3 and Stage 6 gate

Status: Completed locally (2026-12-19). **Stage 6 is complete locally**: Tasks
6.1–6.3 and the stage gate passed. Tasks 6.1–6.2 are confirmed merged as `d283dd4`
(PR #6) and `b0cf6b6` (PR #7). Task 6.3 is on
`codex/test-active-tab-counter-gate`, not yet merged. Local acceptance is not
public deployment; the sections below retain their historical task status.

### Implemented and verified

- Added `pnpm test:realtime` / `scripts/check-realtime.mjs`, a focused local
  production/Chromium failure gate. It creates a random `realtime_` schema,
  asserts search_path before migration/seed, starts its own production process
  on an ephemeral loopback port and uses independent browser contexts/cookies.
  No application/authentication/dependency/lockfile changes were required.
- Genuine browser connections receive HTTP **101** (observed through CDP), Engine.IO
  handshakes and only the public `tabs:count` event. Two tabs sharing a browser
  cookie count as two; another browser context adds a third. A retained anonymous
  login page has no WebSocket/101 even at the end of the run. Repeated health
  requests do not alter counts. Closing one tab removes only it; its replacement
  contributes once.
- A Playwright WebSocket relay forwards **real** server frames; it does not invent
  handshake/auth/count events. During a silent partition, application frames are
  dropped in both directions. A browser-side close is deliberately not forwarded
  to the server, so the original server connection must expire through its own
  heartbeat. The test verifies a dropped ping, original server close, other tabs
  converging from three to two, and the affected UI showing unavailable with no
  numeric/stale count while its valid protected session remains visible.
- Heartbeat settings are not shortened or injected: the test reads/asserts the
  production handshake's **25,000 ms ping / 20,000 ms timeout**. The final run
  observed server removal **44,979 ms** after frame loss. Delivery restoration
  converges to three with one admitted relay socket and one active namespace per
  direct tab; stable UI counts are checked against observed server events.
- Two production process restarts exercise existing tabs without reload/login.
  While stopped, every count becomes unavailable with no numeric fallback and
  protected UI remains. Reconnection converges to three, with the original cookie
  unchanged, exactly one admitted connection per tab and no extra login POSTs.
- Same-browser logout removes both A tabs' protected UI/counters, leaves browser B
  live at one and authenticated, and rejects replay of the revoked cookie on a
  real WebSocket. No inventory mutation or domain socket event is involved.
- Established JWT expiry is verified in two more same-browser tabs while another
  browser remains at one. A correctly issued eight-hour JWT is near its end;
  only that browser's Date.now lags by sixty seconds and its HttpOnly cookie is
  retained beyond JWT expiry. Thus its local expiry timer cannot prove the server
  guarantee. Both tabs receive a **server disconnect frame**, lose protected UI,
  and expired-cookie replay/HTTP session lookup is rejected. No renewal or silent
  re-login occurs; the independent browser remains authenticated.
- Existing `test:session` additionally passes route/hydration/locale/preferences,
  retained-socket navigation, synthetic hidden/visible lifecycle, same-browser
  logout/re-login, ordinary browser expiry and fallback coordination checks,
  alongside all Orders/Products/deletion regressions. The combination closes the
  local Stage 6 gate without expanding into Overview widgets or hosting.
- Independent read-only Sol review found a P2 cleanup hang if a test process had
  already emitted exit due to SIGKILL/OOM (`exitCode` can be null). Fixed by
  `scripts/stop-process.mjs`, checking both exitCode and signalCode, with three
  real-subprocess regression tests. Cleanup attempts every resource independently
  and suppresses credential-bearing diagnostics. Read-only follow-up closed the
  finding and reported no new concrete defects; reviewer did not run tests.

### Checks actually run

- `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm format:check`,
  `pnpm typecheck`, `pnpm test` (**143 tests / 26 files**) and `pnpm build` passed.
  Focused cleanup regression file: **three tests passed**. Node 26.15.0 /
  pnpm 12.29.0. Prettier normalized checkout line endings; no unrelated content
  changes. Existing css.devSourcemap build deprecation remains.
- New realtime gate passed repeatedly, including a final run after the cleanup
  fix: all eight phases, real 101 upgrades, heartbeat loss/recovery, two restarts,
  logout and server expiry; no browser runtime/hydration warnings.
- Full isolated `scripts/check-session.mjs` and `scripts/check-api.mjs` passed
  against the current production build. Each integration script, including
  realtime, was launched through a wrapper loading ignored `.env` and passing
  local DATABASE_URL as TEST_DATABASE_URL only in the child environment. No
  credentials printed. Only their own schemas/processes/browser sessions are used;
  normal/public inventory is not destructively tested/reset. A final metadata
  check found **zero** remaining realtime/session/stage3 integration schemas.
- `docker compose up --build -d` rebuilt the production image with frozen installs
  and preserved the existing database volume. Against rebuilt port 3000,
  `pnpm test:ssr` (30 mixed locale/auth/anonymous requests), `pnpm test:socket`
  and `pnpm test:secrets` passed. Compose is left running.
- Final formatting, local documentation-link target checks and `git diff --check`
  passed. The only package manifest change is the new test command; pnpm lockfile
  and workspace/Vuex patch are unchanged.

### Remaining boundaries

- Real failure injection is at WebSocket application-frame delivery, not a claim
  about packet-level network equipment, every OS suspension policy or browser
  power-saving mode. Existing background visibility coverage explicitly simulates
  hidden/visible lifecycle events. Native visibility experiments in this Windows
  Playwright environment stayed visible; no genuine OS-hidden/suspended-tab proof
  is claimed. Connected hidden-tab behavior is covered by lifecycle tests and the
  absence of visibility-triggered socket teardown.
- Chromium with separate browser contexts only; no Firefox/WebKit, real assistive
  technology, public HTTPS/proxy or hosting verification. Those deployment checks
  remain Stage 9. Secret scan checks exact configured local values only.

## Task 6.2

Status: Completed locally (2026-12-19), not yet merged. Task 6.1 is confirmed
merged as `d283dd4` (PR #6). **Stage 6 remains in progress**: Task 6.3 and the
stage gate have not started. Implementation branch:
`codex/feat-active-tab-counter-client`. The older sections below record their
own historical verification state, not current merge status.

### Implemented and verified

- `app/plugins/tab-counter.client.ts` owns one same-origin Socket.io connection
  for an authenticated tab on a protected route. It starts only after root mount
  and initial suspended-route hydration. Login/anonymous/unknown routes do not
  connect. Protected-route navigation and hiding/showing a tab retain the socket;
  no additional browser wake listeners or cross-tab channels are introduced.
- The WebSocket-only factory relies on implicit Origin/HttpOnly cookies, not
  JavaScript-accessible credentials. This preserves the server's exact Origin
  policy; same-origin polling GETs can omit Origin. The existing socket.io-client
  version was moved from devDependencies to dependencies; lockfile changes are
  limited to moving that importer entry, with no version upgrades/new packages.
- `app/tab-counter/controller.ts` binds event handlers once per owned socket,
  validates the public count, clears stale totals on disconnect/error, waits for
  a fresh authoritative event on reconnect and ignores old-connection callbacks.
  Socket.io handles transport retries. Terminal denial/server disconnect uses one
  cancellable exponentially backed-off recheck (one to thirty seconds), sharing
  the existing session controller's refresh. Failed validation/service errors do
  not bypass authentication or invent a new logout policy. Late validation cannot
  reconnect a disposed/replaced connection.
- Request-local Vuex counter state contains only status/count. The explicit SSR
  snapshot always serializes idle/null, not a live process total. Existing
  clearProtectedState and session invalidation disconnect/clear timers/listeners;
  app/HMR disposal is idempotent. No inventory/session API or backend changes.
- `TabCounter.vue` is shown only in the authenticated TopMenu. RU/EN/UK labels
  distinguish unknown/connecting/unavailable from live zero. Passive text adds
  neither a focus stop nor live-region chatter, following Modern Web Guidance.
  The existing flex header wraps on narrow screens without page overflow.
- Sixteen new controller/plugin/component tests plus extended explicit hydration
  tests cover count parsing/zero, duplicate prevention, reconnect, unknown states,
  bounded retries, rejected revalidation, stale events/completion, logout/route
  eligibility, changed sessions, delayed hydration, cleanup and request isolation.
- `scripts/check-tabs.mjs`, wired into the isolated session browser suite, verifies
  exact count three across two tabs sharing a cookie and another browser context,
  an SSR placeholder, one retained WebSocket across protected navigation, no
  anonymous-login socket, RU/EN/UK, narrow layout, same-browser logout leaving the
  other browser at one, and re-login restoring three. Headless visibility is
  explicitly simulated for a hidden/visible lifecycle cycle while retaining the
  socket; this is not a claim about browser suspension/heartbeat behavior.
- Independent read-only Sol review found no concrete defects. The reviewer did
  not rerun tests; the command evidence below is from the parent. A separate
  worker authored the isolated browser helper; the parent reviewed and ran it.

### Checks actually run

- `pnpm add --save-prod 'socket.io-client@^4.8.4'`, then
  `pnpm install --frozen-lockfile`: passed without version changes.
- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test`
  (**140 tests / 25 files**) and `pnpm build` passed. Focused counter/hydration
  run: **17 tests / four files**. Node 26.15.0 / pnpm 12.29.0.
- Initial formatting check detected CRLF from Git checkout in ten unchanged
  Task 6.1 files. Prettier normalized them to LF; the check then passed and no
  unrelated content changes were introduced. Existing css.devSourcemap build
  deprecation remains; builds succeed.
- Full isolated `scripts/check-session.mjs` Chromium suite passed with the new
  counter helper and existing session/SSR/preferences/Orders/Products/deletion
  checks, including browser expiry and logout fallbacks. No browser runtime or
  hydration warnings. Reviewed refreshed desktop/narrow visual artifacts against
  the existing shell/reference layout; screenshots remain in OS temp, not Git.
- Isolated `scripts/check-api.mjs` production suite also passed. Both integration
  scripts were launched through a wrapper loading ignored `.env` and assigning
  local DATABASE_URL to TEST_DATABASE_URL only in memory. Each uses its own random
  schema and production child process/ephemeral port, then cleans up. No secrets
  printed, normal/public inventory not destructively tested or reset.
- `docker compose up --build -d` passed with frozen installs and the existing
  database volume preserved. Against rebuilt production port 3000,
  `pnpm test:ssr` (30 mixed locale/auth/anonymous requests), `pnpm test:socket`
  and `pnpm test:secrets` passed. Compose is left running.
- Formatting, local documentation-link targets and `git diff --check` passed.

### Remaining boundaries

- Task 6.3 still owns the complete integrated browser stage gate: sustained
  network loss/heartbeat timeout, restoration/server restart convergence and
  additional integrated expiry/count evidence. Controller retries and production
  socket/session contracts are covered here; those broader browser failure
  scenarios are not newly claimed as verified.
- Public HTTPS/proxy/free-hosting checks remain Stage 9. No deployment,
  Firefox/WebKit or real assistive-technology testing is claimed. Secret scanning
  still checks exact configured local values only.

## Task 6.1

Status: Completed locally (2026-12-18), not yet merged. **Stage 6 remains in
progress**: Tasks 6.2–6.3 and the stage gate have not started. Stages 1–5 are
complete locally and merged; the plan split was merged as `9604c45` (PR #5).
The sections below are historical evidence for their respective tasks.

### Implemented and verified

- `runtime/socket.mjs` extends the existing authenticated transport rather than
  replacing JWT/session/origin enforcement. A connection-local membership set
  counts only admitted authenticated sockets in the single application instance.
  Every join/leave publishes `tabs:count` with only `{ count: number }`; no client
  totals or inventory socket messages are accepted. The old `foundation:ready`
  proof event is removed. Contract: [api.md](api.md#socketio-active-tab-contract).
- Existing PostgreSQL session validation, browser-family revocation, expiry
  timers and revocation tombstones remain authoritative. Checks immediately
  before admission prevent a stale authorized handshake from entering the count
  after logout or expiry. Server shutdown is idempotent, suppresses broadcasts,
  removes the process revocation listener and cleanup interval, disconnects
  sockets/clears expiry timers, and rejects authentication completing after close.
- `tests/socket.test.ts` uses real local HTTP/WebSocket/Socket.io plus real JWTs;
  only the PostgreSQL query boundary is mocked. Ten tests cover same-cookie tabs
  plus another browser session, authoritative joins/leaves, ignored client totals,
  health independence, replacement connections, bad/missing/expired/revoked JWTs,
  wrong/missing Origin, safe DB failure, browser-scoped revocation, established
  expiry, both database-read and post-middleware revocation races, timer cleanup,
  idempotent shutdown and pending authentication during shutdown.
- `scripts/check-api.mjs` now verifies exact production totals 1→2→3, an explicit
  disconnect/replacement, health requests, logout removing both same-browser
  sockets while another remains at one, expiry removing a connected session,
  and a fresh authoritative total after process restart. Its existing isolated
  auth rotation, stale-cookie family logout, durable revocation, inventory and
  transaction regression checks still pass with the new event.
- `scripts/check-socket.mjs` now creates its own demo session on the production
  port, verifies a real authenticated WebSocket count plus missing-auth rejection,
  and logs out that session in cleanup. It does not mutate inventory or use the
  user's browser cookie. Supports `TEST_APP_ORIGIN` like the SSR check.
- Independent read-only Sol review found no concrete correctness/security defects.
  The reviewer did not rerun tests; command evidence below is from the parent.

### Checks actually run

- `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm format:check`,
  `pnpm typecheck`, `pnpm test` (**124 tests / 22 files**) and `pnpm build` passed.
  Focused `pnpm exec vitest run tests/socket.test.ts`: **10 tests passed**.
  Actual environment: Node 26.15.0 / pnpm 12.29.0.
- `docker compose up -d db`, then `scripts/check-api.mjs` using a wrapper that loads
  ignored `.env` and supplies local `DATABASE_URL` as `TEST_DATABASE_URL` only in
  the child environment: passed. The script creates/drops a random schema and
  runs its own production process on an ephemeral loopback port. Secrets are
  never printed; normal/public inventory is not destructively tested or reset.
- `docker compose up --build -d`: production image rebuilt with frozen installs;
  existing database volume preserved. Against port 3000, `pnpm test:ssr`
  (30 mixed locale/auth/anonymous requests), `pnpm test:socket` and
  `pnpm test:secrets` passed. Compose is left running.
- `git diff --check` passed. No dependency/lockfile or client application changes.
  Existing css.devSourcemap build deprecation remains; build succeeds.

### Remaining boundaries

- This task implements the server/event contract, not browser tab connection or
  shell UI. Login-page exclusion and once-per-authenticated-tab lifecycle are
  client responsibilities in Task 6.2. Automated tests here model tabs as separate
  Socket.io clients; no new real-browser multi-tab verification is claimed.
- Task 6.3 owns the complete integrated browser gate, including background tabs,
  network loss/restoration and server restart convergence. Heartbeat detection can
  delay removal of vanished connections; explicit reconnect and restart were
  verified here, but no new real-browser heartbeat-loss check was run.
- Public HTTPS/proxy/hosting validation remains Stage 9; no deployment is claimed.
  `test:secrets` scans exact local configured values only.

## Task 5.3 and Stage 5 gate

Status: Completed locally (2026-12-18). **Stage 5 is complete locally**: Tasks
5.1–5.3 and the stage gate passed. Tasks 5.1–5.2 are merged (`c75b6ff`, `83eaf99`);
Task 5.3 merge status is separate from this local verification evidence.
Stage 6 and deployment have not started.

### Implemented and verified

- `OrderList.vue` has working per-order delete actions. `OrderDeleteDialog.vue`
  uses native `showModal()`, safe Cancel autofocus, a labelled title/count warning,
  bounded scrolling/viewport size, native focus containment and platform cancel.
  The target's current detail snapshot is checked before enabling DELETE, including
  zero products. Controls stay in predictable positions; pending submission disables
  repeat clicks and user dismissal using closedby plus cancel-event fallback guard.
- New `app/inventory/order-deletion.ts` keeps operation state local and separate
  from list loading. Existing cookie/custom-header transport and eight-second
  deadline have no automatic mutation retry. Ordinary rejection preserves the list
  and requires a new detail read; missing targets notify/refresh; 401 invalidates
  auth. Lost/malformed responses are explicitly uncertain and cannot immediately
  submit DELETE again: Check outcome first reads/reconciles authoritative data.
- Revision/abort and public local session-epoch guards discard stale completion
  after cancellation, navigation, logout/expiry or changed session context. No
  credentials, raw transport envelopes or new browser-storage state are introduced.
  Aborting client work is not treated as server rollback; the server may commit.
- Inventory mutation completion invalidates old GETs and removes the known deleted
  order/owned products immediately. One request-local last successful public
  snapshot handles a wake that temporarily cleared the list. Follow-up reads can
  preserve the updated view on failure and offer an explicit warning/retry, not
  resurrect a confirmed deletion. Auth clear/disposal forgets that snapshot; a
  later genuinely fresh reset response may legitimately restore baseline IDs.
- Same-resource in-flight reads and overlapping focus/pageshow/visibility bursts
  share work. `app/inventory/wake.ts` treats a separate hidden→visible cycle as a
  new generation, invalidating pre-hide requests even if still in flight. It
  resolves the destination after session validation and keeps existing listener
  cleanup, without polling or Socket.io domain events.
- Successful list refresh revalidates selected details and an open confirmation;
  failed refresh gives a usable modal error/Retry, not infinite loading. Pending
  DELETE is not canceled by background reads. Native close restores a surviving
  invoker; removed invokers fall back to the refreshed row or Orders heading.
  Retry/Check/pending controls move focus to stable dialog status before removal.
- Real isolated deletions verify both populated and empty orders, atomic cascade,
  remaining exact USD/UAH totals, disappearance of a product type and persisted
  filter repair, Products refresh and the Orders → Overview count flow. No chart
  was added early: later chart UI must derive from this same refreshed product data.
- All four supplied layouts were checked through the existing Orders/Products
  visual artifacts and the new desktop/narrow confirmation checks. RU/EN/UK,
  long titles, native keyboard use, no whole-page overflow and reduced motion
  remain usable. README records deliberate excluded controls and modal differences.
  Modern Web Guidance informed native modal/focus and scroll containment choices.
- Decisions: [ADR 0007](adr/0007-client-mutations-and-inventory-reconciliation.md).
  No backend/API, dependency, lockfile, chart/map/reset/counter UI or paid service
  changes. PostgreSQL's existing transaction/FK cascade remains authoritative.

### Checks actually run

- `pnpm install --frozen-lockfile`, `pnpm lint` (no warnings),
  `pnpm format:check`, `pnpm typecheck`, `pnpm test`: **114 tests / twenty-one files**,
  and `pnpm build` passed. Node 26.15.0 / pnpm 12.29.0.
- New controller/component regressions cover verified counts, cancel/no DELETE,
  repeat submission, pending dismiss guard, HTTP 403/404/401/503, uncertainty and
  explicit reconciliation, changed session context, late/aborted/disposed work,
  failed reconciliation without row resurrection, exact owned-product removal,
  wake coalescing/generations, modal Retry/Check focus and background-list failure.
- Full isolated Chromium `check-session.mjs` passes with `check-deletion.mjs`,
  including actual two-tab DELETE 404; safe Cancel/Tab/Escape and pending Escape;
  successful populated/empty cascade and exact totals; transport failure before
  send and after server commit; service/list failures with modal retry; failed
  reconciliation plus a held pre-delete GET; another visibility cycle with an
  external deletion; vanished type/Products/Overview; and a held completed DELETE
  after route change or real logout in an independent browser session.
- All original session/Orders/Products/preferences/SSR tests pass, including
  30 mixed authenticated/anonymous locale SSR requests and the separate 24 mixed
  locale requests. Final run has no browser runtime or hydration errors. Test
  updates account for native browser-chrome focus stops, focus fallback when a
  background refresh removed the invoker, closed-dialog content and intentional
  coalescing of a pending destination GET (one request, not the previous two).
- Independent review found a lost new-visibility refresh, permanent modal loading
  after list failure and disappearing Retry focus. Fixed all three, added unit and
  real-browser regressions, and obtained a read-only follow-up with no new concrete
  defects. Initial formatting failures were fixed before final passing checks.
- Integration commands used `node --env-file=.env --input-type=module`, setting
  `TEST_DATABASE_URL` from the local `DATABASE_URL` in memory and importing
  `check-session.mjs`, `check-database.mjs`, `check-api.mjs`. All passed, including
  database transactions/constraints/exact totals and protected API/auth/socket
  contracts. The destructive browser helper additionally refuses schemas not
  matching the generated `session_<uuid>` pattern. Schemas/processes cleaned up;
  normal inventory and public data were never destructively tested or reset.
- `docker compose up --build -d` rebuilt/restarted the production stack with volume
  preserved. Production `pnpm test:ssr`, `pnpm test:socket` and `pnpm test:secrets`
  passed against port 3000. Formatting/diff checks passed. Local build/container
  evidence is not public deployment evidence.

### Stage gate and limits

- Selection, close, filtering, cancellation and confirmed deletion are verified
  end to end, along with empty orders/inventory, long titles, failed reads/mutations,
  navigation/wake freshness, SSR isolation, narrow layouts and excluded controls.
  All required Stage 5 gate commands/scenarios passed; no unfinished Task 5 work.
- Chromium/local HTTP only: no Firefox/WebKit, real assistive-technology, deployed
  HTTPS or public-host verification. Native dialog may focus browser chrome during
  Tab traversal; no custom trap was added. closedby and non-scrollable overscroll
  behavior have browser support limits, with native modal/cancel guard as the base.
- Existing css.devSourcemap deprecation remains; secret scan checks exact configured
  values only. Next: publish/merge this task only with user authorization, then
  begin Stage 6 from updated main after a new implementation request.

## Task 5.2

Status: Completed locally (2026-12-18); merge status is separate from this local
verification evidence. Task 5.1 was merged into main as `c75b6ff` (PR #2).
Stage 5 remains in progress; Task 5.3 and deployment have not started.
No public deployment is claimed.

### Implemented and verified

- `app/pages/products.vue` now hosts `ProductsWorkspace.vue` and `ProductTable.vue`:
  scoped Bootstrap-based table with visible column headers, row-header titles,
  type, warranty start/end, exact independent USD/UAH prices and related order
  title. Domain titles/types/decimal strings remain unchanged. Dates reuse the
  calendar-only UTC adapter; bundled decorative placeholder images have fixed sizes.
- Caption-labelled, described, focusable scroll region supports native arrow-key
  scrolling without whole-page overflow. Sticky column headers stay within its
  bounded vertical scrolling area. Narrow screens retain the same semantic table,
  not a mobile card design. Long titles wrap in their columns, not disappear behind
  ellipses. Checked screenshots at 1920px and 390px against reference 3.
- The native labelled type selector uses the existing validated preference
  controller/storage key. `app/inventory/product-filter.ts` derives options from
  the full unfiltered successful list, filters locally without mutation or API
  requests, and repairs absent saved types only when that data proves absence.
  Total and shown counts are labelled; empty inventory and no matches are distinct.
- SSR always renders `all`; the saved filter applies only after unchanged initial
  hydration. An absent known type falls back to `all` with best-effort persistence.
  Pending/error/cleared/non-product states preserve the saved preference. Reload,
  logout/login, missing/invalid/denied storage and restored inventory are covered.
  A disappearing focused table scroll region returns focus to the stable selector.
- Browser checks exposed a real Nuxt lifecycle issue: root `app:mounted` can occur
  before a suspended route finishes hydration. Restoring storage at that earlier
  point changed SSR rows and caused a mismatch. `app/plugins/preferences.ts` now
  restores after root mount and, if needed, one `app:suspense:resolve`, with
  `isHydrating` guarding the already-resolved case. ADR 0006 records this correction;
  locale/session/preference regressions pass with the new ordering.
- No deletion/confirmation, specification filter, group/user/status controls,
  sorting, new mobile design, chart/map/reset/counter UI or domain sockets.
  No backend/API, dependency or lockfile changes. Modern Web Guidance informed
  table semantics, native controls, bounded scrolling and keyboard focus handling.

### Checks actually run

- `pnpm install --frozen-lockfile`, `pnpm lint` (no warnings),
  `pnpm format:check`, `pnpm typecheck`, `pnpm test`: **84 tests / eighteen files**,
  and `pnpm build` passed. Node 26.15.0 / pnpm 12.29.0.
- New component/pure tests cover all types, counts/options, immutability, exact
  price/calendar rendering, semantic table labels, pending/error/non-product
  preservation, type removal/empty data, storage failures and logout retention.
  Independent review identified an initial-known-but-absent restoration coverage
  gap; added that regression. Read-only follow-up found no concrete defects.
- Expanded isolated Chromium `scripts/check-session.mjs` suite passes with the new
  `scripts/check-products.mjs`: initial SSR `all` then saved filter with no hydration
  errors, all types and unchanged full state, no filter-only requests, actual counts/
  ownership/prices, RU/EN/UK labels/warranties in America/Los_Angeles, narrow native
  keyboard scrolling/focus/reduced motion, service failure/retry, pending preference
  preservation, missing-type/empty repair and restored options, persisted reload,
  missing/invalid/denied storage and real logout/login in an independent session.
  Existing Orders/session/preferences tests passed; the title-invariance browser
  test now targets semantic product-title spans instead of obsolete h2 elements.
- Initial browser runs caught the lifecycle defect above and test timing/locator
  issues: a Nuxt route announcer also has role=status, and SSR controls can precede
  event-handler installation. Scoped the empty-state locator and waited for mount
  before storage-failure interactions. Final full run has no runtime/hydration errors.
- Ran integration scripts through `node --env-file=.env --input-type=module`, setting
  `TEST_DATABASE_URL` from the local `DATABASE_URL` in memory without printing it.
  Isolated `check-session.mjs`, `check-database.mjs` and `check-api.mjs` passed;
  random schemas/processes were cleaned up. No destructive check used normal data.
- `docker compose up --build -d` rebuilt/restarted the service with its volume
  preserved. Production `pnpm test:ssr` (30 mixed locale/auth/anonymous requests),
  `pnpm test:socket` and `pnpm test:secrets` passed. Full formatting and diff checks
  passed. No public hosting was configured or verified.

### Limits and next action

- Chromium/local HTTP evidence only, not Firefox/WebKit, real screen-reader
  testing, deployed HTTPS or public hosting. Existing css.devSourcemap deprecation
  remains; secret scan checks exact configured values only.
- Publish/merge Task 5.2 only with user authorization, then start Task 5.3 from
  updated main after a new implementation request. Stage 5 is not complete.

## Task 5.1

Status: Completed locally (2026-12-18); merge status is separate from this local
verification evidence. Stage 5 remains in progress; Tasks 5.2–5.3 and deployment
have not started. No public deployment is claimed.

### Implemented and verified

- `app/pages/orders.vue` delegates to `OrdersWorkspace.vue`, `OrderList.vue`,
  `OrderDates.vue` and `OrderDetails.vue`. The SSR list shows actual counts, titles,
  exact independent USD/UAH totals (including both empty-order zeroes) and compact
  numeric plus longer localized UTC creation dates. No money coercion/conversion.
- Selected ID/detail render state stays local, separate from Vuex list inventory.
  `app/inventory/order-detail.ts` allowlists public detail fields, checks target ID,
  count, unique product IDs and `product.order` ownership. Serial numbers are
  validated; exact prices and calendar dates retain existing parsing semantics.
- Detail requests use the existing deadline/session contracts, abort/revision
  guards and no automatic retries. Selection switches, close, route leave, unmount
  and logout cannot revive old products. Detail errors preserve the list and offer
  retry; 404 closes stale selection, notifies and refetches; 401 invalidates auth.
- Existing inventory refresh drives detail revalidation, with no added browser
  listeners. A transient cleared/pending list retains selection intent but clears
  old detail data; a successful refresh reloads the selected order or clears it
  when absent. Session invalidation removes protected local detail state too.
- Native selection/close buttons support keyboard use. Opening focuses the panel
  heading; close/Escape returns to the selected row, or the page heading if the
  row no longer exists. Retry/background refresh repairs focus before removing
  a focused Retry button. No focus trap: the panel is ordinary non-modal content.
- Desktop details sit beside the reduced list; narrow details stack below it.
  Scoped Bootstrap-based styling preserves long titles and viewport usability.
  RU/EN/UK messages/dates update reactively without changing domain titles/types.
  Modern Web Guidance informed semantic buttons, heading structure and focus
  repair. No dependencies, lockfile, API contracts or database changes.
- Compared Chromium screenshots at 1920px with reference screenshots 1–2. The
  reduced list intentionally retains visible titles/totals; product types replace
  unsupported availability labels, and local placeholders replace sample photos.
  Excluded controls are absent; working deletion belongs to 5.3, not this task.

### Checks actually run

- `pnpm install --frozen-lockfile`, `pnpm lint` (final: no warnings),
  `pnpm format:check`, `pnpm typecheck`, `pnpm test`: **74 tests / seventeen files**,
  and `pnpm build` passed. Node 26.15.0 / pnpm 12.29.0.
- Expanded `scripts/check-orders.mjs`, called by the existing isolated
  `test:session` harness. Passed desktop/narrow positioning and viewport checks,
  exact API/list/detail data and ownership, empty order, keyboard Enter/Space/
  Escape/close, Retry focus, RU/EN/UK dates in America/Los_Angeles, reduced motion,
  503/retry, 404 recovery, selected-order wake revalidation, disappearing selection
  and delayed responses across switch/close/navigation/logout.
- Full session/inventory/preferences Chromium regressions passed, including
  30 mixed authenticated/anonymous SSR requests and the additional mixed-locale
  requests. No browser runtime/hydration errors. The first browser run caught a
  test locator matching two concurrent status messages; narrowed the locator to
  the expected notice and reran successfully. Review identified Retry focus loss;
  fixed and covered with explicit and background-refresh component regressions.
  Independent read-only follow-up found no remaining concrete defects.
- Browser execution used the local ignored environment without printing secrets:
  `node --env-file=.env --input-type=module` set `TEST_DATABASE_URL` from the local
  `DATABASE_URL` then imported `scripts/check-session.mjs`. The same explicit
  isolated-schema configuration reran `scripts/check-database.mjs` and
  `scripts/check-api.mjs`: both passed. Test schemas/processes were cleaned up;
  destructive scenarios never used the normal inventory or public demo.
- `docker compose up --build -d` rebuilt/restarted the local service while
  preserving its database volume. Production `pnpm test:ssr`, `pnpm test:socket`
  and `pnpm test:secrets` passed. SSR check does not mutate normal inventory.
  `git diff --check` and final documentation formatting passed.

### Limits and next action

- Chromium/local HTTP evidence only, not Firefox/WebKit, assistive-technology
  testing, deployed HTTPS or public hosting. Existing `css.devSourcemap`
  deprecation remains; secret scan checks exact configured values only.
- Tasks 5.2–5.3 are not implemented or accepted; Stage 5 is not complete.
  Next: obtain authorization for Task 5.2 and follow the task-branch workflow.

## Task 4.3

Status: Completed locally (2026-12-18). **Stage 4 is complete locally**: all three
bounded tasks and the stage gate passed. Stage 5 and deployment have not started.
Task 4.2 was committed/pushed as `13cb295` before this work. Task 4.3 is recorded
in the subsequent localization/preferences commit; no deployment is claimed.

### Implemented and verified

- Request-local typed RU/EN/UK dictionaries cover login, shell, field validation,
  session/API errors and loading/empty/error states. Language is selectable on
  login and TopMenu; headings, document title/lang and accessibility labels update.
  Unknown/prototype message keys receive a safe translated fallback. Domain titles,
  product-type values and exact decimal money strings remain unchanged.
- Validated preferences are created per Vuex request and explicitly hydrated.
  SSR accepts the locale cookie or defaults to Russian. Only after mount does valid
  localStorage override it; missing/invalid/blocked storage retains the SSR locale.
  Locale is mirrored back to storage/cookie with best-effort writes. Product-type
  preference validation/persistence is provided without the Stage 5 filter control.
  Logout preserves non-sensitive preferences. Contracts: ADR 0006.
- Localized warranty dates retain calendar semantics; order creation dates use a
  stable localized UTC representation. TopMenu's translated SSR clock placeholder
  becomes browser-local date/time after mount, using 00–23 hours. Timer/wake
  listeners are removed on unmount, with no per-second live announcements.
- Narrow navigation supports keyboard activation/Escape, route close and focus
  recovery. Main content receives focus after route transitions. Opacity/transform
  route and component-entry effects run only without reduced-motion preference;
  static fallback remains usable. Modern Web Guidance informed motion, focus and
  timezone-safe presentation choices; no new runtime/polyfill dependencies added.
- Unit/component tests cover all dictionary keys/fallbacks, valid and invalid
  preference reconciliation, unavailable storage/cookies, per-request state,
  hydrated locale/filter values, calendar/UTC/local-clock semantics, native
  validation language updates, clock timer/listener and navigation listener cleanup.
- Expanded isolated Chromium checks pass 24 additional concurrent locale/session
  SSR requests; Russian first visit; cookie/localStorage disagreement without
  hydration mismatch; invalid/missing/blocked storage; all three form languages,
  native validation and login errors; persisted language across reload/login;
  translated inventory pending/empty/error states; unchanged domain titles;
  local timezone/24-hour clock initialization and ticking; keyboard menu/Escape,
  route focus and full/reduced motion. Original session/inventory scenarios remain.
- Browser checks caught a queued resize undoing keyboard menu expansion and a
  localized nested noscript hydration mismatch. Fixed both and added component/SSR
  regressions; final full Chromium run has no runtime/hydration errors. Login
  redirect checks now use route names, covering mixed-case/trailing-slash Login too.
- Independent review and follow-up found no remaining concrete defects; the noted
  navigation-listener coverage gap was filled before final gates.

### Commands and outcomes

- `pnpm install --frozen-lockfile`: passed; lockfile/workspace/Vuex patch preserved.
- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (60 tests / fifteen
  files), `pnpm build`: passed on the final implementation. Existing css.devSourcemap
  deprecation remains. Intermediate test-only fixes adjusted the SSR clock check
  to watch intervals rather than happy-dom internal timers and allowed scoped
  attributes in the noscript regression; final tests pass.
- Expanded `test:session` script: passed with an explicit local TEST_DATABASE_URL
  supplied in child env, random forced schema/current_schema assertion and
  ephemeral production server. Test schemas/processes were removed. Browser-only
  test locator correction avoided querying a hidden desktop navigation toggle.
- `test:db` and `test:api` scripts: passed again on their isolated schemas, including
  original transactions/currency, auth/CSRF, expiry, restart and socket contracts.
  No destructive check touched normal application inventory or public/demo hosting.
- `docker compose up --build --quiet-build -d`: passed with frozen installs.
  Production `pnpm test:ssr` (30 mixed auth/anon/locale requests), `pnpm test:socket`
  and `pnpm test:secrets`: passed. Compose remains running on localhost:3000.
- `git diff --check`: passed. No dependency/lockfile upgrades. Normal local inventory
  was not reset or deleted in Task 4.3; its existing volume remains intact.

### Remaining boundaries

- Evidence is local Chromium, not Firefox/WebKit, deployed TLS, public hosting or
  screenshot-perfect final inventory layouts. Secret checks scan configured values.
- Cookie/storage disagreement can deliberately change language after mount; this
  is the documented precedence, not a hydration mismatch. Open tabs do not live-
  synchronize preference changes. Blocked storage uses memory/cookie where possible.
- Stage 5 still owns tables/details/filter UI/order deletion; later stages own
  chart/map/reset UI and active-tab counting. No excluded controls were introduced.

## Task 4.2

Status: Completed locally (2026-12-18). At this completion point, Task 4.3 had
not started. The evidence below was collected for that working tree, not inferred
from Task 4.1.

### Implemented and verified

- Authenticated Nuxt layout with TopMenu, working logout, semantic navigation,
  current-page indication and narrow-screen disclosure. Only Orders, Products and
  Overview links are present; no excluded or inert screenshot controls were added.
  Modern Web Guidance informed navigation semantics, responsive CSS and focus styles.
- All three routes validate the session server-side. Orders and Products include
  real initial inventory in SSR HTML; Overview shows a real product count only.
  Root redirects to Orders/Login; the locale proof and artificial delay are removed.
- Per-request Vuex inventory with explicit snapshot hydration. Only allowlisted
  public render fields enter state. Exact USD/UAH decimal strings and warranty
  calendar dates remain unchanged; products render their actual owning order.
- Framework-independent inventory controller clears data before loading, on empty
  responses, on failed/malformed responses and on session invalidation. Abort and
  revision guards discard old navigation/logout responses. Inventory 401 invalidates
  the session; 503 shows a safe retry state without logging out. Initial SSR data
  failure returns 503 without stale rows or internal diagnostics.
- Client navigation and browser wake refetch inventory. Lifecycle listeners are
  browser-only and removed on disposal. Initial hydration reuses SSR state.
- The actual Vuex plugin is tested across server snapshot, fresh client hydration
  and a further anonymous request. Unit coverage includes request isolation,
  allowlisting, exact values, stale responses, empty/error/401 paths and disposal.
- The replacement SSR smoke compares API data with 30 mixed authenticated/anonymous
  concurrent requests across all three protected routes. It verifies read-only SSR,
  ownership, prices, calendar dates, no JWT serialization and private/no-store HTML.
- Expanded real Chromium coverage passes direct visits/reloads, client navigation,
  active links, explicit hydrated state, 390px disclosure/no horizontal overflow,
  empty inventory and focus refresh, API failure/retry, safe SSR outage, inventory
  401 and logout while a data request is held. Original session scenarios still pass;
  no browser runtime/hydration errors were recorded.
- Independent review identified focus interrupting a pending route load and missing
  trailing-slash/mixed-case resource resolution. Fixed by respecting the destination
  resource on wake and normalizing paths. Held-request race and all three route
  URL variants now have Chromium regressions. Follow-up confirmed the original
  focus/slash defects closed; the later case-normalization note was also fixed/tested.

### Commands and outcomes

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (47 tests / ten
  files), `pnpm build`: passed. Existing css.devSourcemap deprecation remains.
- `pnpm test:session` script passed against a random isolated PostgreSQL schema and
  ephemeral production server, with TEST_DATABASE_URL supplied only in child env.
  The initial plain command correctly refused to run without that explicit URL.
  Intermediate browser test fixes addressed waiting for hydration and bringing the
  tab to the foreground before testing browser wake; final expanded run passed.
  Test processes/schemas were cleaned up; destructive checks never used normal data.
- Docker Desktop was initially stopped, then started. `docker compose up --build -d`
  passed, including frozen-lockfile installs. The existing normal volume had no
  inventory/auth tables: explicit container `migrate` applied two migrations and
  `seed` initialized the baseline. No reset or volume deletion was performed.
- `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets`: passed against the local
  production container. The SSR smoke uses a separate demo login and revokes only
  its own session; it does not reset/delete inventory.
- No runtime dependency or lockfile changes. Backend domain/API behavior is unchanged;
  `test:db`/`test:api` were not rerun for this frontend-only task.
- `git diff --check`: passed. Node 26.15.0 / pnpm 12.29.0 verified.

### Remaining boundaries

- RU/EN/UK, preference persistence, locale initialization, browser-local clock and
  complete shell interaction/transition states remain Task 4.3. Current UI is Russian.
- Read-only inventory is a proof, not the final Stage 5 tables/details/filter/delete
  UI. Chart/map/reset and active-tab counting remain in their later stages.
- Chromium-only local evidence; no Firefox/WebKit, deployed TLS, public deployment
  or screenshot-perfect final inventory layout is claimed.

## Task 4.1

Status: Completed locally (2026-12-18). At this completion point, Tasks 4.2–4.3
had not started. The task plan was committed/pushed as `62cdaca` before this work.
These checks were newly performed, not inferred from Stage 3 evidence below.

### Implemented and verified

- Minimal /login and protected /orders routes with request-isolated public session
  Vuex state and explicit hydration. SSR uses the existing server API validator;
  anonymous visits redirect without protected content, and known-authenticated
  login visits navigate to Orders. Session-dependent HTML is private/no-store.
- Accessible native login form with visible labels, required fields, username and
  current-password autofill, pending/duplicate-submit protection, keyed Russian
  messages, validation after interaction and focused safe error summary. Passwords
  are cleared after completion/unmount; no JWT enters client state or Web Storage.
- Origin/custom-header mutation protocol reused. Same-origin Web Locks serialize
  first login and check current session inside the lock. Two cookieless tabs plus
  duplicate DOM form submissions produce exactly one login POST/active session;
  both tabs reach Orders without orphaned sessions.
- Explicit logout/expiry synchronization, stale-response revisions, public-state
  clearing and lifecycle cleanup hooks. Two tabs return to login after logout or
  expiry; another browser stays authenticated. Delayed notices revalidate rather
  than revoking a newer cookie. No socket client/counter introduced.
- BroadcastChannel and transient, non-sensitive storage notices with deduplication.
  Chromium checks passed with BroadcastChannel disabled (storage-event fallback),
  then both channels/storage blocked (poll fallback). Focus/visibility/pageshow and
  periodic repair recheck server authority; no auth data is persisted.
- Missing Web Locks blocks login without POST. Explicit SecurityError denial of
  an available lock API still permits logout, while another login remains blocked.
  Unit regression confirms a wait timeout never bypasses an occupied lock.
- LOGIN_SESSION_CHANGED recovery rechecks session, clears stale context and asks
  for explicit retry rather than looping. Network/503 failures retain previously
  validated metadata; initial unknown SSR failure returns safe 503, no protected
  HTML and no false login redirect. Retry restores the known-good state.
- Explicit request abort/deadline with lifetime cancellation and bounded lock wait.
  Independent review found ofetch 1.5.1 ignored timeout with an external signal and
  that an API SecurityError blocked logout. Fixed both; follow-up review closed them.
  Real Chromium held a request past eight seconds: safe error, pending reset and
  no held mutation Web Lock. Unit checks also bound a transport ignoring abort.
- Twelve concurrent authenticated/anonymous SSR requests stayed isolated and did
  not serialize JWTs. Browser checks reported no runtime/hydration errors. Existing
  public locale proof was moved to pages/index.vue, not removed without replacement;
  its 15-request isolation smoke still passes until Task 4.2 adapts it.
- Vue component/controller/browser-driver tests cover field sanitization, 401 vs
  503, stale in-flight responses after logout, deduplication, timers, subscriptions,
  cancellation and event/channel cleanup. Modern Web Guidance informed native form
  semantics, password autofill and interaction-time validation.

### Commands and outcomes

- Before changes: `pnpm test` passed the existing 19 tests.
- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (40 tests / eight
  files), `pnpm build`: passed after implementation.
- `pnpm exec playwright install chromium`: installed the browser used by the new
  `pnpm test:session` command. Full isolated Chromium check passed, including the
  two review regressions. Uses explicit local TEST_DATABASE_URL, random forced
  schema/current_schema assertion, ephemeral loopback server/secret, then cleanup.
- `pnpm test:db`, `pnpm test:api`: passed again on isolated PostgreSQL schemas.
  No destructive check targeted normal inventory or a public demo database.
- `docker compose up --build -d`: rebuilt current production application successfully
  with frozen-lockfile installs. `pnpm test:ssr`, `pnpm test:socket`,
  `pnpm test:secrets`: passed against production port 3000. Compose left running.
- `git diff --check`: passed. Node 26.15.0 and pnpm 12.29.0 verified. Only test
  tooling dependencies added; Vuex patch and existing runtime versions preserved.

### Remaining boundaries

- Stage 4 is not complete. Full authenticated layout/navigation, Products/Overview
  pages and inventory SSR are Task 4.2; RU/EN/UK and preference/clock/shell polish
  are Task 4.3. /orders currently proves session protection, not inventory display.
- New login requires a secure context and Web Locks. Poll-based notification fallback
  may be delayed by background-tab throttling; server revocation remains immediate.
- Chromium-only local browser evidence; no Firefox/WebKit, deployed TLS or hosting
  verification claimed. Login requires JavaScript for the JSON/header API protocol.
- Normal DB migration/seed remains explicit and was not performed by tests. The
  existing volume and inventory were not deleted or reset.
- Existing css.devSourcemap warning and exact-value secret scan limits remain.

## Stage 3

Status: Completed locally (2026-12-17). Stage 2 was committed/pushed as `e50a3ac`
before this work. Stage 3 results below were newly verified; no deployment claim.

### Implemented and verified

- Public demo credentials documented separately in `docs/api.md`; salted scrypt
  verification with timing-safe comparison. Input sizes, concurrent hashes and
  demo-wide login attempts are bounded. Unit checks cover credentials and limits.
- JOSE HS256 JWT in a host-only HttpOnly cookie, exactly eight hours without renewal.
  Required issuer/audience/subject/type/session UUID/timestamps are validated.
  Unit checks reject bad signature/algorithm/type/claims and the exact expiry boundary.
- Cookie Path=/, SameSite=Lax, matching expiry/Max-Age; Secure for HTTPS APP_ORIGIN,
  omitted on local HTTP. API success JSON never returns a JWT. HTTPS-origin flags
  were tested through the internal HTTP listener, modelling TLS termination;
  this is not a real deployed browser/TLS test.
- Migration 002 adds persistent session families. Every protected API/socket
  authentication requires a non-retired unexpired PostgreSQL session row as well
  as a valid JWT. Reset never modifies authentication sessions.
- Concurrent rotation of the same cookie yields one 200 and one 409 without
  Set-Cookie on the loser. An independent review identified the original orphan
  session risk; atomic consumption and family locking fixed it. Retaining retired
  IDs also lets logout already carrying the old cookie revoke its replacement.
  Regression verifies no orphan active session, old/replacement token rejection,
  both old/new socket disconnection and continued access for browser B. Follow-up
  review found no remaining issue in the corrected family revocation path.
- Strict exact Origin/custom-header checks for login/logout/deletion/reset, plus
  cross-site Fetch Metadata rejection. Bounded JSON body parser checks chunked
  bytes too. Missing/foreign Origin or missing custom header is rejected without
  mutation; no permissive CORS is enabled.
- Protected order list/detail/delete, product list/type filter/current counts,
  confirmed reset and current-session/logout routes. Invalid IDs/filters/bodies
  yield explicit safe codes; stale deletion returns ORDER_NOT_FOUND/404.
- Order detail has a repeatable-read snapshot. Responses retain exact monetary
  strings, calendar warranties, ownership and related order titles. Type counts
  come from current inventory, not static fixtures.
- API errors are safe status/code JSON envelopes without raw driver/token details.
  Forced database failure during reset returns redacted 503 and preserves the
  previous complete inventory. Direct safe error responses retain private/no-store
  on 404 too (Nuxt's thrown-404 renderer otherwise overwrote the cache header).
- Socket handshake validates Origin and cookie. Two sockets from browser A
  disconnect on logout while browser B remains authorized. An already-connected
  short-remaining-lifetime token disconnects at expiry and then fails HTTP/socket
  authorization. Restart preserves browser B authorization and A revocation.
- Runtime and Nitro share one lazy infrastructure pool (not user state). Final
  Docker image built and packaged migration/seed commands ran against a separate
  temporary database. Authenticated Docker HTTP/WebSocket, cascade/delete, reset
  and logout passed. Container graceful stop after pool use exited 0.
- Temporary test schemas/databases/Compose override were removed. Standard Compose
  was restored and left running; normal inventory DB and existing volume were not
  mutated/deleted. Explicit normal-database setup remains an operator command.

### Commands and outcomes

- `pnpm lint`, `pnpm format:check`, `pnpm typecheck`, `pnpm test` (19 tests in four
  files), `pnpm build`: passed after implementation.
- `pnpm test:db`: Stage 2 domain integrity/money/rollback/concurrency checks pass
  with both migrations present. A hostile URL search_path=public is overridden.
- `pnpm test:api`: complete isolated production smoke passed, including concurrency,
  reset rollback, safe errors, cookies, logout, expiry and restart checks above.
  Uses explicit local TEST_DATABASE_URL, random forced schema, schema assertion,
  generated ephemeral JWT secret and loopback port; never the public demo.
- `docker compose up --build -d`: final image build/start passed; frozen-lockfile
  production/build installs passed. Packaged migrate/seed and actual authenticated
  requests verified with a temporary database override, then normal config restored.
- `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets`: passed on production port 3000. Socket command now proves WebSocket upgrade followed by rejection of missing
  credentials; positive auth/expiry/logout are in test:api and Docker verification.
- `git diff --check`: passed. No secrets printed or committed, no volume deletion.

### Remaining boundaries

- Login/application UI, authenticated page SSR, explicit cross-tab UI propagation
  and initial cookieless-login coordination are Stage 4. Server cannot identify
  a shared browser before it has cookies. Initial login must be serialized by
  the future UI; cookie-context rotation/logout is already server-serialized.
- Active-tab counting remains Stage 6; sockets emit authenticated foundation:ready.
- Ordinary startup never migrates/seeds. Normal local DB was not initialized by
  tests. Follow explicit README setup before using local inventory API.
- Real browser/deployed HTTPS cookie behavior and Neon/Render deployment remain
  unverified. Existing css.devSourcemap warning and exact-value secret-scan limits
  remain. Current public proof screen exposes no inventory/session data.

## Stage 2

Status: Completed locally (2026-12-17). This is new verification, not inherited
Stage 1 evidence. No public deployment is claimed.

### Implemented and verified

- Server-only lazy `pg` pool; importing database code and health/build execution
  do not establish connections. Pool closes through Nitro/process lifecycle hooks.
- Required order FK and atomic cascading product deletion. Reference fields map
  to the JSON domain structure with membership determined by `product.order`.
- Ordered SQL migration with checksum records and transactional advisory locking.
  Concurrent migration calls apply the schema once; repeats are no-ops and a
  tampered checksum is rejected. Cross-platform checksums normalize CRLF to LF.
- One baseline supplies initial seed and future authenticated reset: six orders,
  twenty products, three types, long titles, varied warranty dates, fractional
  prices and exactly one empty order. All photos use the bundled SVG placeholder.
  The shared fallback-source helper is tested, including stopping retries when
  the placeholder fails; actual UI event wiring remains in the UI stage.
- Concurrent seed calls initialize once. Repeated seed, including after deletion
  of all orders, leaves mutations unchanged. Nonempty unmarked inventory is refused.
- USD/UAH stored independently as bigint minor units. Exact numeric totals include
  a tested sum above bigint range (`368934881474191032.28` USD), without Number
  conversion. JSON prices/totals are decimal strings; the empty order has zero
  products and `0.00` totals for both currencies.
- Creation instants retain their UTC ISO value and warranties retain their exact
  calendar date with database timezone set to Pacific/Honolulu.
- Rejected invalid ownership/null FK, negative prices, inverted warranty boundaries
  and unsupported default currency. Deletion removes only the owned products.
- Failed deletion transaction restores products. A forced error during reset after
  delete/partial insert restores the previous complete inventory.
- Reset waits behind an uncommitted delete; concurrent readers see committed old
  inventory. Reset/delete races yield complete serial results, not partial seeds.
- Integration tests use random schemas and remove only their own schema. A review
  identified that URL `options` could override Pool search_path; fixed by overriding
  options in the URL and asserting current_schema before migrations/after reconnect.
  Adversarial verification on a separate temporary database passed with URL
  search_path=public: sentinel unchanged, only one public table (sentinel), zero
  leftover Stage 2 schemas. Follow-up independent review closed the finding.
- Final production Docker image includes working explicit migration/seed commands.
  On a separate temporary database, seeded 6/20, deleted order 1, ran Compose
  down/up without `-v`: retained 5 orders/16 products. Seed then reported already
  initialized and left data unchanged. Temporary databases were dropped; normal
  application inventory and the existing named volume were not modified/deleted.
- Application container graceful stop exited 0. Compose is left running locally.

### Commands and outcomes

- Before implementation: `pnpm lint`, `pnpm typecheck`, `pnpm test` passed
  (12 foundation tests).
- After implementation: `pnpm lint`, `pnpm format:check`, `pnpm typecheck`,
  `pnpm test` (15 tests / 3 files), `pnpm build` passed.
- `pnpm test:db` / `node scripts/check-database.mjs`, with an explicitly supplied
  local test URL: passed the isolated integration checks above.
- `docker compose up --build -d`: final production build/start passed.
- `docker compose exec app node scripts/database.mjs migrate` and `seed`:
  executed successfully using a temporary database URL supplied inside the process
  without logging credentials; repeated seed was a no-op.
- `docker compose restart app`, `docker compose down`, `docker compose up -d`:
  persistence verified against isolated data. No volume deletion flags used.
- `pnpm test:ssr`, `pnpm test:socket`, `pnpm test:secrets`: passed on production
  port 3000; also passed with PostgreSQL stopped, confirming foundation/health
  independence. The database was then restarted.
- `git diff --check`: passed. Node 26.15.0 and pnpm 12.29.0 verified locally;
  PostgreSQL 17.12 used in Compose. Frozen-lockfile installs passed in Docker.

### Remaining boundaries

- Normal inventory database setup remains explicit; it was not automatically
  migrated/seeded as part of verification.
- Authentication, REST inventory routes, reset confirmation and UI are Stage 3+
  work; no unprotected domain route/reset CLI was added.
- Actual Neon/Render deployment and remote TLS behavior remain unverified.
- Existing css.devSourcemap deprecation warning remains; build succeeds.
- Foundation proof screen/socket behavior and the limited exact-value secret scan
  remain as described in Stage 1; no browser UI tests are claimed for Stage 2.

## Stage 1

The following is historical evidence recorded before Stage 2. Current foundation
rechecks are listed in Stage 2 above.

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
