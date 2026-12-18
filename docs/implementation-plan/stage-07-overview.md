# Stage 7 — Overview, chart, map and demo reset

## Work

- Add the protected Overview screen and a product-count chart grouped by type.
- Load chart and map libraries dynamically only when their components are needed.
  Keep browser-only rendering limited to those widgets; do not disable app SSR.
- Display a chart empty state and a textual count summary.
- Add a map with one fictional demonstration warehouse, a clear test-data label
  and a text location fallback. Use a public demonstration point, not a private
  address. Do not add geolocation, routing or additional warehouse management.
- Verify the selected tile provider's free usage terms, attribution and request
  requirements. If OSM tiles are selected, follow the tile usage policy and avoid
  prefetching or offline downloading.
- Handle map/library/network failures locally without breaking the page.
- Add Restore demo data with confirmation explaining the shared database impact.
- Refresh the initiating tab after reset and reconcile any invalid selection or
  filter. Other tabs refresh according to the agreed behavior.

## Ready when

- Chart values match current inventory, including after deletion and reset.
- Map and chart code are deferred from unrelated routes in the production build.
- The map displays a marked demo location with required attribution.
- Reset restores the exact baseline dataset and cannot leave partially seeded data.

[Back to plan index](index.md).
