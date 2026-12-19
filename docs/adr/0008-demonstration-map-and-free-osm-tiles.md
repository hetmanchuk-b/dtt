# ADR 0008 — Browser-only demonstration map and free OSM tiles

Status: Accepted for Task 7.2 (2026-12-19).

## Context

The agreed Overview needs one fictional warehouse map, not warehouse management,
geolocation or directions. Hosting and dependencies must not require paid plans,
API billing or a card. Authenticated SSR and inventory/chart usability must not
depend on a third party. The map provider was deliberately left open in scope.

## Decision

- Pin **Leaflet 1.9.4**, the current stable npm `latest` release verified during
  implementation; exclude the 2.0.0-beta.6 prerelease. Use `@types/leaflet 1.9.21`.
  No framework wrapper is necessary. Import the renderer and Leaflet CSS only from
  the widget's mounted browser lifecycle, not from SSR or app-wide styles.
- Use the donation-funded **OpenStreetMap Standard raster tile service** at
  `https://tile.openstreetmap.org/{z}/{x}/{y}.png`, under its public usage policy.
  This small interactive demonstration requires no API key, account, payment card
  or billing plan. It is **best effort, capacity limited and blockable without
  notice**, not an unlimited free entitlement or SLA. If unavailable/denied, show
  the text location and explicit Retry; do not fall back to a paid provider.
- `app/inventory/warehouse.ts` is the single local configuration: **51.508,
  -0.128**, **Trafalgar Square, London, United Kingdom**, zoom 14. It is a public
  square chosen as a fictional warehouse point, not a claim about a real facility
  or a private/user address. Its readable location is provided in RU/EN/UK.
- Keep the location, coordinates and explicit fictional/test-data warning in SSR,
  outside the inventory's conditional state. Use one local CSS `divIcon` pin, not
  Leaflet's default image-path discovery or external marker files. The pin is a
  noninteractive labelled image; only the map and zoom controls receive focus.
- Show visible linked `© OpenStreetMap contributors` attribution. Use native
  browser image requests, browser User-Agent, anonymous CORS and
  `strict-origin-when-cross-origin` referrer policy. No app fetch wrapper, cookie,
  authorization header, token, proxy or secret goes to the tile service. Browser
  caching honours tile HTTP headers; do not override cache behaviour or send
  no-cache headers. No bulk look-ahead (`keepBuffer: 0`), offline download,
  pre-seeding, geocoding or background tile jobs.
- Requests expose the viewer's IP/browser identity and application origin to OSMF,
  not session credentials or user coordinates. OSMF terms/privacy and attribution
  rules apply; public HTTPS/proxy headers must be rechecked during deployment.
- Disable wheel zoom, touch dragging/pinch and animated map transitions. Page
  scrolling stays available; focused keyboard arrows/+/- and localized zoom
  controls remain usable, with Tab leaving normally. A map failure/timeout is
  local; destroy its instance/listeners and allow an explicit new attempt.
- Automated regressions mock tiles locally, including incidental Overview visits
  in existing session tests. A separately opted-in `MAP_REAL_PROVIDER=1` check
  uses one small real viewport without routing/cache bypass, panning, zooming or
  bulk requests. No periodic provider monitoring/load test is added.

## Consequences

There is no new backend endpoint, SSR browser API requirement or paid service.
The map is independent of inventory, chart and session state; its text fallback
remains useful when network/rendering fails. A provider change currently requires
editing the single local configuration and verifying the replacement policy; an
extra runtime provider settings system is not warranted for this demonstration.
Leaflet 1.9.4 leaves a native container scroll listener after `remove()`; explicitly
clear container DomEvents too, with browser teardown regression coverage.

## Official sources checked

- [Leaflet 1.9.4 release](https://github.com/Leaflet/Leaflet/releases/tag/v1.9.4)
  and npm `pnpm view leaflet version` / `dist-tags` (1.9.4 stable).
- [Leaflet reference](https://leafletjs.com/reference.html): map keyboard/scroll
  handlers, marker/divIcon, tile options, attribution, map removal.
- [OSMF raster Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/):
  exact HTTPS URL, visible attribution, browser UA/Referer, HTTP cache headers,
  no prefetch/offline/bulk use, limited capacity and no SLA.
- [OSMF Terms of Use](https://osmfoundation.org/wiki/Terms_of_Use).
- [OpenStreetMap copyright/licence](https://www.openstreetmap.org/copyright).
