// Power Equity / 3D infrastructure tests. SEC payloads below are TEST-ONLY samples in SEC's companyfacts shape.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as Q from "../public/power/equity.js";
import * as R from "../public/power/registry.js";
import * as SEC from "../lib/power/sec.mjs";
const close = (a, b, e = 1e-9, m = "") => assert.ok(Math.abs(a - b) <= e, `${m} ${a} vs ${b}`);
const data = (f) => JSON.parse(readFileSync(new URL(`../public/power/data/${f}`, import.meta.url)));

test("attributable MW is ownership-weighted and point-in-time", () => {
  const gens = [{ id: "U1", capMW: 1000 }, { id: "U2", capMW: 500 }];
  const own = [{ gen: "U1", owner: "A", pct: 0.9, from: "2020-01-01", source: "s" }, { gen: "U1", owner: "B", pct: 0.1, from: "2020-01-01", source: "s" },
    { gen: "U2", owner: "A", pct: 1, from: "2020-01-01", to: "2024-06-01", source: "s" }, { gen: "U2", owner: "C", pct: 1, from: "2024-06-01", source: "s" }];
  assert.equal(Q.attributableMW(gens, own, "A", "2023-01-01").mw, 1400);
  assert.equal(Q.attributableMW(gens, own, "A", "2025-01-01").mw, 900, "asset sale respected");
  assert.equal(Q.attributableMW(gens, own, "B", "2025-01-01").mw, 100, "JV partner gets its share only");
  assert.equal(Q.attributableMW(gens, own, "A", "2019-01-01").mw, 0, "no ownership before effective date");
  assert.ok(Q.attributableMW(gens, [...own, { gen: "U1", owner: "D", pct: 0.2, from: "2020-01-01", source: "s" }], "A", "2023-01-01").warnings.length);
});
test("facility de-duplication and probability-weighted load", () => {
  assert.equal(Q.dedupeFacilities([{ campus: null }, { campus: 3 }, { campus: null }]).length, 2);
  assert.deepEqual(Q.expectedLoad([{ mw: 100, p: 0.5 }, { mw: 200, p: 0.25 }, { mw: 50, p: null }]), { mw: 100, excluded: 1 });
});
test("business-model sensitivities are distinct and hand-checked", () => {
  const m = Q.merchant({ genMWh: 1e6, powerHedge: 0.7, dPower: 10, gasGenMWh: 4e5, heatRate: 7, gasHedge: 0.5, dGas: 1 });
  close(m.dRevenue, 3e6, 1e-6); close(m.dFuel, 1.4e6, 1e-6); close(m.dEBITDA, 1.6e6, 1e-6);
  const r = Q.regulated({ rateBase: 10e9, equityRatio: 0.5, roe: 0.1, capex: 1e9, lagShare: 0, debtCost: 0.05 });
  assert.equal(r.netIncome, 5e8); close(r.dNetIncome, 5e7, 1e-3, "full recovery: +capex × equity × ROE");
  const lag = Q.regulated({ rateBase: 10e9, equityRatio: 0.5, roe: 0.1, capex: 1e9, lagShare: 1, debtCost: 0.05 }); assert.ok(lag.dNetIncome < 0, "regulatory lag costs financing");
  assert.equal(Q.gasProducer({ production: 1e9, hedge: 0.6, dGas: 0.5 }).dRevenue, 2e8);
  close(Q.midstream({ volume: 100, dVolumePct: 0.1, contracted: 0.8, tariff: 2, margin: 0.6 }).dRevenue, 4, 1e-9, "only uncontracted volume moves");
  assert.equal(Q.equipment({ dOrders: 1000, conversion: 0.4, margin: 0.2 }).dEBITDA, 80);
  assert.equal(Q.dcOperator({ mwh: 1e6, hedge: 0.5, dPower: 10, revenue: 1e8, dRevenuePct: 0 }).dEBITDA, -5e6);
});
test("EV to equity bridge subtracts net debt and other claims", () => {
  assert.deepEqual(Q.evBridge({ ebitda: 100, multiple: 10, netDebt: 300, otherClaims: 50, shares: 65 }), { ev: 1000, equity: 650, perShare: 10 });
});
test("tornado ranks by swing", () => {
  const t = Q.tornado((x) => x.a * 2 + x.b, { a: 10, b: 10 }, ["a", "b"], 0.1);
  assert.equal(t[0].key, "a"); close(t[0].swing, 4); close(t[1].swing, 2);
});
test("screener: within-group z-scores, missing data excluded not zeroed, coverage reported", () => {
  const rows = [{ ticker: "A", group: "g1", factors: { x: 1, y: 5 } }, { ticker: "B", group: "g1", factors: { x: 3, y: null } }, { ticker: "C", group: "g2", factors: { x: 100, y: 1 } }, { ticker: "D", group: "g2", factors: { x: 200, y: 3 } }];
  const s = Q.screen(rows, { x: { weight: 1, dir: 1 }, y: { weight: 1, dir: -1 } });
  const B = s.find((r) => r.ticker === "B"); assert.equal(B.z.y, null); assert.equal(B.coverage, 0.5); close(B.score, B.z.x);
  close(s.find((r) => r.ticker === "D").z.x, s.find((r) => r.ticker === "B").z.x, 1e-12, "scale-free across groups");
});
test("performance metrics, turnover, event study timing, rolling beta", () => {
  const p = Q.perf([0.1, -0.5, 0.2], 252); close(p.cumulative, 1.1 * 0.5 * 1.2 - 1); close(p.maxDrawdown, -0.5);
  assert.deepEqual(Q.turnover({ A: 0.5, B: 0.5 }, { A: 1 }, 10), { turnover: 0.5, cost: 0.001 });
  const st = [["2025-06-02", 0.01], ["2025-06-03", 0.05], ["2025-06-04", -0.01]], bm = [["2025-06-02", 0.0], ["2025-06-03", 0.01], ["2025-06-04", 0.0]];
  const e = Q.eventStudy(st, bm, { date: "2025-06-03" }, 0, 1); assert.equal(e.eventDay, "2025-06-03"); close(e.car, 0.04 - 0.01);
  assert.equal(Q.eventStudy(st, bm, { date: "2025-06-03", afterClose: true }, 0, 0).eventDay, "2025-06-04", "after-close news starts next session");
  assert.equal(Q.eventStudy(st, bm, { date: "2025-06-01" }, 0, 0).eventDay, "2025-06-02", "weekend event → next trading day");
  const r = Q.rolling([1, 2, 3, 4], [2, 4, 6, 8], 3); close(r[0].beta, 2); close(r[0].corr, 1);
  assert.deepEqual(Q.returns([["a", 100], ["b", 110]]), [["b", 0.10000000000000009]]);
});
const FACTS = { entityName: "Test Power Co", facts: { "us-gaap": {
  OperatingIncomeLoss: { units: { USD: [{ start: "2023-01-01", end: "2023-12-31", val: 100, form: "10-K", fp: "FY", filed: "2024-02-20", accn: "a1" }, { start: "2023-01-01", end: "2023-12-31", val: 95, form: "10-K", fp: "FY", filed: "2025-02-20", accn: "a2" }, { start: "2023-10-01", end: "2023-12-31", val: 30, form: "10-K", fp: "FY", filed: "2024-02-20", accn: "a1" }, { start: "2024-01-01", end: "2024-12-31", val: 120, form: "10-K", fp: "FY", filed: "2025-02-20", accn: "a2" }] } },
  DepreciationDepletionAndAmortization: { units: { USD: [{ start: "2023-01-01", end: "2023-12-31", val: 50, form: "10-K", fp: "FY", filed: "2024-02-20", accn: "a1" }, { start: "2024-01-01", end: "2024-12-31", val: 55, form: "10-K", fp: "FY", filed: "2025-02-20", accn: "a2" }] } },
  NetCashProvidedByUsedInOperatingActivities: { units: { USD: [{ start: "2024-01-01", end: "2024-12-31", val: 200, form: "10-K", fp: "FY", filed: "2025-02-20", accn: "a2" }] } },
  PaymentsToAcquirePropertyPlantAndEquipment: { units: { USD: [{ start: "2024-01-01", end: "2024-12-31", val: 80, form: "10-K", fp: "FY", filed: "2025-02-20", accn: "a2" }] } } } } };
