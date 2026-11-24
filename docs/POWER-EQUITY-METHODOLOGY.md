# Power Equity & 3D Infrastructure: methodology

The functions live in `public/power/equity.js` and are tested in `tests/power-equity.test.mjs`.

- **Attributable MW** = Σ generator capacity × ownership share, using only ownership records effective at the as-of date. Joint ventures are split, and overlapping shares above 100% are flagged. The operator is never assumed to be the owner, and tickers are never linked from location or owner text.
- **Facility de-duplication:** IM3 buildings whose centroid falls inside a campus polygon carry that campus id and are excluded from totals.
- **Expected incremental load** = Σ facility MW × p. Here p is user-defined and records without p are reported as excluded. No default probabilities are claimed as fact.
- **Business-model sensitivity** (separate models, hypothetical inputs):
  - Merchant: ΔRevenue = generation × (1 − power hedge) × ΔP (+ capacity MW × Δ$/MW-day × 365); ΔFuel = gas generation × heat rate × (1 − gas hedge) × ΔG; ΔEBITDA = ΔRevenue − ΔFuel − ΔOpex.
  - Regulated utility: net income = rate base × equity ratio × allowed ROE. New capex earns only when in rates (lag share), and the lagged share carries financing cost. Wholesale prices do not enter.
  - Gas producer: production × unhedged share × ΔG.
  - Pipeline: only uncontracted volume × tariff moves.
  - Equipment: Δorders × in-year conversion × margin.
  - Data-center operator: Δpower cost on unhedged MWh vs revenue change.
- **Valuation bridge:** EV = EBITDA × multiple; equity = EV − net debt − other claims. This shows mechanical value change and is not presented as a return forecast. Regulated utilities are not valued on EBITDA × multiple.
- **Screener:**
  - Factors are z-scored within the business-model peer group and winsorised at ±3.
  - The score is the weighted mean over available factors only, so missing values are never zero. Coverage = available weight ÷ total weight.
  - EBITDA is derived as operating income + D&A for the same fiscal year; FCF = OCF − capex.
  - SEC facts are annual 10-K/20-F/40-F values with durations of 350–380 days. The **first-reported** value is kept (point-in-time), and later revisions are flagged.
- **Event study:**
  - Event day = first trading day on or after the event date; for announcements at or after 16:00 New York time, the next session.
  - AR = r_stock − r_benchmark (market-adjusted), and CAR is summed over the chosen window.
  - Overlapping events within ±30 days are flagged. Earnings dates are not yet ingested, so overlap with earnings is not flagged.
- **Backtest metrics:** cumulative, annualised (252 days), volatility, Sharpe (rf = 0) and max drawdown; turnover cost = Σ|Δw| × bps. A physical-exposure factor backtest is **not offered**: no point-in-time ownership or infrastructure snapshots exist yet, so it would carry look-ahead and survivorship bias. Snapshotting starts with the versioned data files.
- **Maps:**
  - Values are aggregated per layer and never across units: MW, sq ft, $/MWh and counts are each scaled to their own layer maximum.
  - Column height is a visual extrusion, not elevation. Log or linear scaling is selectable.
  - Proximity never implies a contract or connection.
