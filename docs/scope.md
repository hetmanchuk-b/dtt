# Scope

## Agreed target

Implement all mandatory requirements and all Junior+ additions from the supplied
assignment, transcribed from `JavaScript _ VueJS.pdf` into
[original-assignment.md](original-assignment.md). The PDF was removed after
transcription. Middle and Middle+ additions are outside the agreed scope.

The user confirmed the final product scope. Follow the dependency-based
[implementation plan](implementation-plan/index.md), which deliberately contains no
calendar schedule, duration estimates or deadline-based prioritization.

## Deadline

- Submission deadline: December 24, 2026. Exact submission time is unspecified.
- Reserve time before submission for deployed-app verification and a clean startup
  following the README.

## Hosting budget

- Hosting must be strictly free; no paid plans are authorized.
- Deploy the application on Render Free and the database on Neon Free PostgreSQL.
- This supersedes the earlier SQLite choice because free hosting without a
  persistent disk would lose local database changes.
- Use an external free monitoring service to send periodic HTTP requests to Render
  to reduce idle shutdowns. UptimeRobot Free supports five-minute HTTP checks.
- Provide a public, lightweight health endpoint for monitoring, without database
  queries, authentication or Socket.io connections. Monitoring does not count as
  an active application tab and must not continuously wake Neon compute.
