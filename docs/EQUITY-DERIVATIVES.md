# Terminal → Equity Derivatives

Route: `/terminal/equity-derivatives` (members only, same sign-in gate as other Terminal sections; `noindex`).
Static module in `public/eqd/`, data proxy `app/api/eqd/[source]` → `lib/eqd/sources.mjs`. Light FactSet-style theme
(white workspace, charcoal top bar, blue accents, no gold). The layout follows an equity-derivatives desk day; the
owner-supplied sales & trading course deck was used as a workflow reference only (nothing reproduced).

| Workspace | What it does | Data |
|---|---|---|
| Daily Monitor | VIX/VIX3M term structure, implied vs 21d realized (VRP) for S&P 500 / Nasdaq-100 / DJIA, vol board (index, ETF, cross-asset, single-stock) with 1d/5d/21d changes, 1y percentile, z-score and range, rule-based flags, factual morning note, the day's routine | FRED daily closes |
| Vol Surface & Skew | Load a chain (CSV, in browser only): implied forward + discount factor from put–call parity, implied carry (div + borrow), smiles, ATM term structure, 25Δ RR/BF, 90–110 skew, var-swap strike by replication, forward vols, strike/calendar arbitrage checks, vol grid, CSV export; synthetic example clearly labelled | Your chain |
| Pricing Lab | Autocallable (Phoenix/snowball, memory, step-down, worst-of up to 3), reverse convertible, capital-protected participation: fair coupon/participation solved exactly, early-redemption profile, P(loss), sensitivities (delta, gamma, vega, correlation, rate, carry), terms trade-off grid, investor outcomes under scenarios, payoff at maturity; add to Book / log as request | Model (MC) |
| Variance & Vol Swaps | Running var-swap mark from realized + implied, variance notional, P&L vs realized (var vs vol convexity), vol-swap convexity adjustment | FRED + model |
| Book & Risk | Paper options book: $Greeks, spot × vol P&L grid, theta decay; notes: next observation, distance to knock-in/autocall, approximate re-mark and −10/−20% stresses | Browser storage |
| Request Blotter | Request log (counterparty type + label, product, side, size, tenor, terms, reference, quote, validity timer, hedge/borrow, outcome, follow-up), hit ratio, pipeline, CSV | Browser storage |
| Methods & Sources | Sources, licences, formulas, limitations | — |

Not included: live/intraday option quotes (free redistribution terms unconfirmed), local/stochastic vol in note pricing,
daily barrier monitoring, discrete dividends, correlation skew, issuer credit beyond a flat spread.

Beta: if live FRED and the daily snapshot are both unavailable, the pages run on deterministic simulated data (`dummyMarket()` in monitor.js) with an orange "BETA · Dummy data" banner. The Vol Surface opens with a labelled simulated chain and the Request Blotter with labelled SAMPLE rows.

Tests: `npm run test:eqd` (Black–Scholes identities, implied-vol round trip, chain parsing and surface recovery,
arbitrage check, MC vs closed forms, coupon monotonicity, var-swap/book/blotter maths, FRED allowlist, routes, syntax).
