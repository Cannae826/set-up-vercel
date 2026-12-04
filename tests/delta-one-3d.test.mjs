// Unit tests for the Delta One 3D network engine. Run: npm run test:delta-one   (Node's built-in test runner, no installs)
import test from "node:test";
import assert from "node:assert/strict";
import * as E from "../public/delta-one-3d/engine.js";
import { BENCHMARK_GROUPS, CLIENTS, COUNTERPARTIES, MARKS, loadBook, simulatedReturns, businessDays } from "../public/delta-one-3d/sim-data.js";

const close = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(b)), `${a} ≠ ${b}`);
const base = { counterparty: "X", sector: "Broad market", region: "US", underlying: "S&P 500" };

test("futures notional and P&L: 10 ES contracts, 5,000 → 5,050", () => {
  const p = { ...base, id: "f", product: "Future", name: "ES", side: "Long", qty: 10, multiplier: 50, entry: 5000, mark: 5050 };
  const m = E.positionMetrics(p);
  close(m.gross, 10 * 5050 * 50);
  close(m.pricePnl, 10 * 50 * 50);             // $25,000
  const s = E.positionMetrics({ ...p, side: "Short" });
  close(s.mv, -m.mv); close(s.pnl, -25_000);
});

test("hedge contracts = notional × beta / (price × multiplier)", () => {
  close(E.hedgeContracts(100_000_000, 1.2, 5000, 50), 480);
  assert.ok(Number.isNaN(E.hedgeContracts(1, 1, 0, 50)));
});

test("ETF exposure, delta and beta-adjusted delta", () => {
  const m = E.positionMetrics({ ...base, id: "e", product: "ETF", name: "QQQ", side: "Short", qty: 1000, entry: 500, mark: 490, beta: 1.2 });
  close(m.mv, -490_000); close(m.delta, -490_000); close(m.betaDelta, -588_000); close(m.per1pct, -5_880); close(m.pnl, 10_000);
});

test("basket P&L scales with the level change on entry notional", () => {
  const m = E.positionMetrics({ ...base, id: "b", product: "Basket", name: "B", side: "Long", notional: 10_000_000, entry: 100, mark: 103 });
  close(m.gross, 10_300_000); close(m.pnl, 300_000);
});

test("TRS legs: long pays SOFR + spread (ACT/360) and receives equity + dividends (ACT/365)", () => {
  const p = { ...base, id: "t", product: "TRS", name: "T", side: "Long", notional: 100_000_000, entry: 100, mark: 102, rate: 4, spreadBps: 50, divYield: 1.5, days: 90 };
  const L = E.trsLegs(p);
  close(L.equity, 2_000_000);
  close(L.dividends, 100_000_000 * 0.015 * 90 / 365);
  close(L.financing, -100_000_000 * 0.045 * 90 / 360);  // −$1,125,000
  close(L.total, L.equity + L.dividends + L.financing);
  const S = E.trsLegs({ ...p, side: "Short" });          // mirror image: no double counting
  close(S.total, -L.total);
});

test("TRS with a negative spread: desk long vs a short client pays benchmark − spread", () => {
  const L = E.trsLegs({ ...base, id: "t", product: "TRS", name: "T", side: "Long", notional: 1e6, entry: 1, mark: 1, rate: 4, spreadBps: -50, divYield: 0, days: 360 });
  close(L.financing, -1e6 * 0.035);
});

test("gross, net, long and short add up", () => {
  const b = [
    { ...base, id: "a", product: "ETF", name: "A", side: "Long", qty: 100, entry: 10, mark: 10 },
    { ...base, id: "b", product: "ETF", name: "B", side: "Short", qty: 50, entry: 10, mark: 10 },
  ];
  const t = E.bookSummary(b).total;
  close(t.gross, 1500); close(t.net, 500); close(t.long, 1000); close(t.short, -500); close(t.netToGross, 1 / 3);
});

