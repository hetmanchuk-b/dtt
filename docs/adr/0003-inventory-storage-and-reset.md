# ADR 0003: Exact inventory values and transactional baseline

Status: Accepted

## Context

The reference contains invalid JavaScript and returns every product for every
order. The agreed dataset extends it to six orders and twenty products. PostgreSQL
must remain the source of truth, with reproducible setup that never restores
user deletions implicitly. A later authenticated action will restore the demo.

## Decision

- Use `pg` in `server/database/` only, with a lazy pool (maximum five clients,
  five-second connection timeout, thirty-second idle timeout). Importing the
  module, building, and health requests never establish a connection. Nitro close
  and process shutdown drain the pool; the runtime stops HTTP/Socket.io traffic.
- Use required `products.order_id REFERENCES orders(id) ON DELETE CASCADE`.
  The domain representation retains the reference's `product.order`, nested
  `guarantee`, `price` array, numeric `isNew`/`isDefault`, and other domain fields.
  Order membership is derived, never an all-products getter. Serial numbers need
  not be unique (the reference repeats them). IDs are positive explicit integers;
  creation/editing is outside scope.
- Store each currency independently in nonnegative `bigint` minor units (two
  decimal places). Store the preferred currency separately. PostgreSQL `SUM`
  produces exact `numeric`, including totals exceeding the bigint column limit.
  Convert to fixed-two-decimal **strings** for `price[].value` and order totals
  in JSON; never use floating-point conversions. Internal seed `minor` values
  are integer strings. Future clients must not sum prices with JavaScript Number.
- Order/product `date` means a creation instant (`timestamptz`). Seed with explicit
  UTC ISO 8601 strings (`2017-06-29T12:09:33Z`); interpret the reference's timezone-
  less examples as UTC for this baseline, not as historical timezone evidence.
  Serialize instants with `toISOString()`. Warranties are inclusive calendar dates
  (`date`, `YYYY-MM-DD`), with end >= start. Read them as SQL text, never local
  midnight Date objects. Future UI must format these without shifting their day.
- Commit numbered SQL migrations and record names/checksums in
  `schema_migrations`. Serialize runners with a transaction advisory lock; apply
  the pending batch atomically. Reject changed/missing/applied-out-of-order files.
  Normalize CRLF to LF for cross-platform checksums. No down migrations or implicit
  startup migrations: run the explicit migration command before seeding.
- Keep one versioned deterministic baseline in `server/database/baseline.mjs`.
  Initial seed and future reset invoke the same insert implementation. A persistent
  `demo_state` marker makes subsequent seeds no-ops, even if all orders were
  deliberately deleted. Without a marker, refuse to seed nonempty inventory.
- Seed/reset acquire `SHARE ROW EXCLUSIVE` table locks on orders, products and
  demo_state, in that order, before taking row locks. These conflict with all
  ordinary inventory writes (including direct SQL deletion), while ordinary
  readers see committed data. Reset deletes and reinserts inside one transaction;
  failures restore the previous inventory. Deletion runs transactionally and uses
  the FK cascade. Concurrent operations have a serial result; a deletion that
  runs after reset may delete the restored order. No partial reset is observable
  within a statement; future multi-query snapshot reads should use a transaction
  if they require a shared snapshot.
- All baseline photos use the bundled local SVG placeholder. The shared pure
  `productPhotoAfterError` helper supplies the future image-error source transition
  and stops retrying when the placeholder fails. Wiring it into actual images is
  deferred to the UI stage, not an excuse to build inventory UI in Stage 2.

## Consequences

No authentication, REST inventory endpoints or UI is added here. `resetDemo` is
only a server primitive, not a public route or reset command; Stage 3 must protect
it. Migration/seed files are shipped in the production container for explicit
operations. Ordinary startup never migrates or seeds. Compose's existing named
volume remains unchanged; `docker compose down` without `-v` retains all data.

Integration checks use an explicitly supplied local test URL and a random schema,
force its search_path even when the URL supplies conflicting options, verify the
schema before mutations and after reconnect, and remove only that schema.
