# Global Macro: progress

Branch `feature/global-macro-earth`. Vercel Preview only; not merged.

## Done (v1)
- **Navigation:** all sections live under the Terminal (`/terminal/global-macro`, `live-earth`, `countries`, `compare`, `g10-rates`, `macro-trends`). The existing `/terminal` gains only six sidebar links; the homepage header is unchanged; `/global-macro` redirects to `/terminal/global-macro`.
- **Members only:** every section redirects to the Terminal sign-in unless the visitor has signed in, using the same `simba.beta.in` check as Delta One and Climate; pages are `noindex`. Nothing is linked from the public homepage. This is the Terminal's browser-side demo login, not server-side security, and the data API serves only public official data.
- **3D Live Earth:** CesiumJS with NASA GIBS imagery (Blue Marble relief, daily VIIRS) and a Natural Earth II offline base. Terrain and 3D buildings stay off until a Cesium ion token is approved. Includes a WebGL / load-failure fallback and a shared country selection.
- **Globe:**
  - drag rotate, wheel or pinch zoom, +/−/reset buttons, click to select and fly, double-click to centre;
  - auto-rotate off by default and disabled under reduced motion;
  - region shortcuts plus Asia subregions, and country search.
- **Markers:**
  - six metrics (population, nominal GDP, GDP per capita, growth, inflation, unemployment);
  - sqrt sizing from 7 to 28 px, zoom-aware, with an enlarged hit ring and greedy decluttering (selected and small places always shown);
  - diverging colours for negative values; dashed outline for older observation years;
  - G10 Rates layer: policy rate or 10Y yield, with the euro area marked as a monetary union and DE/FR/IT/ES shown as separate markets.
- **Country Intelligence:** six sections, each with unit, year, source and a missing-data state; history charts over 5Y/10Y/20Y/Max.
- **Compare Economies:**
  - add, remove, reorder and clear; search; max 10 with duplicate prevention; globe compare mode;
  - editable presets; sortable full-width table with mixed-year flags and policy rate;
  - history charts with per-country toggles and base-year = 100.
- **G10 Rates & FX:**
  - policy monitor (BIS) with last change and bp, Fed range, ECB deposit facility rate, inflation and growth;
  - curves for US, EA AAA, EA all issuers and Canada, with comparison date, bp changes, 2s10s, 5s30s and fly;
  - 10Y cross-market spreads; 10Y table and chart;
  - FX monitor with 9 pairs, policy and 10Y differentials, and history.
- **Macro Trends:** rankings by region (with year flags), regional GDP (balanced panel), G10 policy-rate history.
- **Tests:** `test:global-macro` 13/13. Delta One 38/38 and SimbaGPT 4/4 unchanged.

## Not done / next
- **Full yield curves** for UK (BoE), Japan (MoF), Switzerland (SNB), Australia (RBA), New Zealand (RBNZ), Sweden (Riksbank), Norway (Norges Bank) and Denmark: not integrated; only their 10Y monthly yields are shown.
- **Next scheduled central-bank meetings:** linked to official pages, not integrated as data.
- **Optional macro news panel:** not built.
- **globe.gl / three.js renderer:** not used (see GLOBAL-MACRO.md).

## Unverified
- **3D Live Earth:** never rendered in testing. The CDN and GIBS are blocked from the build sandbox, so only the fallback path was exercised locally; the real globe needs checking on the preview.
- **Live provider responses:** the build sandbox cannot reach World Bank, FRED, BIS, ECB or the Bank of Canada. Parsers were tested against hand-written samples of each documented format, and the UI was tested against a local placeholder server. The first real check is the Vercel preview: any source whose format differs will show "Data unavailable" rather than wrong numbers. The BIS CSV endpoint (`stats.bis.org/api/v1 … format=csv`) and the Bank of Canada series names are the least certain.
- **`next build` / `tsc`:** not run locally (npm registry blocked). `next.config.mjs` has `ignoreBuildErrors: true`, so a green Vercel build is not proof of type-correctness.