test("matrix cells sum to the book gross", () => {
  const rows = loadBook().map(E.positionMetrics), M = E.matrix(rows, "counterparty", "product");
  close(M.cells.reduce((a, c) => a + c.gross, 0), M.total);
  close(M.cells.reduce((a, c) => a + c.share, 0), 1);
});

test("counterparty stress: exposure = max(MTM + add-on − collateral × (1 − haircut), 0), bilateral only", () => {
  const t = { ...base, id: "t", product: "TRS", name: "T", side: "Long", notional: 1e7, entry: 100, mark: 110, rate: 0, spreadBps: 0, divYield: 0, days: 0, beta: 1 };
  const rows = [
    { ...E.positionMetrics(t), counterparty: "HF" },
    { ...E.positionMetrics({ ...base, id: "f", product: "Future", name: "F", side: "Long", qty: 1, multiplier: 50, entry: 1, mark: 2 }), counterparty: "CCP" },
  ];
  const cps = [{ name: "HF", type: "Hedge fund", kind: "Bilateral", collateral: 400_000 }, { name: "CCP", type: "CCP", kind: "Cleared" }];
  const r = E.counterpartyStress(rows, cps, { vol: 0.2, haircut: 0.25, lgd: 0.5 });
  const hf = r.find((x) => x.key === "HF");
  const addOn = E.Z99 * 0.2 * Math.sqrt(10 / 252) * 11_000_000;
  close(hf.mtm, 1_000_000); close(hf.addOn, addOn); close(hf.collAfter, 300_000);
  close(hf.exposure, 1_000_000 + addOn - 300_000); close(hf.expectedLoss, hf.exposure * 0.5);
  close(r.find((x) => x.key === "CCP").exposure, 0);
  close(E.counterpartyStress(rows, [{ ...cps[0], collateral: 1e9 }, cps[1]], { vol: 0.2 }).find((x) => x.key === "HF").exposure, 0);
});

test("scenario book moves every mark by β × move, and its P&L change equals the linear shock", () => {
  const b = loadBook(), move = -0.1;
  const sb = E.scenarioBook(b, move);
  sb.forEach((p, i) => close(p.mark, b[i].mark * (1 + (b[i].beta ?? 1) * move)));
  const base0 = E.sumUp(b.map(E.positionMetrics)), shocked = E.sumUp(sb.map(E.positionMetrics));
  close(shocked.pnl - base0.pnl, E.shockPnl(b.map(E.positionMetrics), move), 1e-9);
  assert.equal(E.scenarioBook(b, 0), b);
});

test("beta VaR = z × σ/√252 × |Σ βΔ|", () => {
  close(E.betaVaR([{ betaDelta: 10_000_000 }, { betaDelta: -4_000_000 }], 0.16), E.Z99 * 0.16 / Math.sqrt(252) * 6_000_000);
});

test("client breakdown: hedges excluded, category shares sum to 1, every client categorised", () => {
  const rows = loadBook().map(E.positionMetrics), cb = E.clientBreakdown(rows, CLIENTS);
  close(cb.total, rows.filter((r) => r.client).reduce((a, r) => a + r.gross, 0));
  close(cb.byCategory.reduce((a, c) => a + c.share, 0), 1);
  assert.equal(cb.byCategory.length, E.CATEGORIES.length);
  for (const c of cb.byClient) assert.ok(E.CATEGORIES.includes(c.category), c.key);
  assert.ok(cb.hhi > 0 && cb.hhi < 1);
  close(E.hhi([1, 1, 1, 1]), 0.25);
});

test("network: each layer of edges carries the same gross (client trades and hedges reconcile)", () => {
  const rows = loadBook().map(E.positionMetrics), g = E.buildGraph(rows, CLIENTS, COUNTERPARTIES);
  const sum = (f) => g.edges.filter(f).reduce((a, e) => a + e.gross, 0);
  const total = rows.reduce((a, r) => a + r.gross, 0), clientGross = rows.filter((r) => r.client).reduce((a, r) => a + r.gross, 0);
  close(sum((e) => e.a.startsWith("counterparty:")), total);
  close(sum((e) => e.a.startsWith("product:")), total);
  close(sum((e) => e.a.startsWith("client:")), clientGross);
  const g2 = E.buildGraph(rows, CLIENTS, COUNTERPARTIES, { entities: false, underlyings: false });
  assert.ok(g2.nodes.every((n) => n.type !== "counterparty" && n.type !== "underlying"));
  close(g2.edges.reduce((a, e) => a + e.gross, 0), clientGross);
});

