# User-requested refinements before Stage 10

Status: Tasks A/B are verified and merged as `c69cc95` (PR #22) / `79c33ee`
(PR #23). Task D is verified and merged as `dbdd503` (PR #24). Task E is
verified and merged as `40359e9` (PR #25). Task F is verified and merged as
`d938eda` (PR #26). The user subsequently requested string serial identifiers;
that bounded follow-up is verified and merged as `d142baf` (PR #27).
Requirements were merged in PR #21. Task C is canceled by explicit user decision:
leave the chart transition as is, without investigation or a fix. Stage 10 has
not started and is the next planned task; request its implementation separately.

The user's latest eight-item list supersedes the earlier three-item message.
Keep the original numbering for follow-up discussions. These changes extend the
previous exclusions only where explicitly requested; see [scope](../scope.md).

## 1. Remove the Products scrolling hint

- Remove the visible text above the Products table explaining that it can be
  scrolled, including the keyboard-scrolling instructions in that visible hint.
- Keep the actual filtered/total count, such as “Показано 20 из 20 продуктов”.
- Preserve horizontal scrolling and keyboard access; removing explanatory copy
  must not remove the table's functionality or accessible name.

## 2. Reduce Orders and Products vertical spacing

- User clarification: reduce the vertical gap **below the page heading, before
  the content underneath**, on both Orders (“Приходы”) and Products (“Продукты”).
- The target gap is now identified; choose the smaller spacing during visual
  implementation/verification. Do not alter the heading's top offset, sidebar,
  horizontal gaps or overall layout as part of this request.
- Check the resulting heading/content spacing on desktop and narrow screens.

## 3. Delete an individual product

- Allow a single product to be deleted independently, not only through deletion
  of its parent order.
- Deleting a product must not delete its parent order or unrelated products.
  Reconcile the product list, parent order's details/count/independent currency
  totals and Overview data using the existing refresh/mutation rules.
- Confirmed UX: a trash action both in the Products table and inside opened
  order details, with confirmation before deletion. Deleting the last product
  leaves its order present and empty. No bulk deletion/general editing implied.

## 4. Link a product to its order

- Make the related-order (“Приход”) field in each Products row a real link.
- Following it opens Orders and opens the corresponding order's details, not
  merely the unselected Orders list.
- User requested query-based selection so an opened order can be shared by URL.
  Use `/orders?order=<id>` as the proposed concrete URL contract. Products links
  must use that same contract rather than a separate in-memory-only selection.
- Keep the address in sync when opening/switching/closing details; a reload,
  pasted link and browser Back/Forward must recover the addressed selection.
  Closing removes the order-selection parameter, not unrelated query parameters.
- Preserve native link/keyboard behavior, authenticated access, SSR/navigation
  safeguards and existing missing-order recovery. The URL contains an order ID,
  never session credentials or a copy of the order data.
- User accepted post-login return to the shared selected order, provided the
  implementation remains straightforward. Keep this narrowly scoped to a
  validated internal Orders destination and order ID; normal login still opens
  plain Orders when no valid selection intent exists. Never redirect to arbitrary
  external URLs or weaken authentication. If this needs broad auth restructuring,
  report that and revisit the conditional addition before expanding the work.

## 5. Investigate the Overview chart during navigation

**Canceled by user decision.** Leave the current behavior unchanged; the original
request below is retained for context, not as pending work or a Stage 10 blocker.

- User-observed defect: when leaving Overview for Products, the chart appears to
  stutter, as though it rerenders several times rapidly.
- Reproduce the exact Overview → Products transition before diagnosing the cause.
  Repeated rerenders are a symptom description, not an established root cause.
- Remove the visible glitch without regressing smooth outgoing presentation,
  chart lazy loading, reduced-motion behavior or resource cleanup.

## 6. Add a product to the currently opened order

- Add an “Добавить продукт” action in the opened order's details.
- Confirmed interaction: a modal form creates a product belonging to the opened
  order, which is already selected and not reassigned in the form.
- Confirmed fields: title, type, serial number, new/used condition, warranty start
  and end, and two independent prices in USD and UAH. Type is chosen only from
  existing types, with no new-type creation. No file uploads; use the standard
  product placeholder.
- Confirmed: all listed product fields are required. Title and serial number are
  entered manually; type is selected from the existing choices. Condition defaults
  to New. Prices and warranty dates start empty and must be filled in; zero prices
  are allowed, negative prices are rejected. Preserve exact independent prices
  and existing calendar warranty validation.
- After successful creation, stay in the current order with its product list
  refreshed. No order reassignment or general product editing was requested.
- Successful creation must refresh the relevant list, order details/totals and
  Overview consistently without changing the original demo-reset baseline.

## 7. Add an order

- Add a plus button beside the Orders page heading (“Приходы”).
- Confirmed interaction: a modal form with required title and optional description.
  The ID is generated automatically. The date defaults to the current date and
  can be selected manually. Confirmed: **calendar day only**, no time picker;
  preserve that selected day when mapping it to existing UTC date semantics.
  No general editing workflow is implied.
- After successful creation, immediately open the new order, using the same
  query-based selection as item 4. It must support the product-addition workflow.

## 8. Product new/used flag

- User clarification: visibly show “Новый” versus “Б/У” for **every product on
  every product-displaying page**, including the Products table and products in
  opened order details. The currently missing display is the confirmed problem.
- PostgreSQL already has `products.is_new`; reuse the existing domain meaning
  rather than adding a duplicate status field.
- Visible status for existing products is confirmed; this is not just a new-form
  checkbox or a filter. Choose an accessible status presentation during UI work.
- The add-product form includes a new/used condition input, confirmed to default
  to **New**. Editing an existing product's flag has not been requested/
  confirmed and would need an explicit write decision; no general product editing.

## Suggested task boundaries and dependencies

- **A — Presentation (verified and merged, PR #22):** items 1–2
  and confirmed item 8 status visibility. Removed the scrolling hint while keeping
  counts and the named keyboard-scrollable region; reduced both heading bottom
  margins from 3rem to 1.5rem. Shared localized text badges show the existing
  numeric `isNew` flag in Products and opened-order contents. No flag editing.
  See [acceptance evidence](../acceptance.md#pre-stage-10-task-a-presentation).
- **B — Related-order navigation (verified and merged, PR #23):**
  item 4. Native Products links, URL-driven selection/history/SSR, invalid/missing
  recovery and scalar-ID-only post-login return are implemented. Same-page
  selection reuses ready list data; normal page/wake refresh remains. See
  [evidence](../acceptance.md#pre-stage-10-task-b-related-order-navigation) and
  [ADR 0010](../adr/0010-query-based-order-selection.md).
- **C — Chart transition bug (canceled by user decision):** item 5.
  Leave the current behavior as is; no investigation or fix is planned. This is
  not an implemented fix and does not block Stage 10.
- **D — Individual deletion (verified and merged, PR #24):** item 3.
  Protected product GET/DELETE, parent-preserving transaction/exact totals, shared
  confirmation in both product views, reconciliation and late/uncertain result
  handling are implemented. See [evidence](../acceptance.md#pre-stage-10-task-d-individual-product-deletion).
- **E — Order creation (verified and merged, PR #25):** item 7. Protected POST, strict
  title/optional description/calendar-day validation, sequence-generated IDs and
  empty transactional summaries; localized native plus-button/form workflow opens
  the acknowledged order with B's selected-order URL. Duplicate/stale intent guards
  and GET-only uncertain recovery preserve the reset baseline and refresh rules.
  See [acceptance evidence](../acceptance.md#pre-stage-10-task-e-order-creation).
- **F — Product creation and condition input (verified and merged, PR #26):** items 6/8.
  Protected parent-scoped POST, generated product IDs, exact independent prices,
  validated warranty days and a native localized form with New default. The
  authoritative returned contents/count/totals update the opened order without
  changing its selected URL. Late/duplicate and uncertain-result guards preserve
  confirmed data across failed reads. Existing status visibility belongs to A.
  See [acceptance evidence](../acceptance.md#pre-stage-10-task-f-product-creation).
- **String serial follow-up (verified and merged, PR #27, `d142baf`):**
  migrate stored numeric serials to text without data loss, require string input/
  output through API/types/form and preserve letters, hyphens, leading zeroes and
  long numeric identifiers. Retain existing creation/refresh/security contracts;
  no general editing or chart C work. See [acceptance evidence](../acceptance.md#string-serial-identifiers-follow-up).

A–C are independent of the new write features. D–F's basic UX/fields/defaults are
agreed; B includes the bounded post-login return, and E reuses B's URL contract.
This is a suggested dependency-aware split, not approval to start work or a rigid
schedule. No duration estimates are assigned.

For each implemented task, follow the existing quality gates and update actual
acceptance evidence. New authenticated mutations must preserve the architecture,
security, exact money/date semantics and data-refresh invariants in [scope](../scope.md).
Do not run destructive checks on the public demo without a new explicit exception.

## Stage 10 boundary

Resolve these requested follow-ups and their verification/publication before the
final README/clean-start submission gate, unless the user explicitly defers an
item. Historical Stages 1–9 acceptance remains evidence of the previous scope,
not proof that the newly requested features exist. Stage 10 must document only
features actually implemented and verified. A/B/D/E/F and the string-serial
follow-up are merged; the user's cancellation of C removes that remaining
follow-up blocker. Stage 10 is next, not yet started.

[Back to plan index](index.md).
