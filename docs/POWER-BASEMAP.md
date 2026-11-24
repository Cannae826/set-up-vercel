# Energy Intelligence — base map and satellite imagery correction (§77–86)

Branch `feature/energy-basemap` (PR #15 / `feature/power-360` was already merged, so this is a fresh branch from `main`).
Everything stays under Terminal → Energy (`/terminal/energy/power/*`, `/terminal/energy/power-360`). Delta One, Climate,
Global Macro, Space and the homepage are untouched.

## What changed

| Spec | Implemented |
|---|---|
| §77 default map | **US map** (MapLibre GL JS) is now the default Infrastructure Map view in Power Intelligence and Power 360. Saved settings from before are migrated once to the new default. The Three.js **Global 3D Earth** and the d3 **2D fallback** remain as views. |
| §78 independent layers | Base map selector (Dark institutional, Light analytical, Satellite, Satellite + labels, Topographic, 3D terrain). Switching rebuilds only the base style; overlays are re-added from the same shared state, so filters, mode, company, dates and scenario survive. Boundary toggles: states, state names, counties. ISO/RTO and utility territories are listed as **not yet integrated** (disabled). |
| §79 H3 | `public/power/hexagg.js` + vendored h3-js 4.5.0. Auto resolution: res 3 (zoom < 4.2), 4, 5, 6, then individual assets (zoom ≥ 8.3). Fixed resolution selectable. Zonal NYISO prices/load are never allocated to cells. |
| §80 metrics | Column layer + metric selector: plant capacity (MW), renewable capacity (MW), 2019 generation (GWh), plant count; data-center footprint (sq ft) and count; IM3 modelled sites. IT capacity and facility demand are listed but disabled (not published). Extrusion, opacity, log/linear, resolution, colour (magnitude ramp or dominant technology), legend with units and cell size, hover tooltip, click-to-select outline, reset. One layer and one unit per column set. |
| §81 imagery sources | See evaluation below. |
| §82 overlays + camera | Satellite with state lines, state names, markers, columns, heatmap. Zoom, pan, rotate, tilt (NavigationControl), fullscreen, fly-to (region chips, search), reset north (compass), reset camera, 2D top-down, tilted 3D, base and column opacity. Analytical layers are inserted below the base map's label layers so labels stay readable. |
| §83 historical comparison | “Imagery compare” on the map: swipe or side-by-side, two synchronized maps, each with its own layer and acquisition date, milestone buttons (from the catalyst registry), native-resolution warning, failed-tile count, caveats. |
| §84 alt-data workspace | New workspace **Satellite Alt-Data Lab** (`/terminal/energy/power/satellite-research`, also in Power 360), labelled experimental. |
| §85 Space Explorer | Link to `/terminal/space/satellites`; no satellites drawn on the energy map. |

## §81 source evaluation (free, no keys)

| Source | Use here | Licence / terms | Coverage, resolution, dates | Notes |
|---|---|---|---|---|
| **OpenFreeMap** (vector tiles, Positron style) | Dark / light base, labels, county lines (OSM `admin_level=6`) | Free, no key, no registration; asks for a unique User-Agent and ≤ 4 parallel requests. Attribution “OpenFreeMap © OpenMapTiles Data from OpenStreetMap”. Data ODbL. | Global vector, up to z14 | Dark style is Positron recoloured at runtime (no published dark style URL). |
| **USGS The National Map — USGSImageryOnly** | Satellite / aerial base | Public domain (US Government). Credit: “USDA, USGS The National Map: Orthoimagery”. | NAIP ≈1 m leaf-on, CONUS, acquired 2017–2021 (one state-year per area); cache refreshed June 2024 | It is **aerial**, not satellite; per-tile acquisition date is not exposed in the tile cache, so only the 2017–2021 period is shown. |
| **USGS Topo** | Topographic base | Public domain | US | |
| **NASA GIBS** (WMS, EPSG:3857 / 4326) | Low-zoom Blue Marble underlay; dated comparison layers (VIIRS / MODIS true colour, VIIRS Day/Night Band, Black Marble 2016, City Lights 2012) | NASA imagery is free to use; attribution requested. No key. | 250 m (true colour), ≈750 m (DNB), ≈500 m (Black Marble); daily layers back to 2000 / 2015 / 2016 | Layer identifiers are GIBS “best” aliases; tiles that do not exist for a date are counted and reported. |
| **NASA Blue Marble** | Low-zoom imagery underlay via GIBS | As GIBS | ≈500 m, static composite | Not dated imagery. |
| **NASA Black Marble** | 2016 composite via GIBS; calibrated VNP46 daily/monthly products **not** used | Free with Earthdata login for downloads | 500 m | Calibrated series need a server pipeline — listed as next step. |
| **USGS Landsat** | Not used | Public domain | 30 m, 16-day revisit | Needs a tiling service (e.g. GIBS HLS layers or self-hosted COGs); not wired yet. |
| **Copernicus Data Space** | Not used | Sentinel data free and open; APIs need a (free) account and OAuth | 10 m Sentinel-2, 5-day revisit | Would need server-side credentials — owner decision. |
| **AWS Terrain Tiles** | 3D terrain (`terrarium` encoding) and hillshade | AWS Open Data, no account. Attribution: Mapzen; USGS 3DEP (NED), SRTM, GMTED2010; NOAA ETOPO1 | ≈10–30 m in the US | Terrain is exaggerated ×1.5 and is unrelated to analytical column height. |
| **US Census TIGER / cartographic boundaries** | State outlines (already in `data/us-states.json`) | Public domain | | County outlines come from OSM via OpenFreeMap instead of TIGER (no download from this environment). |

Nothing here is live. No street-level resolution is claimed; the comparison view warns when zoom exceeds a layer's native resolution.

## Rendering stack

deck.gl was evaluated (H3HexagonLayer for pre-computed cells, HexagonLayer for dynamic binning, interleaved mode with MapLibre).
It is only distributed through npm, which this build environment cannot reach, and a CDN script would violate the project's
self-hosting choice. Equivalent behaviour is implemented natively: h3-js computes cells and MapLibre `fill-extrusion` draws them in
the same WebGL context and camera as the base map (so depth ordering and alignment are exact). Switching to deck.gl later only
changes the drawing layer; `hexagg.js` stays.

Vendored: `public/power/vendor/maplibre/` (v4.7.1, BSD-3-Clause, `LICENSE.txt`), `public/power/vendor/h3/` (h3-js 4.5.0,
Apache-2.0, `LICENSE` + `NOTICE`; bundled from the GitHub source with esbuild).

## Satellite Alt-Data Lab — methodology

* Sites: catalysts with a mapped location (WRI GPPD record) — Clinton (Constellation–Meta), Susquehanna (Talen–Amazon), Homer City.
  Crane / TMI-1 has no record in WRI GPPD and is shown as unmapped.
* Brightness index: mean luminance (0–255) of the rendered GIBS VIIRS Day/Night Band image in a ≈0.24° × 0.19° box, median over 5 nights
  centred on each window date. Uncalibrated, ordinal, affected by moon, clouds, snow, fires, aurora and stray light; 750 m pixels mix
  the site with its surroundings. The 2012 and 2016 composites are shown separately and must not be differenced.
* Point-in-time: the before window defaults to 30 days before the announcement; the panel flags a before window that is after it.
* Links: Catalyst Monitor / event study and company research. No completion, operation, demand or revenue is inferred.

## Verification

* `npm run test:power-basemap` (7 tests: h3 ids, per-layer aggregation, unavailable metrics, zoom → resolution, base styles,
  comparison dates, routes) and all other suites pass; every module passes `node --input-type=module --check`.
* Local Playwright run (SwiftShader WebGL) with external tiles **stubbed**: map renders, columns extrude, base switch keeps overlays,
  metric switch, click summary, swipe/side-by-side compare, alt-data sampling path, Power 360, 390 px width without horizontal overflow.
* **Not verified here**: real OpenFreeMap / USGS / GIBS / AWS tiles (blocked in this environment) and GIBS CORS for brightness sampling —
  check on the Vercel Preview. TypeScript was not re-run (no `node_modules` here); no TypeScript files changed.

## Not done / next

ISO/RTO boundaries and utility service territories (candidate: HIFLD public layers — licence to verify); calibrated Black Marble
VNP46 series; Landsat/HLS and Sentinel-2 dated imagery; announced-investment and corporate-exposure column metrics (need
verified ownership data, EIA-860 Schedule 4); economic relationship arcs.

## §87 Left sidebar navigation
Power Intelligence workspaces moved from the top strip to a grouped left sidebar (Markets; Geospatial; Generation & Dispatch; Power Equity Intelligence; Trading, Finance & Risk). Collapsible to an icon rail (remembered per browser; default rail on phones), groups expandable and remembered, independently scrollable, current workspace highlighted. Base-map / view switches do not navigate, so the selected workspace is kept. Power 360 and other Terminal modules keep their existing navigation.