test("simulated book: one mark per index underlying across swaps and futures", () => {
  for (const p of loadBook()) if (p.underlying in MARKS && (p.product === "TRS" || p.product === "Future")) assert.equal(p.mark, MARKS[p.underlying], p.id);
});

test("composition shares sum to 1", () => {
  const rows = loadBook().map(E.positionMetrics);
  for (const k of ["product", "sector", "region"]) close(E.composition(rows, k).reduce((a, c) => a + c.share, 0), 1);
});

test("P&L history: daily sums to cumulative and equals β-weighted market move with no idio", () => {
  const b = [{ ...base, id: "a", product: "ETF", name: "A", side: "Long", qty: 1000, entry: 100, mark: 100, beta: 2 }];
  const days = [{ date: "2026-11-19", mkt: 0.01, idio: {} }, { date: "2026-11-20", mkt: -0.02, idio: {} }];
  const h = E.pnlHistory(b, days);
  close(h[0].daily, 100_000 * 2 * 0.01); close(h[1].daily, 100_000 * 2 * -0.02); close(h[1].cum, h[0].daily + h[1].daily);
});

test("shock P&L is linear in the move", () => {
  const rows = loadBook().map(E.positionMetrics);
  close(E.shockPnl(rows, 0.1), 10 * E.shockPnl(rows, 0.01));
});

test("simulated book is valid, deterministic and only uses known counterparties", () => {
  const b = loadBook();
  for (const p of b) assert.deepEqual(E.validate(p), [], p.id);
  const names = new Set(COUNTERPARTIES.map((c) => c.name)), clients = new Set(CLIENTS.map((c) => c.name));
  for (const p of b) assert.ok(names.has(p.counterparty), p.counterparty);
  for (const p of b) if (p.client) assert.ok(clients.has(p.client), p.client);
  for (const c of COUNTERPARTIES) if (c.client) assert.ok(clients.has(c.client), c.name);
  for (const cat of E.CATEGORIES) assert.ok(CLIENTS.some((c) => c.category === cat), cat);
  assert.deepEqual(simulatedReturns(b, 5), simulatedReturns(b, 5));
  assert.equal(businessDays("2026-11-23", 3).join(), "2026-11-19,2026-11-20,2026-11-23");
});

test("validation catches bad inputs", () => {
  assert.ok(E.validate({ product: "Future", name: "F", side: "Long", entry: 1, mark: 1, qty: 1, multiplier: 0 }).length);
  assert.ok(E.validate({ product: "TRS", name: "T", side: "Long", entry: 1, mark: 1 }).length);
});

test("layer graph: each layer of edges carries the gross of the rows that reach it", () => {
  const rows = loadBook().map((p) => ({ ...E.positionMetrics(p), category: p.client ? CLIENTS.find((c) => c.name === p.client).category : null, group: BENCHMARK_GROUPS[p.underlying] }));
  const g = E.layerGraph(rows, ["category", "product", "group"]);
  const total = rows.reduce((a, r) => a + r.gross, 0), clientGross = rows.filter((r) => r.category).reduce((a, r) => a + r.gross, 0);
  close(g.edges.filter((e) => e.a.startsWith("category:")).reduce((a, e) => a + e.gross, 0), clientGross);
  close(g.edges.filter((e) => e.a.startsWith("product:")).reduce((a, e) => a + e.gross, 0), total);
  close(g.nodes.filter((n) => n.type === "product").reduce((a, n) => a + n.gross, 0), total);
  for (const e of g.edges) close(e.gross, rows.filter((r) => e.ids.includes(r.id)).reduce((a, r) => a + r.gross, 0));
});

