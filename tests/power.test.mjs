// Power Intelligence tests: models validated against hand calculations; parsers on TEST-ONLY samples of NYISO formats.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deflateRawSync } from "node:zlib";
import * as M from "../public/power/models.js";
import * as S from "../lib/power/sources.mjs";
const close = (a, b, e = 1e-9, m = "") => assert.ok(Math.abs(a - b) <= e, `${m} ${a} vs ${b}`);

test("unit conversions: MW vs MWh, heat rate", () => {
  assert.equal(M.mwhFrom(100, 24), 2400); assert.equal(M.btuKwhToMmbtuMwh(7000), 7); assert.equal(M.mmbtuMwhToBtuKwh(10.5), 10500);
});
test("spark spreads and plant economics (hand-checked)", () => {
  assert.equal(M.sparkSpread(50, 7, 3), 29); assert.equal(M.cleanSparkSpread(50, 7, 3, 0.0531, 20), 50 - 21 - 7 * 0.0531 * 20); assert.equal(M.darkSpread(40, 10, 2.5), 15);
  const p = M.plantEconomics({ capMW: 500, heatRate: 7, fuelPrice: 3, power: 50, vom: 2, ef: 0.0531, carbonPrice: 0, hours: 8760, cf: 0.5, fixedKwYr: 20 });
  assert.equal(p.gen, 2190000); assert.equal(p.fuelMMBtu, 15330000); assert.equal(p.fuelCost, 45990000); assert.equal(p.revenue, 109500000);
  assert.equal(p.breakeven, 23); assert.equal(p.varMarginPerMWh, 27); close(p.varMargin, 27 * 2190000, 1e-6); assert.equal(p.fixed, 10000000); close(p.contribution, 27 * 2190000 - 1e7, 1e-6);
});
test("power balance residual", () => {
  const b = M.powerBalance({ generation: 1000, demand: 900, imports: 50, exports: 100, charge: 30, discharge: 10, losses: 20 });
  assert.equal(b.required, 990); assert.equal(b.residual, 10); assert.equal(b.surplus, 10); assert.equal(b.shortfall, 0); assert.equal(b.adjustment, -10);
});
const fleet = [
  { name: "Nuclear", tech: "Nuclear", cap: 1000, avail: 1, heatRate: 10.4, fuelPrice: 0.7, vom: 2, ef: 0, carbonPrice: 0 },
  { name: "CCGT", tech: "Gas CC", cap: 800, avail: 1, heatRate: 7, fuelPrice: 3, vom: 2, ef: 0.0531, carbonPrice: 0 },
  { name: "CT", tech: "Gas CT", cap: 400, avail: 1, heatRate: 10, fuelPrice: 3, vom: 4, ef: 0.0531, carbonPrice: 0 },
];
test("merit-order dispatch: marginal unit, price, cost, shortage, imports", () => {
  const d = M.dispatch(fleet, 1500);
  assert.equal(d.marginal.name, "CCGT"); assert.equal(d.price, 23); close(d.cost, 1000 * 9.28 + 500 * 23, 1e-9);
  assert.deepEqual(d.mix, { Nuclear: 1000, "Gas CC": 500 }); assert.equal(d.unserved, 0);
  const s = M.dispatch(fleet, 2500); assert.equal(s.unserved, 300); assert.equal(s.price, null, "no arbitrary cap substituted");
  assert.equal(M.dispatch(fleet, 1500, 600).price, 9.28); assert.equal(M.dispatch(fleet, 1800).price, 23, "demand exactly at a capacity boundary prices at the last dispatched unit");
  assert.equal(M.dispatch(fleet.map((u) => ({ ...u, carbonPrice: 100 })), 1500).steps[1].mc, 7 * 3 + 2 + 7 * 0.0531 * 100);
});
test("two-node LMP: uncongested, binding line, infeasible", () => {
  const n = { dA: 500, capA: 600, mcA: 40, dB: 0, capB: 1000, mcB: 20 };
  const u = M.twoNode({ ...n, lineCap: 800 }); assert.equal(u.f, 500); assert.equal(u.binding, false); assert.equal(u.lmpA, 20); assert.equal(u.lmpB, 20); assert.equal(u.spread, 0);
  const c = M.twoNode({ ...n, lineCap: 300 }); assert.equal(c.f, 300); assert.equal(c.gA, 200); assert.equal(c.binding, true); assert.equal(c.lmpA, 40); assert.equal(c.lmpB, 20); assert.equal(c.spread, 20); assert.equal(c.rent, 6000); assert.equal(c.cost, 200 * 40 + 300 * 20);
  const x = M.twoNode({ ...n, dA: 1200, lineCap: 300 }); assert.equal(x.feasible, false); assert.equal(x.shortfallA, 300);
  const edge = M.twoNode({ ...n, dA: 900, lineCap: 300 }); assert.equal(edge.lmpA, null, "local capacity exhausted: next MW cannot be served");
});
test("duck curve battery: energy conservation, SOC and power limits, flexible demand", () => {
  const demand = Array.from({ length: 24 }, (_, h) => 1000 + 300 * Math.sin(((h - 8) / 24) * 2 * Math.PI)), solar = Array.from({ length: 24 }, (_, h) => (h >= 7 && h <= 18 ? 900 * Math.sin(((h - 7) / 11) * Math.PI) : 0));
  const o = { demand, solar, wind: Array(24).fill(100), batP: 200, batE: 800, batEff: 0.81, socStart: 0.5 };
  const r = M.duckCurve(o);
  const inE = r.charge.reduce((a, b) => a + b, 0) * 0.9, outE = r.discharge.reduce((a, b) => a + b, 0) / 0.9;
  close(r.soc[23] - r.socStart, inE - outE, 1e-6, "SOC change = Σc·√η − Σd/√η");
  for (let h = 0; h < 24; h++) { assert.ok(r.soc[h] >= -1e-9 && r.soc[h] <= 800 + 1e-9); assert.ok(r.charge[h] <= 200 + 1e-9 && r.discharge[h] <= 200 + 1e-9); assert.ok(!(r.charge[h] > 0 && r.discharge[h] > 0)); }
  const base = M.duckCurve({ ...o, batP: 0, batE: 0 }), sh = M.duckCurve({ ...o, batP: 0, batE: 0, shiftMWh: 500 }), add = M.duckCurve({ ...o, batP: 0, batE: 0, addMWh: 500 });
  const tot = (x) => x.demand.reduce((a, b) => a + b, 0);
  close(tot(sh), tot(base), 1e-6, "shift conserves energy"); close(tot(add), tot(base) + 500, 1e-6, "added flexible load is new energy");
  assert.ok(r.peak <= base.peak + 1e-9, "battery does not raise the peak");
});
test("data center: IT vs facility capacity and annual cost", () => {
  const d = M.dataCenter({ itMW: 100, util: 0.8, pue: 1.25, hours: 8760, price: 60, transmission: 5, demandKwMonth: 10, capacityMwDay: 100, backupKwYr: 20 });
  assert.equal(d.peakMW, 125); assert.equal(d.avgMW, 100); assert.equal(d.mwh, 876000); assert.equal(d.energy, 52560000);
  assert.equal(d.demandCharges, 125000 * 10 * 12); assert.equal(d.capacity, 125 * 100 * 365); assert.equal(d.backup, 125000 * 20); close(d.delivered, d.total / 876000);
});
test("trading payoffs and hedge signs", () => {
  assert.equal(M.virtualPnl("inc", 10, 50, 40), 100); assert.equal(M.virtualPnl("dec", 10, 50, 40), -100);
  assert.equal(M.heatRateCall(60, 3, 10, 2), 28); assert.equal(M.heatRateCall(20, 3, 10), 0); assert.equal(M.ftrPayoff(50, 12, 2, 24), 12000);
  const h = M.consumerHedge({ expected: 100, actual: 110, hedgeVol: 100, fwd: 50, da: 70, rt: 90, basis: 5 });
  assert.equal(h.physical, 100 * 75 + 10 * 95); assert.equal(h.payoff, 2000, "long forward pays when DA > forward"); assert.equal(h.effective, 8450 - 2000); assert.equal(h.residualVol, 10); assert.equal(h.basisExposure, 550);
  const g = M.generatorHedge({ q: 100, heatRate: 7, power: 30, gas: 5, fwdPower: 50, fwdGas: 3 });
  assert.equal(g.gasQty, 700); assert.equal(g.ratio, 7); assert.equal(g.locked, 100 * (50 - 7 * 3)); assert.equal(g.lockedPerMWh, 29);
});
test("NPV, IRR, annuity", () => {
  close(M.irr([-100, 110]), 0.1, 1e-9); close(M.irr([-100, 0, 121]), 0.1, 1e-9); assert.equal(M.irr([100, 100]), null);
  close(M.npv(0.1, [110]), 100, 1e-9); close(M.annuity(1000, 0.05, 10), 129.5045749654567, 1e-9); assert.equal(M.annuity(1000, 0, 10), 100);
});
test("project finance: project vs equity cash flows, DSCR, IDC, break-even", () => {
  const p = { capex: 1000e6, buildYears: 2, debtPct: 0.6, rate: 0.06, tenor: 15, amort: "annuity", capMW: 500, cf: 0.6, ppaPrice: 60, merchantPrice: 50, ppaYears: 10, fuelMWh: 21, vom: 2, fixedKwYr: 20, maintCapex: 5e6, tax: 0.21, life: 25, discount: 0.08 };
  const r = M.projectFinance(p);
  close(r.idc, 0.06 * (300e6 / 2) + 0.06 * (300e6 + 9e6 + 300e6 / 2), 1e-3, "IDC"); close(r.debtAtCod, 600e6 + r.idc, 1e-3);
  assert.equal(r.projCF.length, 27); assert.equal(r.projCF[0], -500e6); assert.equal(r.eqCF[0], -200e6, "equity funds 40% of capex");
  const y1 = r.rows[2]; close(y1.revenue, 500 * 8760 * 0.6 * 60, 1e-3); close(y1.ebitda, y1.revenue - 2628000 * 23 - 10e6, 1e-3); close(y1.dscr, y1.cfads / y1.ds, 1e-12);
  close(r.rows.at(-1).debtBal, 0, 1e-3); assert.ok(r.projectIRR > 0 && r.equityIRR !== r.projectIRR);
  close(M.npv(p.discount, r.projCF), r.projectNPV, 1e-6);
  const be = M.breakevenPrice(p); close(M.projectFinance({ ...p, ppaPrice: be, merchantPrice: be }).projectNPV, 0, 1);
});
test("empirical risk keeps negatives and zeros", () => {
  const xs = [-20, 0, 10, 20, 30, 40, 50, 60, 70, 500]; const s = M.stats(xs);
  assert.equal(s.negatives, 1); assert.equal(s.zeros, 1); assert.equal(s.min, -20); close(M.quantile(xs, 0.5), 35);
  const v = M.varEs(xs, 0.9); close(v.var, 113); assert.equal(v.es, 500);
});
test("New York time: DST boundaries and explicit zone", () => {
  assert.equal(new Date(M.nyToUtc("07/01/2026 00:00")).toISOString(), "2026-07-01T04:00:00.000Z");
  assert.equal(new Date(M.nyToUtc("01/15/2026 13:00")).toISOString(), "2026-01-15T18:00:00.000Z");
  assert.equal(new Date(M.nyToUtc("03/08/2026 01:00")).toISOString(), "2026-03-08T06:00:00.000Z"); // before spring-forward
  assert.equal(new Date(M.nyToUtc("03/08/2026 03:00")).toISOString(), "2026-03-08T07:00:00.000Z");
  assert.equal(new Date(M.nyToUtc("11/01/2026 01:00", "EDT")).toISOString(), "2026-11-01T05:00:00.000Z");
  assert.equal(new Date(M.nyToUtc("11/01/2026 01:00", "EST")).toISOString(), "2026-11-01T06:00:00.000Z");
});
const DA = `"Time Stamp","Name","PTID","LBMP ($/MWHr)","Marginal Cost Losses ($/MWHr)","Marginal Cost Congestion ($/MWHr)"
"11/01/2026 00:00","N.Y.C.",61761,35.10,1.20,-4.50
"11/01/2026 01:00","N.Y.C.",61761,-3.25,0.10,0.00
"11/01/2026 01:00","N.Y.C.",61761,0.00,0.00,0.00
"11/01/2026 02:00","N.Y.C.",61761,,0.00,0.00
`;
test("NYISO parser: fall-back day, negative and zero prices kept, congestion sign, blanks not filled", () => {
  const r = S.parseNyiso(DA, "da");
  assert.equal(r.length, 4); assert.equal(r[1].t, "2026-11-01T05:00:00.000Z"); assert.equal(r[2].t, "2026-11-01T06:00:00.000Z", "repeated 01:00 is the EST hour");
  assert.equal(r[1].lbmp, -3.25); assert.equal(r[2].lbmp, 0); assert.equal(r[3].lbmp, null); assert.equal(r[0].congestion, 4.5);
  const load = S.parseNyiso(`"Time Stamp","Time Zone","Name","PTID","Load"\n"11/01/2026 01:55:00","EST","N.Y.C.",61761,4123.5\n`, "load");
  assert.equal(load[0].t, "2026-11-01T06:55:00.000Z"); assert.equal(load[0].mw, 4123.5);
});
function zip(name, text) {
  const data = deflateRawSync(Buffer.from(text)), n = Buffer.from(name), lh = Buffer.alloc(30), cd = Buffer.alloc(46), e = Buffer.alloc(22);
  lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(text.length, 22); lh.writeUInt16LE(n.length, 26);
  cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(8, 10); cd.writeUInt32LE(data.length, 20); cd.writeUInt32LE(text.length, 24); cd.writeUInt16LE(n.length, 28); cd.writeUInt32LE(0, 42);
  const cdOff = 30 + n.length + data.length; e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(1, 8); e.writeUInt16LE(1, 10); e.writeUInt32LE(46 + n.length, 12); e.writeUInt32LE(cdOff, 16);
  return Buffer.concat([lh, n, data, cd, n, e]);
}
test("NYISO loader: daily CSV, then monthly ZIP fallback; failures not cached; bad input rejected", async () => {
  const z = zip("20260915damlbmp_zone.csv", DA.replace(/11\/01\/2026/g, "09/15/2026"));
  assert.equal(S.unzipEntry(z, "20260915damlbmp_zone.csv").split("\n")[0].slice(0, 12), '"Time Stamp"');
  const calls = [];
  const fake = async (url) => { calls.push(url); if (url.endsWith("20260915damlbmp_zone.csv")) return { ok: false, status: 404 }; if (url.endsWith("20260901damlbmp_zone_csv.zip")) return { ok: true, status: 200, arrayBuffer: async () => z }; return { ok: false, status: 500 }; };
  const r = await S.handle("nyiso", new URLSearchParams("kind=da&date=20260915"), fake);
  assert.equal(r.status, 200); assert.equal(r.body.via, "monthly ZIP archive"); assert.equal(r.body.market, "NYISO"); assert.equal(r.body.unit, "$/MWh"); assert.ok(r.body.retrieved); assert.equal(r.body.records[0].loc, "N.Y.C.");
  assert.equal((await S.handle("nyiso", new URLSearchParams("kind=da&date=2026-09-15"), fake)).status, 400);
  assert.equal((await S.handle("nyiso", new URLSearchParams("kind=xx&date=20260915"), fake)).status, 400);
  const bad = await S.handle("nyiso", new URLSearchParams("kind=rt&date=20260914"), fake); assert.equal(bad.status, 502);
  const n = calls.length; await S.handle("nyiso", new URLSearchParams("kind=rt&date=20260914"), fake); assert.ok(calls.length > n, "errors are retried");
  assert.equal((await S.handle("eia-plants", new URLSearchParams("state=NY"), fake)).status, process.env.EIA_API_KEY ? 502 : 501);
});
test("routes: Terminal → Energy → Power Intelligence; members-only; Delta One untouched", () => {
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  assert.match(cfg, /'\/terminal\/energy\/power'/); assert.match(cfg, /\/terminal\/energy\/power\/:ws\(regions\|generation\|dispatch\|congestion\|storage\|data-centers\|trading\|project-finance\|risk[|)]/);
  const term = readFileSync(new URL("../public/terminal/index.html", import.meta.url), "utf8");
  assert.ok(term.includes('<div class="side-h">Energy</div>') && term.includes('href="/terminal/energy/power"'));
  for (const g of ["Global Macro", "Space", "Climate", "Delta One"]) assert.ok(term.includes(`<div class="side-h">${g}</div>`), g);
  assert.match(readFileSync(new URL("../public/power/index.html", import.meta.url), "utf8"), /simba\.beta\.in/);
});
