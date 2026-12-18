# Stage 2 — Database, domain model and demonstration dataset

Status: Completed locally. See [acceptance.md](../acceptance.md#stage-2) and
[ADR 0003](../adr/0003-inventory-storage-and-reset.md). No inventory UI or API was
added; the shared image fallback primitive will be wired during the UI stage.

## Work

- Model orders and products using the supplied `app.js` fields as a reference.
  Correct its invalid syntax and all-products getters rather than copying them.
- Represent product ownership with one required order foreign key and cascading
  deletion. Keep database access in a small server-only module.
- Store USD and UAH independently using exact values, such as integer minor
  units, and define a JSON representation that does not lose precision.
- Define date semantics explicitly: distinguish calendar dates from instants,
  choose a consistent seed format and avoid parsing ambiguous date strings.
- Add ordered migrations and explicit migration/seed commands.
- Prepare six orders and twenty products across three types, including one empty
  order, long titles, varied warranty dates and fractional prices.
- Supply local demo images or safe placeholders with an image-error fallback.
- Create one reusable seed dataset for initial setup and authenticated reset.
  Seed fresh databases without restoring deleted data on every application start.
- Define atomic reset behavior that cannot interleave partial seed changes with
  order deletion. Use a transaction and suitable locking where necessary.
- Configure PostgreSQL connection lifecycle and shutdown behavior.

## Ready when

- A fresh database migrates and seeds reproducibly; an already initialized
  database is not overwritten by ordinary startup.
- Each product belongs to exactly one order; an empty order has zero totals.
- Independent currency totals are exact, and cascade/reset operations preserve
  integrity.
- Application restarts preserve database mutations through the Compose volume.

[Back to plan index](index.md).
