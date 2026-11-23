# Simba Fund — Delta One Exposure Network

A Delta One tab next to the original 2D Delta One Desk (`/delta-one`, unchanged). It opens from the terminal sidebar (**Delta One → Exposure Network 3D**) and is split into five pages, each with its own address, so they can be bookmarked and the browser back button works. Dark trading-terminal style, same top bar and navigation as the Climate page.

**All data is simulated.** Clients, legal entities, positions, prices, collateral and P&L are made up to show how the dashboard works. Names are fictional; CME Clearing is named only as the place futures clear.

## Pages

| Page | Address | What it shows |
|---|---|---|
| Overview | `/delta-one-3d` | A simple left-to-right 3D flow: client types → products → benchmark groups (node size and line width = gross). Cards for client types, product long/short, benchmarks, largest clients, credit exposure, and client flow vs desk hedges. |
| Clients | `/delta-one-3d/clients` | Each institution type is its own cluster, linked only to products. Filter chips for the nine client types. Select a client to open its legal entities (diamonds) and benchmarks around it. Exposure by client type and the client breakdown table. |
| Products | `/delta-one-3d/products` | ETFs, futures, TRS and baskets as separate islands with their benchmarks. Click a product (or its tab) to expand it: benchmarks, then the clients and hedge counterparties behind each one. A card per product: net, long/short, β-adjusted delta, P&L, client vs hedge split, top benchmarks and clients. |
| Risk | `/delta-one-3d/risk` | 3D exposure heatmap (client types, clients or legal entities × products, with a credit column for entities), risk metrics, stress tests (all presets side by side), concentration curves, counterparty credit, simulated P&L, composition donuts and the counterparty risk map. Scenario sliders open by default. |
| Full Network | `/delta-one-3d/network` | The complete client → legal counterparty → product → benchmark network, kept as the advanced exploration mode. |

## Shared on every page

- **Search** (top right): clients, client types, legal counterparties, products, benchmarks and benchmark groups. Choosing a result selects it and, if needed, opens the page that shows it best, then fits the camera to it.
- **Detail panel** (right side; a bottom sheet on phones): the selected entity's metrics, products, benchmarks, legal entities and credit, key risks and positions, with buttons to open it on another page, focus it, or clear it.
- **Scenario** (collapsible bar): equity move, volatility, collateral haircut and LGD, plus presets. Every page re-prices live. Settings and the selection carry over between pages for the browser tab.
- **Summary strip** and a **positions table** for the current selection (first 12 rows, then "Show all").

## Reading the 3D views

- One colour per node type everywhere: client types (nine colours), legal entities slate diamonds, market counterparties white diamonds, products as coloured cubes, benchmarks light grey.
- Labels appear on hover, on selection, when you zoom in far enough, or for the few always-labelled nodes (products, cluster names). The Full Network has a label mode button (by zoom / all / hover only).
- Selecting something dims everything it isn't connected to. **Focus mode** hides the rest entirely.
- Drag to rotate, scroll or pinch to zoom, right-drag / shift-drag / two-finger drag to pan. Buttons: zoom in/out, fit to selection, reset. Double-click resets; arrow keys and +/− work when the view has focus.
- A ring around a legal entity or client marks stressed credit exposure (amber; red above $15M).

## Files

```text
public/delta-one-3d/
  index.html         page shell (top bar, tabs, search, scenario, summary, panel, positions)
  style.css          styles
  app.js             routing, tabs, search, scenario, summary, detail panel
  common.js          shared state, colours, formatting, tooltips, selection, 3D stage helper
  charts.js          2D charts and tables
  page-overview.js   page-clients.js   page-products.js   page-risk.js   page-network.js
  view3d.js          dependency-free 3D renderer on Canvas (orbit/zoom/pan, touch, picking, animation, zoom-based labels, fit)
  engine.js          formula functions (tested)
  sim-data.js        simulated clients, legal entities, positions, benchmark groups, seeded history
tests/delta-one-3d.test.mjs   22 unit tests (node --test)
next.config.mjs               /delta-one-3d and /delta-one-3d/(clients|products|risk|network) → index.html
```

No three.js or CDN scripts: the 3D views work offline. The original 2D page (`public/delta-one/`) has its own engine and data and is untouched.

## Formulas (engine.js)

All positions are seen from the desk's side (s = +1 long, −1 short).

- **Exposure:** ETF = shares × price; future = contracts × price × multiplier; TRS and basket = notional × mark / entry. Gross = Σ|MV|, net = Σ MV. Dollar delta = MV; β-adjusted delta = MV × β.
- **TRS legs:** equity = s × N × (mark/entry − 1); dividends = s × N × q × days/365; financing = −s × N × (SOFR + spread) × days/360.
- **Scenario:** mark′ = mark × (1 + β × move). Scenario P&L = Σ β-adjusted delta × move. VaR (1-day, 99%, β only) = 2.326 × σ/√252 × |Σ β-adjusted delta|.
- **Counterparty credit** (bilateral swaps, per legal entity): exposure = max(MTM owed + 2.326 × σ × √(10/252) × |net β-adjusted swap delta| − collateral × (1 − haircut), 0); expected loss = exposure × LGD.
- **Concentration:** shares of gross, cumulative share (largest first), Herfindahl index.
- **Flow graphs** (`layerGraph`): any sequence of fields (e.g. client type → product → benchmark group); every node and link keeps the positions behind it, so selections highlight exactly the related items.

## Assumptions and limits

- Single currency (USD); linear re-pricing; simple add-on (not a regulatory PFE model); TRS notional fixed at trade date.
- Access uses the same in-browser members check as the Climate page, which is not a server-side login.

## Running and testing

```bash
pnpm dev                       # open http://localhost:3000/terminal, sign in, then Delta One → Exposure Network 3D
npm run test:delta-one         # 2D and 3D engine tests (36)
```

To connect real data later, replace `loadBook()`, `CLIENTS`, `COUNTERPARTIES` and `BENCHMARK_GROUPS` in `sim-data.js` with a provider returning the same shapes, and remove the "Simulated" labels only when the data is real.