test("concentration curve: shares sorted largest first and cumulate to 1", () => {
  const c = E.concentrationCurve([{ key: "a", gross: 1 }, { key: "b", gross: 3 }, { key: "c", gross: 6 }]);
  assert.deepEqual(c.map((x) => x.key), ["c", "b", "a"]);
  close(c[0].share, 0.6); close(c[2].cum, 1);
});

test("every underlying in the book belongs to a benchmark group", () => {
  for (const p of loadBook()) assert.ok(BENCHMARK_GROUPS[p.underlying], p.underlying);
});

/* ---------- Global Exposure Map: geographic data model ---------- */
import { CLIENT_DOMICILE, COUNTERPARTY_DOMICILE, MARKET_GEO, GEO_PLACES } from "../public/delta-one-3d/sim-data.js";
const GEO = { client: CLIENT_DOMICILE, counterparty: COUNTERPARTY_DOMICILE, market: MARKET_GEO };

test("geography: every client, counterparty and underlying has a location; multi-country codes have a marker", () => {
  for (const c of CLIENTS) assert.ok(CLIENT_DOMICILE[c.name], c.name);
  for (const c of COUNTERPARTIES) assert.ok(COUNTERPARTY_DOMICILE[c.name], c.name);
  for (const p of loadBook()) assert.ok(MARKET_GEO[p.underlying], p.underlying);
  for (const code of Object.values(MARKET_GEO)) if (code.startsWith("X-")) assert.ok(GEO_PLACES[code]?.multi, code);
});

test("geography: each dimension reconciles to its own total and the dimensions stay separate", () => {
  const rows = loadBook().map(E.positionMetrics), total = rows.reduce((a, r) => a + r.gross, 0);
  const sum = (dim) => E.geoAggregate(rows, dim, GEO).reduce((a, g) => a + g.gross, 0);
  close(sum("market"), total); close(sum("counterparty"), total);
  close(sum("client"), rows.filter((r) => r.client).reduce((a, r) => a + r.gross, 0)); // hedges have no client domicile
  // a US-domiciled client trading Japanese exposure counts as Japan by market and USA by client domicile
  const t4 = rows.find((r) => r.id === "T4");
  assert.equal(E.geoOf(t4, "market", GEO), "JPN"); assert.equal(E.geoOf(t4, "client", GEO), "USA");
  // multi-country benchmarks are not allocated to countries
  assert.equal(E.geoOf(rows.find((r) => r.id === "T8"), "market", GEO), "X-GL");
});

/* ---------- 3D Earth: Asia coverage and classification ---------- */
import { ASIA_SUBREGIONS, MSCI_CLASS, SMALL_PLACES } from "../public/delta-one-3d/sim-data.js";
import { readFileSync } from "node:fs";
const WORLD_IDS = new Set(JSON.parse(readFileSync(new URL("../public/delta-one-3d/world.geo.json", import.meta.url))).features.map((f) => f.id));

test("every Asian country in the subregion list is selectable (boundary or point marker)", () => {
  const missing = Object.values(ASIA_SUBREGIONS).flat().filter((c) => !WORLD_IDS.has(c) && !SMALL_PLACES[c]);
  assert.deepEqual(missing, []);
});
test("Asian subregions do not overlap", () => {
  const all = Object.values(ASIA_SUBREGIONS).flat();
  assert.equal(new Set(all).size, all.length);
});
test("MSCI classification is separate from geography and has no double entries", () => {
  const all = Object.values(MSCI_CLASS).flat();
  assert.equal(new Set(all).size, all.length);
  assert.ok(MSCI_CLASS.Developed.includes("JPN") && MSCI_CLASS.Emerging.includes("CHN"));
  for (const k of Object.keys(MSCI_CLASS)) assert.ok(!(k in ASIA_SUBREGIONS));
});
test("small places have valid coordinates", () => {
  for (const [c, p] of Object.entries(SMALL_PLACES)) assert.ok(Math.abs(p.at[0]) <= 180 && Math.abs(p.at[1]) <= 90, c);
});
