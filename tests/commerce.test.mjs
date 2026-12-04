// SIMBA AIR + PICN shared layer: registry, contract library, pricing & negotiation engine, transaction economics. Offline.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
const E = await import("../public/commerce/entities.js");
const K = await import("../public/commerce/contracts.js");
const P = await import("../public/commerce/pricing.js");
const T = await import("../public/commerce/txecon.js");
const close = (a, b, tol, m = "") => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b}`);

test("shared registry: unique standardized IDs, resolvable references, provenance on every record", () => {
  assert.deepEqual(E.validate(), []);
  for (const c of E.COMPANIES) { assert.match(c.id, /^CO-[A-Z0-9]+$/); assert.ok(c.src); }
  for (const i of E.INDUSTRIES) assert.match(i.id, /^IND-/);
  for (const f of E.FACILITIES) assert.match(f.id, /^FAC-[A-Z]{3}$/);
  assert.equal(E.byIcao("DAL").id, "CO-DAL"); assert.equal(E.byTicker("ual").id, "CO-UAL"); assert.ok(E.isAviation(E.byId("CO-PANYNJ")));
  assert.equal(new Set(E.COMPANIES.map((c) => c.name)).size, E.COMPANIES.length, "no duplicate company records");
});
test("contract library: NYS–AmEx case study is cited, classified, and never fills missing terms", () => {
  const c = K.contract("CT-NYS-AXP-PS69501");
  assert.equal(c.type, "merchant_acceptance"); assert.deepEqual(c.parties, ["CO-NYSOGS", "CO-AXP"]);
  for (const k of c.clauses) { assert.ok(k.section && k.heading && k.src.startsWith("https://online.ogs.ny.gov/"), k.id); assert.ok(K.CATEGORIES[k.category], k.id); assert.equal(k.verified, false); assert.equal(k.extraction, "machine-extracted"); }
  const rates = c.clauses.find((k) => k.id === "c1b").values; assert.equal(rates.nonCPC, 0.0215); assert.equal(rates.CPC, 0.0205); assert.equal(rates.prepaid, 0.0115);
  for (const cat of ["pricing", "settlement", "chargebacks", "fees", "amendments", "obligations"]) assert.ok(c.clauses.some((k) => k.category === cat), cat);
  assert.ok(c.notStated.some((x) => /Gateway Fee amounts/.test(x)));
  assert.ok(Object.keys(K.CONTRACT_TYPES).includes("cardmember") && Object.keys(K.CONTRACT_TYPES).includes("loyalty_terms"));
  const cmp = K.compare(c, c); assert.ok(cmp.filter((r) => r.status === "both").length >= 8);
  const ob = K.obligations(c, "2026-12-04"); assert.ok(ob.some((o) => o.date === "2026-11-15" && o.past));
});
test("clause tools: PII screening, segmentation, tagging, word diff", () => {
  assert.deepEqual(K.piiScan("Rate 2.15% within 30 days"), []);
  assert.ok(K.piiScan("pay 4111 1111 1111 1111 now").includes("possible card number"));
  assert.ok(K.piiScan("SSN 123-45-6789").includes("possible SSN"));
  const s = K.segment("1. Scope\nCovers acceptance.\n2. Discount Rate\nThe Discount Rate is 2.15% and fees are due within 30 days.\n3. Chargebacks\nChargeback rights apply.");
  assert.deepEqual(s.map((x) => x.category), ["scope", "pricing", "chargebacks"]); assert.deepEqual(s[1].values, { percent: [0.0215], days: [30] });
  assert.deepEqual(K.diffWords("rate is 2.15%", "rate is 2.05%").map((x) => x.op), ["=", "-", "+"]);
});
test("pricing engine: structures, incentives, float, provider contribution", () => {
  const p = { volume: 1e8, txns: 1e6 };
  close(P.merchantCost({ type: "mdr", rate: 0.02 }, p).net, 2e6, 1e-6);
  close(P.merchantCost({ type: "icpp", interchange: 0.015, scheme: 0.001, markup: 0.002, markupPerTxn: 0.05 }, p).net, 1e8 * 0.018 + 5e4, 1e-6);
  assert.equal(P.tieredFee(150, [{ upTo: 100, rate: 0.02 }, { upTo: null, rate: 0.01 }]), 2.5); assert.equal(P.tieredFee(150, [{ upTo: 100, rate: 0.02 }, { upTo: null, rate: 0.01 }], "cliff"), 1.5);
  const m = P.merchantCost({ type: "mdr", rate: 0.02 }, { ...p, crossBorderShare: 0.1, crossBorderFee: 0.01, settlementDays: 2, costOfCapital: 0.0365, rebateRate: 0.001, signingBonus: 5e5, termYears: 5 });
  close(m.parts.crossBorder, 1e5, 1e-6); close(m.parts.float, 1e8 * 2 / 365 * 0.0365, 1e-6); close(m.incentives, 1e5 + 1e5, 1e-6);
  const pc = P.providerContribution({ type: "mdr", rate: 0.02 }, p, { passThrough: 0.012, processingPerTxn: 0.03, lossRate: 0.0005, collectDays: 20, costOfFunds: 0.05, fixedCost: 1e5 });
  close(pc.contribution, 2e6 - 1.2e6 - 3e4 - 5e4 - 1e8 * 20 / 365 * 0.05 - 1e5, 1e-6);
  close(P.npv(() => 110, 1, 0.1), 100, 1e-9);
});
test("negotiation: ZOPA bounds are consistent with surpluses; concessions ranked by value/cost", () => {
  const s = { type: "mdr", rate: 0.0215 }, p = { volume: 1e9, txns: 2e6 }, prov = { passThrough: 0.012, processingPerTxn: 0.03 }, z = P.zopa(s, p, prov, { altEffRate: 0.019, switchingCost: 2e6, termYears: 5 }, { hurdle: 1e6 });
  assert.ok(z.exists); close(z.surplusAt(z.providerMin).provider, 0, 1); close(z.surplusAt(z.merchantMax).merchant, 0, 1e-3);
  close(z.merchantMax, 0.019 + 4e5 / 1e9, 1e-12);
  const none = P.zopa(s, p, prov, { altEffRate: 0.01 }, { hurdle: 1e6 }); assert.equal(none.exists, false);
  const r = P.rankConcessions([{ name: "a", cost: 10, value: 10 }, { name: "b", cost: 1, value: 5 }, { name: "c", cost: 0, value: 1 }]); assert.deepEqual(r.map((x) => x.name), ["c", "b", "a"]);
  const d = P.dealNPV(s, p, prov, { years: 3, growth: 0, rate: 0 }); close(-d.merchantNPV, 3 * 0.0215 * 1e9, 1e-3);
});
test("transaction economics: reported → modeled with labelled kinds; ranges ordered", () => {
  const a = T.vals(T.AVIATION_DEFAULTS), r = T.aviation({ revenue: 1e10 }, a), L = Object.fromEntries(r.lines.map((x) => [x.k, x]));
  assert.equal(L.revenue.kind, "reported"); assert.equal(L.total.kind, "modeled");
  close(L.ticketCard.v, 1e10 * a.passengerShare * (a.directShare * a.cardDirect + a.agencyShare * a.cardAgency + a.airportShare * a.cardAirport), 1);
  const g = T.range("aviation", { revenue: 1e10 }, a); assert.ok(g.low.total < g.base.total && g.base.total < g.high.total);
  for (const t of ["retail", "fuel", "government"]) assert.ok(T.TEMPLATES[t]({ revenue: 1e9 }, T.vals(T.DEFAULTS[t])).total > 0, t);
  for (const i of E.INDUSTRIES.filter((x) => x.template)) assert.ok(T.DEFAULTS[i.template], i.id);
});
test("routes, navigation, reference data and module syntax", () => {
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  assert.match(cfg, /'\/terminal\/air'/); assert.match(cfg, /'\/terminal\/picn'/);
  const term = readFileSync(new URL("../public/terminal/index.html", import.meta.url), "utf8"); assert.match(term, /href="\/terminal\/air"/); assert.match(term, /href="\/terminal\/picn"/);
  for (const a of ["air", "picn"]) { const h = readFileSync(new URL(`../public/${a}/index.html`, import.meta.url), "utf8"); assert.match(h, /simba\.beta\.in/); assert.match(h, /noindex/); }
  const ap = JSON.parse(readFileSync(new URL("../public/air/data/airports.json", import.meta.url))); assert.ok(ap.rows.length > 3000 && ap.rows.some((r) => r[0] === "JFK"));
  const rt = JSON.parse(readFileSync(new URL("../public/air/data/routes.json", import.meta.url))); for (const c of E.COMPANIES.filter((x) => x.kind === "airline")) assert.ok(rt.airlines[c.iata]?.length > 100, c.iata);
  for (const c of E.COMPANIES.filter((x) => x.kind === "airline")) for (const h of c.hubs) assert.ok(ap.rows.some((r) => r[0] === h), `${c.id} hub ${h}`);
  for (const dir of ["commerce", "air", "picn"]) { const d = new URL(`../public/${dir}/`, import.meta.url); for (const f of readdirSync(d).filter((x) => x.endsWith(".js"))) { const r = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: readFileSync(new URL(f, d)) }); assert.equal(r.status, 0, `${dir}/${f}: ${r.stderr}`); } }
});
test("server proxy: FRED allowlist and OpenSky row shaping", async () => {
  const S = await import("../lib/commerce/sources.mjs");
  assert.equal((await S.handle("fred", new URLSearchParams("ids=NOPE"))).status, 400);
  const fake = async (u) => (u.includes("opensky") ? { ok: true, status: 200, json: async () => ({ time: 1, states: [["abc", "DAL123 ", "United States", 0, 0, -73.1, 40.6, 10000.4, false, 230.2, 90.6], ["x", "N1", "US", 0, 0, null, null]] }) } : { ok: true, status: 200, text: async () => "observation_date,DJFUELUSGULF\n2026-11-30,2.11\n" });
  const o = await S.handle("opensky", new URLSearchParams(), fake); assert.equal(o.body.count, 1); assert.deepEqual(o.body.rows[0], ["abc", "DAL123", "United States", -73.1, 40.6, 10000, false, 230, 91]);
  const f = await S.handle("fred", new URLSearchParams("ids=DJFUELUSGULF"), fake); assert.deepEqual(f.body.series.DJFUELUSGULF.data, [["2026-11-30", 2.11]]);
});