test("XBRL extraction: annual only, first-reported value kept, revisions flagged, derived EBITDA/FCF", () => {
  const oi = Q.annualFacts(FACTS, "operatingIncome");
  assert.equal(oi.tag, "us-gaap:OperatingIncomeLoss"); assert.equal(oi.rows.length, 2);
  assert.equal(oi.rows[0].val, 100, "point-in-time: first filing"); assert.equal(oi.rows[0].revised, true); assert.equal(oi.rows[0].filed, "2024-02-20");
  const x = SEC.extract(FACTS); assert.deepEqual(x.derived.ebitda, [{ end: "2023-12-31", val: 150 }, { end: "2024-12-31", val: 175 }]); assert.deepEqual(x.derived.fcf, [{ end: "2024-12-31", val: 120 }]);
  assert.equal(Q.annualFacts(FACTS, "revenue"), null, "missing concept stays missing");
});
test("SEC loader: ticker resolution, unresolved tickers, user agent, caching", async () => {
  const calls = [];
  const fake = async (url, o) => { calls.push([url, o.headers["User-Agent"]]); if (url.endsWith("company_tickers.json")) return { ok: true, json: async () => ({ 0: { cik_str: 1868275, ticker: "CEG", title: "Constellation Energy Corp" } }) }; if (url.includes("CIK0001868275")) return { ok: true, json: async () => FACTS }; return { ok: false, status: 404 }; };
  const r = await SEC.facts("ceg", fake); assert.equal(r.resolved, true); assert.equal(r.cik, 1868275); assert.equal(r.entity, "Test Power Co");
  assert.ok(calls.every(([, ua]) => /\(.+@.+\)/.test(ua)), "declared contact in User-Agent");
  assert.equal((await SEC.facts("ZZZZ", fake)).resolved, false);
  const n = calls.length; await SEC.facts("CEG", fake); assert.equal(calls.length, n, "cached");
  await assert.rejects(SEC.facts("bad ticker!", fake));
});
test("registry: unique tickers, every contract and event sourced, undisclosed prices stay null", () => {
  const t = R.UNIVERSE.map((u) => u.ticker); assert.equal(new Set(t).size, t.length); assert.equal(t.length, 38);
  for (const c of R.CONTRACTS) { assert.match(c.source, /^https:\/\//); assert.equal(c.price, null); assert.ok(c.announced && c.mw > 0); }
  for (const e of R.EVENTS) { assert.match(e.source, /^https:\/\//); assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/); assert.ok(e.mechanism && e.uncertainty && e.relation); }
});
test("data layers: provenance, licences, coordinates, de-dup links", () => {
  const man = data("MANIFEST.json");
  for (const [f, m] of Object.entries(man)) { assert.ok(m.license && m.built && m.title, f); }
  assert.match(man["dc-existing.json"].license, /ODbL/); assert.match(man["dc-projected.json"].license, /CC BY 4\.0/); assert.match(man["plants-gppd.json"].license, /CC BY 4\.0/);
  const dc = data("dc-existing.json"); assert.ok(dc.rows.length > 1500);
  for (const r of dc.rows) { assert.ok((r[7] > -125 && r[7] < -66 && r[8] > 24 && r[8] < 50) || (r[5] === "PR" && r[8] > 17 && r[8] < 19), `US location ${r[1]} ${r[5]}`); if (r[9] != null) assert.equal(dc.rows[r[9]][3], "campus"); }
  const pl = data("plants-gppd.json"); const ids = new Set(); for (const r of pl.rows) { assert.ok(!ids.has(r[0]), "duplicate plant id"); ids.add(r[0]); if (r[5] != null) assert.ok(Math.abs(r[5]) <= 180 && Math.abs(r[6]) <= 90); }
  for (const c of R.CONTRACTS) if (c.gppd) assert.ok(ids.has(c.gppd), c.id);
  const pj = data("dc-projected.json"); assert.equal(Object.keys(pj.scenarios).length, 20); assert.match(pj.meta.classification, /Modelled/);
});
test("routes: new workspaces under Terminal → Energy → Power Intelligence", () => {
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  for (const r of ["infrastructure", "data-center-atlas", "plant-atlas", "exposure", "equities"]) assert.ok(cfg.includes(r), r);
  assert.match(cfg, /\/terminal\/energy\/power\/equities\/:sub/);
  assert.match(cfg, /'\/terminal\/energy\/power-360'/); assert.match(cfg, /\/terminal\/energy\/power-360\/:path\*/);
  const term = readFileSync(new URL("../public/terminal/index.html", import.meta.url), "utf8"); assert.ok(term.includes('href="/terminal/energy/power-360"><i>360</i><span>Power 360</span>'), "Power 360 sidebar tab");
});

test("every browser module parses (guards against silent 3D fallbacks)", async () => {
  const { spawnSync } = await import("node:child_process"), { readdirSync } = await import("node:fs");
  for (const dir of ["power", "space", "global-macro"]) for (const f of readdirSync(new URL(`../public/${dir}/`, import.meta.url)).filter((x) => x.endsWith(".js"))) {
    const r = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: readFileSync(new URL(`../public/${dir}/${f}`, import.meta.url)) });
    assert.equal(r.status, 0, `${dir}/${f}: ${r.stderr}`);
  }
});
