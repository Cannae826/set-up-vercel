# Global Exposure Map — progress

Branch: `feature/delta-one-global-map` (not merged). Page: `/delta-one-3d` → Overview → **Global Map** tab (default).

## Done
- Overview now has three tabs: **Global Map** (default), **Relationship Network** (the original client types → products → benchmarks view, unchanged calculations; filters to the selected country when one is picked), **Risk Breakdown** (gross, net, β-delta, β-only VaR, P&L, share, clients, stressed credit by geography).
- D3 SVG world map (`public/delta-one-3d/page-map.js`): Natural Earth projection, zoom/pan, + / − / reset, region buttons (Global, North America, Europe, Asia Pacific, Latin America, Middle East & Africa), country hover tooltips and click selection, country detail panel, legend with units.
- Layers: geography (underlying market / client domicile / counterparty domicile), metric (gross, net, client count, concentration, stressed credit — credit only for counterparty domicile), product filter. Selections persist across tabs and pages (sessionStorage).
- Geographic data model (simulation assumptions) in `sim-data.js`: `CLIENT_DOMICILE`, `COUNTERPARTY_DOMICILE`, `MARKET_GEO`, `GEO_PLACES`. Multi-country benchmarks (Euro Stoxx 50, MSCI Europe, MSCI EM, MSCI World) are separate dashed-marker buckets, never split into countries. Engine helpers `geoOf`, `geoAggregate` in `engine.js`.
- Data/assets: `world.geo.json` (johan/world.geo.json, Natural Earth derived, public domain/Unlicense, coords rounded to 0.01°); `vendor/d3.min.js` (d3 7.9.0, ISC licence in `vendor/d3-LICENSE.txt`). Loaded only when the map tab opens. No paid services, no AI calls.
- Tests: `tests/delta-one-3d.test.mjs` +2 geography tests (all 38 pass).

## Not done / next steps
- Optional geographic relationship lines (client domicile → market) — not built (secondary).
- `next build` / type check could not run in the build sandbox (package registry blocked); rely on the Vercel preview build. `next.config.mjs` has a pre-existing `typescript.ignoreBuildErrors: true`.

## Files changed
`public/delta-one-3d/{page-map.js, page-overview.js, engine.js, sim-data.js, common.js, style.css, world.geo.json, vendor/*}`, `tests/delta-one-3d.test.mjs`, this file.
