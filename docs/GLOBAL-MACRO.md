# Terminal · Global Macro sections

Everything lives under the Terminal; there is no top-level Global Macro nav item, and `/global-macro` redirects to `/terminal/global-macro`. The routes are:

| Route | Section |
|---|---|
| `/terminal` | Existing Terminal (unchanged except for a "Global Macro" group of six links in its sidebar) |
| `/terminal/global-macro` | Global Macro Earth |
| `/terminal/live-earth` | 3D Live Earth (CesiumJS) |
| `/terminal/countries` | Country Intelligence |
| `/terminal/compare` | Compare Economies |
| `/terminal/g10-rates` | G10 Rates & FX |
| `/terminal/macro-trends` | Macro Trends |

The homepage header is unchanged.

It is a global-macro research module: a 3D Earth, World Bank country data, comparisons of up to 10 economies, and G10 rates & FX. It is independent of Delta One: no Delta One file is imported or modified (d3 and the boundary file are copied into `public/global-macro/`).

## Layout
- `public/global-macro/`: static ES modules served via `next.config.mjs` rewrites (`/global-macro`, `/global-macro/{earth,country,compare,rates,trends}`).
  - `app.js`: router, Global Earth and Country Intelligence.
  - `compare.js`, `rates.js`, `trends.js`: the other three pages.
  - `globe.js`: the globe renderer.
  - `charts.js`: line charts.
  - `calc.js`: pure calculations (tested).
  - `registry.js`: indicators, geography conventions, G10 markets and presets.
  - `data.js`, `util.js`: data access, shared state and formatting.
- `app/api/global-macro/[source]/route.ts` with `lib/global-macro/sources.mjs`: a server-side proxy for the official sources. It whitelists series, caches results in memory and at the CDN (`s-maxage`), never polls, and uses no keys.
- Tests: `npm run test:global-macro` (alongside `test:delta-one`).

## Globe: implementation choice
World Monitor (koala73/worldmonitor) is AGPL-3.0, so it was used only as a UX reference; **no World Monitor code, branding or assets are used**. The globe is an independent D3 orthographic projection drawn as SVG, using d3 7.9.0 (ISC) and Natural Earth-derived boundaries (public domain).

globe.gl / three.js could not be installed from the build environment (npm registry unreachable). The SVG approach also needs no WebGL, so it covers browsers without WebGL. Swapping in globe.gl (MIT) later only means replacing `globe.js` behind the same small interface.

## 3D Live Earth (second, independent renderer)
- **Library:** CesiumJS 1.123.0 (Apache-2.0), loaded from jsDelivr at a pinned version only when this section opens.
- **Imagery** (free, no key):
  - NASA EOSDIS GIBS Blue Marble shaded relief and bathymetry, which shows forests, deserts and mountains;
  - NASA VIIRS true-colour imagery for a chosen day;
  - Cesium's bundled Natural Earth II raster as the offline base.
- **Terrain and buildings:** Cesium World Terrain and Cesium OSM Buildings are Cesium ion assets. They are **off and disabled** unless the owner approves an ion account and sets the `CESIUM_ION_TOKEN` env var (served via `/api/global-macro/cesium-config`). No Google 3D Tiles or other paid services are used.
- **Fallbacks:** without WebGL, or if Cesium fails to load, the section shows a message and a link to Global Macro Earth.
- **Shared context:** the selected country (`S.sel`, kept in localStorage) is shared with every section. Clicking the Cesium globe selects the country under the cursor.

## Data sources (all free, official, attributed on screen with retrieval time)
| Data | Source | Notes |
|---|---|---|
| Country stats (21 indicators) | World Bank WDI API v2 (CC BY 4.0) | Annual. Each value shows its own year. Regional aggregates are excluded (the euro-area aggregate EMU is kept only for the euro-area policy row). |
| US Treasury curve | Fed H.15 via FRED CSV (DGS3MO…DGS30) | Constant-maturity par yields |
| Euro-area curves | ECB Data Portal `YC` | Zero-coupon spot rates, Svensson fit; AAA and all issuers |
| Canada curve | Bank of Canada Valet (`BD.CDN.*.DQ.YLD`) | Benchmark bond yields; "Long" is the long benchmark |
| 10Y yields (G10 + DE/FR/IT/ES) | OECD MEI via FRED (`IRLTLT01xxM156N`) | Monthly averages; one definition, used for cross-market spreads |
| Policy rates | BIS `WS_CBPOL` (cite BIS) | Stored as change points. Fed target range (DFEDTARL/U) and ECB deposit rate (ECBDFR) are shown separately from FRED. |
| FX | Fed H.10 via FRED | Noon NY rates. EUR/GBP and EUR/JPY are derived crosses. |

## Conventions
- **Asia:** UN M49 subregions; Iran, Turkey, the Caucasus and Cyprus are in West Asia.
- **Russia:** counted in Europe.
- **Middle East & Africa:** Africa plus West Asia, excluding Turkey, the Caucasus and Cyprus. The Gulf states therefore appear under both All Asia and Middle East & Africa; each view is computed separately and they are never summed together.
- **Classification:** "WB income group" (source-defined) is shown instead of a market EM/DM label.
- **Taiwan:** selectable but has no World Bank data, which is stated on screen.
- **Small places:** HKG, MAC, SGP, MDV and BHR are always-on point markers.
- **Curve slopes:** 2s10s = 10Y−2Y; 5s30s = 30Y−5Y; butterfly = 2×5Y−2Y−10Y (the standard definition; the spec's "2×5Y−2Y" omits the −10Y term). All in bp, from a single curve and date, with no interpolation; n/a if a tenor is missing.
- **Spreads and differentials:** computed only on dates or months that both series report.
- **Regional GDP trend:** a balanced panel (only countries reporting every year), so coverage changes do not create jumps.
