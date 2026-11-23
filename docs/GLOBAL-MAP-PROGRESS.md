# Delta One — Interactive 3D Earth (progress)

Branch `feature/delta-one-global-map` · Vercel Preview only · not merged.

## Done
- **Globe** (`public/delta-one-3d/page-map.js`): D3 orthographic projection drawn in SVG (vendored d3 7.9.0, no WebGL, no paid or AI services, so no separate fallback is needed). Drag to rotate, wheel/pinch to zoom, +/−/reset buttons, click to select and fly to a country, double-click to centre and zoom. Auto-rotate is off by default, pauses for 4 s after any interaction and is disabled under `prefers-reduced-motion`.
- **Regions**: Global, Americas, Europe, All Asia, Middle East & Africa; All Asia opens East, Southeast, South, Central and West Asia shortcuts.
- **Asia coverage** (`sim-data.js` `ASIA_SUBREGIONS`): every listed country is selectable. HKG, MAC, SGP, MDV, BHR (and CYM) are missing from the boundary file, so they get point markers (`SMALL_PLACES`).
- **Conventions**: subregions follow UN M49; Iran, Turkey and the Gulf are West Asia; Russia is counted in Europe; Cyprus is listed under West Asia (UN M49).
- **Classification** (`MSCI_CLASS`): MSCI Developed / Emerging / Frontier as of mid-2024, reference only, kept separate from geography; anything unlisted shows "Unclassified".
- **Markers**: radius = 10 + 22·√(|v|/max) px (10–32 px, area ∝ value), with an 8 px invisible hit ring, a size legend, the far side of the globe hidden, the selected marker outlined and multi-country benchmarks dashed.
- **Panel**: region/subregion, classification, exposure, products, clients, benchmarks, risk, counterparties, other views. Empty-state text as specified. Close keeps the globe where it is.
- **Risk Breakdown**: new by-region (underlying market) and by-product rollups using the existing measures (gross, net, β-adj delta, β-only VaR), plus the per-dimension tables.
- **Tests**: Asia coverage, no subregion overlap, MSCI not conflated with geography, small-place coordinates. `npm run test:delta-one`: 42 pass.

## Not done / unverified
- Relationship arcs (optional) were not built.
- `next build` / `tsc` were not run locally (npm registry blocked); `next.config.mjs` ignores TypeScript errors, so the Vercel preview build is only a partial check. These modules are plain JS under `public/`, so they are not type-checked by Next.
- Tested in headless Chromium at desktop and 390 px; not on real touch devices (pinch is untested).