- Monitoring is configured for the public health URL; observed setup evidence is
  in [acceptance.md](acceptance.md#task-93-monitoring-and-head-health-compatibility).
  It does not guarantee uninterrupted availability or remove hosting usage limits.
- Official documentation checked on December 17, 2026: Render Free has no
  persistent disk and loses local SQLite changes on restarts, redeploys and
  idle shutdowns. Koyeb Free cannot attach persistent volumes either.
- Sources: https://render.com/docs/free and
  https://www.koyeb.com/docs/reference/instances.
- Hosting sources: https://render.com/docs/docker,
  https://render.com/docs/websocket and https://neon.com/docs/introduction/plans.
- Monitoring source: https://uptimerobot.com/free-uptime-monitoring/.

## Mandatory requirements

- Vue 3, Vuex, component-based UI and route navigation.
- CSS architecture (BEM or isolation) and Bootstrap.
- Linters, formatters, modern JavaScript and REST.
- Orders and Products screens structured according to the supplied screenshots.
- Route and component transition animations.
- Live date and time in the top menu.
- A live application session/tab counter using Socket.io.
- Order details displayed beside the order list, with a close action.
- Order title, product count, creation date in two formats and totals in USD/UAH.
- Order deletion with a confirmation dialog.
- Product list with a product-type filter, title, type, warranty dates,
  currency prices and related order title.
- Git repository with an understandable README covering dependencies, startup
  and implemented features.
- Docker packaging with the required environment and dependencies.
- A publicly deployed application.
- Verification of a clean startup using the README.

## Junior+ additions

- TypeScript.
- SSR with Nuxt.
- Unit tests.
- Internationalization (i18n).
- JWT.
- Web Storage.
- Lazy loading.
- Charts.
- Maps.

## Authentication

- Provide a login screen and a preconfigured demonstration account.
- Require authentication to access Orders and Products.
- Validate JWTs on the server for protected API requests.
- Registration, password recovery and user roles are outside scope.
- Store the JWT in an HttpOnly cookie and validate it during authenticated SSR
  and protected API requests.
- JWT validity is eight hours, with no automatic renewal or refresh-token flow.
- Expiration requires a new login.
- Logout clears the shared browser cookie and ends authenticated access and
  Socket.io connections in all tabs of that browser. Other browsers remain
  authenticated. Cross-tab logout propagation must be implemented explicitly.
- Expired JWTs must no longer authorize Socket.io connections or count as active
  tabs, including connections established before expiration.
- Use secure cookie settings appropriate for HTTPS deployment and local
  development; protect cookie-authenticated mutations against cross-site requests.

## Implementation details to resolve

The map provider, demonstration marker location, SSR locale initialization,
library versions and precise test tooling will be selected during implementation
within the agreed scope. These are not additional product features.

## Persistence

- Use PostgreSQL locally and in deployment; the initial SQLite decision is
  superseded by the free-hosting requirements.
- Use Docker Compose locally with a persistent PostgreSQL volume.
- Use Neon Free for deployed database persistence.
- Use transactions and foreign keys to maintain order/product integrity.

## Internationalization

- Support Russian, English and Ukrainian.
- Translate interface text and error messages, and localize date formatting.
- Keep product and order titles unchanged as domain data.
- Persist the selected language in Web Storage.
- Use Russian on the first visit, then the user's saved language.
- Implement SSR locale initialization without sharing state between requests.

## Default navigation and clock

- Navigate to Orders after a successful login by default. The
  [pre-Stage-10 follow-up](implementation-plan/pre-stage-10-refinements.md#4-link-a-product-to-its-order)
  adds returning to a shared selected-order query after login: accept only a
  validated scalar order ID for an internal Orders destination, never an arbitrary
  external redirect. Task B is merged in PR #23; hosted verification remains
  separate. Explicit UI logout opens plain login.
- Display the browser's local time using a 24-hour clock.

## Active tab counter

- Count authenticated application tabs with active Socket.io connections globally
  across browsers.
- Each tab counts separately, including multiple tabs in the same browser.
- Background tabs count while their connections remain active.
- The login page does not count.
- Update the count as connections join or leave; disconnect detection may take
  the Socket.io heartbeat timeout.
- Handle reconnects without duplicate tab counts and reject expired credentials.

## Functional boundaries

- Implement the explicitly requested Orders and Products behavior and the agreed
  Overview page.
- The user explicitly expanded the pre-Stage-10 scope to include order creation,
  product creation within an opened order and individual product deletion, plus
  related-order links, presentation/transition refinements and a new/used flag.
  The eight requests and unresolved UX details are recorded in the
  [pre-Stage-10 follow-up plan](implementation-plan/pre-stage-10-refinements.md).
  Recording them does not mean they are implemented or authorize starting them.
- General order/product editing, global search and the specification filter remain
  excluded. Whether existing products' new/used flags can be changed is still to
  be clarified; do not infer a general editing workflow from the requested flag.
- Do not implement Groups, Users or Settings pages.
- Omit controls for excluded features rather than presenting inert buttons.
- Preserve the structure of the main screenshot layouts while documenting these
  deliberate differences in the README.

## Data refresh across tabs

- After a successful mutation, update the initiating tab immediately.
- Refetch relevant data when returning to a tab and navigating between pages.
- Do not broadcast domain-data changes through Socket.io; its agreed role is
  the active tab counter.
- Handle stale-data API responses gracefully, including an order already deleted
  by another tab.

## Responsive layout

- Keep the desktop layout close to the supplied screenshots.
- Collapse the side navigation on narrow screens.
- Show order details below the list on narrow screens.
- Allow horizontal scrolling for the wide product table.
- Keep confirmation dialogs within the viewport width.
- Do not introduce a separate mobile visual design.

## Restore demonstration data

- Provide an authenticated Restore demo data action on the Overview page.
- Require confirmation explicitly warning that the shared database will be reset
  for every tab and user of the demonstration application.
- Restore the original order/product dataset atomically.
- Refresh the initiating tab after success; other tabs follow the agreed data
  refresh behavior.

## Currency prices and totals

- Store USD and UAH prices independently as supplied product data.
- Do not fetch exchange rates or convert between currencies.
- Calculate order totals separately for each currency.
- Use exact monetary storage and arithmetic, avoiding binary floating-point
  rounding errors.

## Demonstration dataset

- Provide six orders and twenty products distributed across three product types.
- Include long titles, varied warranty dates and fractional prices.
- Include one empty order, displaying zero products and zero totals.
- Preserve the example's domain field structure while correcting product
  membership to use `product.order`.
- Use the same baseline dataset for initial setup and Restore demo data.

## Overview page

- Add an authenticated Overview route alongside Orders and Products.
- Display a chart of product counts grouped by type, derived from current data.
- Display a map with one demonstration warehouse, clearly identified as test data.
- Keep the Orders and Products layouts aligned with the supplied screenshots.
- The demonstration warehouse location and map provider remain open.

## Order deletion

- Each product belongs to exactly one order, identified by `product.order`.
- Confirming order deletion deletes the order and all its products atomically.
- The confirmation dialog explicitly states how many products will be deleted.
- Canceling the dialog leaves data unchanged.
- Successful deletion updates Orders, Products and the Overview chart.

## Individual product deletion

- A trash action in Products and opened-order contents requires confirmation.
- Delete only the selected product; keep its parent, even after its last product
  is removed. Refresh the initiating list, parent count/independent totals and
  Overview through existing mutation/navigation/wake rules, not socket broadcasts.
- Treat stale missing products as recoverable. Uncertain mutation results offer
  read-only checking, never automatic deletion retries.
- Task D is verified and merged in PR #24. The chart stutter investigation (Task C)
  is explicitly deferred until after D/E/F.

## Order creation

- A plus beside Orders opens a modal form: required title, optional description,
  auto-generated ID and a required calendar date defaulting to the browser's
  current local day. A selected day maps to UTC midnight unchanged, with no time
  picker. Successful creation immediately opens the empty order using the existing
  selected-order query URL, with zero products and independent zero totals.
- Pending submission blocks duplicates. Uncertain results offer read-only current
  data loading, not automatic creation retry; a failed refresh after acknowledged
  success retains the known created row. No editing workflow is introduced.
- Task E is verified and merged in PR #25.

## Product creation within an order

- The opened-order action creates a product in that fixed parent through a modal.
  Required fields: title, existing type, text serial number, New/Used condition,
  warranty start/end, and independent USD/UAH prices. New is the default; dates and
  prices start empty. Zero is allowed; negative/excess-precision prices and warranty
  end before start are rejected. Preserve exact money and calendar-day semantics.
- Reuse existing domain types and standard placeholder. Serial numbers are required
  strings (1–255 UTF-16 units after trimming); preserve letters, hyphens, leading
  zeroes and long numeric identifiers without numerical conversion. Migrate existing
  stored numbers to equivalent text values without resetting/replacing data.
  No uploads, new types, parent reassignment or general editing. Success retains
  the selected URL and updates authoritative contents/count/totals immediately.
- Pending/unknown outcomes follow the creation guards/read-only recovery contract;
  failed follow-up reads retain acknowledged contents. Products/Overview and other
  tabs use normal navigation/wake refresh without domain socket broadcasts.
- Task F is verified and merged in PR #26. The separately requested string-serial
  follow-up is verified locally; acceptance/publication status is tracked in
  [HANDOFF.md](../HANDOFF.md).

## Source ambiguities

- The sample `app.js` exposes every product through each order's getter, while
  `product.order` associates a product with a particular order.
- The sample `app.js` is missing commas after `specification` fields.
- The counter is described both as active tabs and active browser sessions;
  the agreed interpretation is documented above.
- Screenshots show controls and fields beyond the explicitly described features;
  their scope is resolved in Functional boundaries above.
