# Simba Fund — Delta One Exposure Network (3D)

A second Delta One tab, next to the original 2D Delta One Desk (which is unchanged). It brings client exposure, counterparty exposure and Delta One product exposure together in one interactive page. It opens from the terminal sidebar (**Delta One → Exposure Network 3D**) at `/delta-one-3d`, with the same top bar and navigation as the Climate page, in a dark trading-terminal style.

**All data on the page is simulated.** Clients, legal entities, positions, prices, collateral and P&L are made up to show how the dashboard works. Names are fictional; CME Clearing is named only as the place futures clear. The page says "Simulated" in the top bar and in a notice under the title.

## Views

Switch with the **3D network / 3D heatmap / 2D charts** control at the top right. All three views, the summary strip, the drill-down panel and the tables are computed from the same rows, so every figure agrees.

| View | What it shows |
|---|---|
| **3D network** (centrepiece) | Four tiers: institutional clients (outer ring, coloured by client type) → the legal entities the desk faces (diamonds; client entities in slate, market counterparties in white) → Delta One products (cubes at the core) → underlyings (lower ring). Node size = gross exposure within its tier; line width = gross exposure on that link. A ring around a legal entity marks stressed credit exposure (amber; red above $15M). Toggle legal entities, underlyings, labels and auto-rotate. |
| **3D heatmap** | Bars on a grid: rows = client types, clients or legal entities; columns = products. Height = gross (or net). With legal entities, an extra "Credit exp." column shows stressed credit exposure per entity. |
| **2D charts** | Client exposure by institution type (gross, net, beta-adjusted delta, P&L), product long/short, counterparty credit bullet chart, composition donuts (client type, product, region, sector), daily and cumulative P&L, client × product heatmap. |

Below every view: the **client exposure breakdown**, the **counterparty risk map** (each legal entity: relationship, MTM, add-on, collateral, haircut, stressed exposure, expected loss) and the **positions** table.

Client types: Hedge Funds, Pension Funds, Asset Managers, Sovereign Wealth Funds, Insurance Companies, Banks and Broker-Dealers, ETFs and Investment Funds, Family Offices, Other Institutional Investors.

## Interaction

- 3D: drag to rotate 360°, scroll or pinch to zoom, right-drag / shift-drag / two-finger drag to pan, double-click or ⟲ to reset, arrow keys and +/− when the canvas has focus. Hover shows details and highlights everything connected; click focuses the camera and drills down.
- Click any node, link, bar, cell, slice, legend entry or table row to filter the whole page. Filters stack. Esc or "Clear all" resets.
- The drill-down panel shows a client's legal entities, products, underlyings, credit per entity, key risks and positions; or a legal entity's credit calculation; or a product/underlying/type summary.

## Risk simulation

Four sliders (plus presets: Base, Crash −20%, Rally +12%, Counterparty stress) update every view live:

| Control | Effect |
|---|---|
| Equity market move | Every mark moves by β × move. Exposures, P&L, swap MTM and credit all re-price. |
| Volatility | Annual vol for 1-day VaR (β only) and the 10-day exposure add-on. |
| Collateral haircut | Reduces the value of collateral held against swap counterparties. |
| Loss given default | Expected loss = stressed exposure × LGD. |

The P&L history chart is a simulated history and does not move with the sliders.

## Files

```text
public/delta-one-3d/
  index.html     page, styles and layout
  app.js         rendering and interaction (views, filters, scenario, panel, tables)
  view3d.js      small dependency-free 3D renderer on Canvas (orbit/zoom/pan, touch, picking, animation)
  engine.js      pure formula functions, used by the page and the tests
  sim-data.js    simulated clients, legal entities, positions and seeded return history
tests/delta-one-3d.test.mjs   19 unit tests (node --test)
```

The 3D view loads no three.js or CDN script, so it works offline and cannot break if a CDN is down. The original 2D page (`public/delta-one/`) keeps its own engine and data and is untouched.

## Formulas (engine.js)

All positions are seen from the desk's side (s = +1 long, −1 short). A client trade is the opposite of the client's position.

- **Exposure:** ETF = shares × price; future = contracts × price × multiplier; TRS and basket = notional × mark / entry. Signed MV = s × exposure. Gross = Σ|MV|, net = Σ MV.
- **Delta:** dollar delta = MV. Beta-adjusted delta = MV × β to the S&P 500.
- **TRS legs** (holder's side): equity = s × N × (mark/entry − 1); dividends = s × N × q × days/365; financing = −s × N × (SOFR + spread) × days/360.
- **Scenario:** mark′ = mark × (1 + β × move). Scenario P&L = Σ β-adjusted delta × move.
- **VaR (1-day, 99%, β only):** 2.326 × σ/√252 × |Σ β-adjusted delta|.
- **Counterparty credit** (bilateral swaps, per legal entity): MTM = desk P&L on swaps with that entity (+ = owed to the desk); add-on = 2.326 × σ × √(10/252) × |net β-adjusted swap delta|; stressed exposure = max(MTM + add-on − collateral × (1 − haircut), 0); expected loss = exposure × LGD. Futures are cleared and margined daily; ETFs and baskets are settled cash securities.
- **Concentration:** each client's share of all client gross; Herfindahl index across clients; heatmap cells ≥ 10% of the total are flagged.

## Assumptions and limits

- Single currency (USD); linear re-pricing; no basis, correlation or liquidity effects in the scenario.
- Simple add-on, not a regulatory PFE model.
- TRS notional fixed at trade date; no resets, fees or borrow costs.
- Access uses the same in-browser members check as the Climate page, which is not a server-side login.

## Running and testing

```bash
pnpm dev                       # open http://localhost:3000/terminal, sign in, then Delta One → Exposure Network 3D
npm run test:delta-one         # 2D and 3D engine tests (33), no installs needed
```

## Connecting real data later

Replace `loadBook()`, `CLIENTS` and `COUNTERPARTIES` in `public/delta-one-3d/sim-data.js` with a provider that returns the same shapes. Remove the "Simulated" labels only when the data is real.
