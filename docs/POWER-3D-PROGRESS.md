# Power 3D geospatial — progress (shared with Power Equity; branch feature/power-equity)

Branch `feature/power-equity`. Vercel Preview only; not merged.

## Done: Phase A (and parts of B–F where data allowed)
- **Workspaces** under Terminal → Energy → Power Intelligence (a second nav group, "Equity & infrastructure"):
  - Infrastructure Map, AI Data Center Atlas, Power Plant Atlas, Corporate Asset Exposure;
  - Power Equity Screener, company pages (`/equities/[ticker]`), Equity Sensitivity Lab;
  - Catalyst Monitor (with the contract tracker and relationship network), Equity Backtesting / Event Study.
- **Data:**
  - IM3 existing (ODbL) and projected (CC BY) data-center layers;
  - WRI GPPD global plants (CC BY);
  - US state outlines;
  - NYISO observations; SEC EDGAR fundamentals;
  - three verified PPAs and six sourced catalysts.
  - All are versioned, with a manifest and a reproducible build script (`tools/power/build_infra_data.py`).
- **Equity universe:** 38 owner-supplied tickers in 14 categories, mapped to 6 business models; CIKs resolved from SEC at runtime.

## Blocked / pending approval
1. **EIA API key** (free) or EIA bulk download: needed for generator ownership (Schedule 4), current plants, monthly generation and fuel. Unlocks attributable MW, the exposure matrix, company asset maps, ownership playback and the demand landscape (EIA-930).
2. **Equity price provider:** a licence permitting display here (Finnhub terms to confirm, or another provider). Unlocks valuation multiples, momentum and volatility factors, the cross-asset dashboard, and price-based event studies without uploads.
3. **GEM GIPT** download (registration), **Epoch AI** licence check, and **LBNL Queued Up** ingestion.

## Next steps
- After (1): `tools/power/build_ownership.py` to join EIA-860 Schedule 4 with SEC CIKs (stable internal ids, effective dates, documented fuzzy-match exceptions). Then populate the exposure matrix and company asset maps.
- After (2): the cross-asset dashboard (rolling correlation and beta functions already exist and are tested), plus valuation and momentum factors.
- Extend the catalyst database (8-K, ISO auction results, PUC orders) with publication and retrieval timestamps.

## Tests
- `npm run test:power-equity`: 12/12, covering:
  - ownership: point-in-time, JV, sale;
  - facility de-duplication and expected load;
  - the six models, EV bridge and tornado;
  - screener missing-data handling;
  - performance, turnover, event timing and rolling beta;
  - XBRL first-reported/revision handling and derived EBITDA/FCF;
  - the SEC loader (User-Agent, cache, unresolved tickers);
  - registry sourcing;
  - data-layer licences, coordinates and de-dup links; routes.
- Other suites unchanged: Power 15/15, Space 11/11, Delta One 38/38, Global Macro 14/14.

## Not verified
- **Live SEC, NYISO and NASA responses:** the build sandbox cannot reach them. The UI was tested with placeholder responses; the first live check is the Vercel preview.
- **`next build` and `tsc`:** not run locally.

## Base map correction (§77–86)
See [POWER-BASEMAP.md](POWER-BASEMAP.md): US map (MapLibre + H3) is now the default view; globe kept as an option; imagery comparison and Satellite Alt-Data Lab added.
