# Simba Fund — Delta One Desk

An interactive exposure and risk dashboard for a Delta One book: ETFs, equity index futures, total return swaps (TRS) and equity baskets. It sits next to the Climate page: the terminal sidebar has a **Delta One → Delta One Desk** entry that opens `/delta-one`.

**All data on the page is simulated.** The positions, prices, counterparties (fictional, except CME Clearing as the place futures clear) and the P&L history are made up to show how the dashboard works. The page says so in its top bar and in a notice under the title.

## What's on the page

| Section | What it shows | Interaction |
|---|---|---|
| Summary strip | Gross, net, long/short, beta-adjusted delta, P&L per 1% S&P move, E-mini equivalent, unrealised P&L, top counterparty share | Updates with every drill-down |
| Product exposure | Long/short bars with a net marker per product; switch to gross, net or beta-adjusted delta | Hover for metrics, click a product to drill down |
| Portfolio composition | Donuts of gross exposure by product, sector and region | Hover a slice, click a slice or legend row |
| P&L | Cumulative line over daily up/down bars; book or by product; 1M / 3M / 6M | Crosshair tooltip with the day's breakdown |
| Counterparty exposure | Counterparties ranked by gross, each bar split by product, with a net bar underneath | Hover a segment or row, click to drill down |
| Counterparty network | Counterparties linked to products; line width = gross exposure | Hover highlights a node's links, click a node or line |
| Exposure heatmap | Counterparty × product matrix, colour = gross (or net); amber border = one cell ≥ 10% of book gross | Click a cell, row or column |
| Drill-down panel | Counterparty profile and credit exposure, or product risk notes; S&P 500 shock slider | Slider re-prices the selection |
| Positions | Every position with exposure and P&L; sortable | Click a row for its breakdown (TRS legs, contracts, hedge size) |

Drill-downs stack (for example TRS + Northbridge Capital). Each chart ignores its own dimension and highlights the selection, so you can still see the alternatives. Press Esc or "Clear all" to reset.

## Files

```text
public/delta-one/
  index.html     page, styles (Climate look) and containers
  app.js         rendering and interaction only
  engine.js      pure formula functions (no DOM), used by the page and the tests
  sim-data.js    the simulated book, counterparties and seeded return generator
tests/delta-one.test.mjs   unit tests for engine.js and the simulated data
next.config.mjs            /delta-one → /delta-one/index.html
public/terminal/index.html sidebar entry "Delta One Desk"
```

There is no build step and nothing new to install. The page is plain JavaScript with type checking hints (`// @ts-check`), in the same self-contained style as the Climate page.

## Formulas (engine.js)

All positions are seen from the desk's side. Sign s = +1 long, −1 short.

- **Market value / exposure:** ETF = shares × price; future = contracts × price × multiplier; basket and TRS = notional × mark / entry. Signed MV = s × exposure.
- **Gross** = Σ|MV|, **net** = Σ MV; long and short are the positive and negative parts.
- **Delta:** Delta One products have delta 1, so dollar delta = MV. **Beta-adjusted delta** = MV × β to the S&P 500; **P&L per 1%** = 1% × beta-adjusted delta.
- **Hedge contracts** = notional × β / (futures price × multiplier). The "E-mini equivalent" uses the ES mark and a $50 multiplier.
- **TRS legs** (holder's side): equity = s × N × (mark/entry − 1); dividends = s × N × q × days/365; financing = −s × N × (benchmark + spread) × days/360. The spread is signed as agreed (a short client usually receives benchmark − spread, so the desk's long TRS carries a negative spread). Client and desk positions are mirror images, so nothing is counted twice.
- **Counterparty credit exposure** (bilateral swaps only) = max(desk MTM with the counterparty − collateral held, 0). Futures are cleared and margined daily; ETFs and baskets are settled securities.
- **Simulated daily P&L** of the current book held constant: Σ MV × (β × market return + underlying-specific return + tracking noise) + TRS carry per calendar day.
- **Shock P&L** = beta-adjusted delta × move (linear; ignores basis, financing and correlation breaks).

## Assumptions and limits

- Single currency (USD). Non-US underlyings are shown as USD notionals with no FX risk.
- TRS notional is fixed at trade date (no resets); no fees, borrow costs or margin calls are modelled.
- The P&L history is generated from a fixed random seed, so it is the same on every load. It is not the history that produced the unrealised P&L in the summary.
- Access: the page uses the same members-only check as the Climate page, which runs in the browser. It is not a server-side login.

## Running and testing

```bash
pnpm dev                       # then open http://localhost:3000/delta-one (sign in on /terminal first)
npm run test:delta-one         # 14 unit tests, Node's built-in test runner, no installs
```

## Connecting real data later

Replace `loadBook()` and `COUNTERPARTIES` in `sim-data.js` with a provider that returns the same shapes (a positions file, broker export or API behind a server route). Keep API keys on the server. Use real marks with their source and timestamp, and remove the "Simulated" labels only when the data is real. Nothing in `engine.js` or `app.js` needs to change.
