// Equity Derivatives terminal — maths, chain analytics, note pricing, data layer and routes. Offline.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";

globalThis.localStorage ??= { getItem: () => null, setItem() {} };
const B = await import("../public/eqd/bs.js");
const C = await import("../public/eqd/chain.js");
const M = await import("../public/eqd/mc.js");
const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""} ${a} vs ${b} (tol ${tol})`);

test("normal CDF / inverse and Black–Scholes identities", () => {
  close(B.N(1.96), 0.9750021, 2e-7); close(B.Ninv(0.975), 1.959964, 1e-6); close(B.Ninv(0.001), -3.090232, 1e-5);
  const c = B.bs(100, 105, 0.75, 0.04, 0.015, 0.22, true), p = B.bs(100, 105, 0.75, 0.04, 0.015, 0.22, false);
  close(c.price - p.price, 100 * Math.exp(-0.015 * 0.75) - 105 * Math.exp(-0.04 * 0.75), 1e-10, "put–call parity");
  const h = 0.01, up = B.bs(100 + h, 105, 0.75, 0.04, 0.015, 0.22, true).price, dn = B.bs(100 - h, 105, 0.75, 0.04, 0.015, 0.22, true).price;
  close(c.delta, (up - dn) / (2 * h), 1e-5, "delta"); close(c.gamma, (up - 2 * c.price + dn) / (h * h), 1e-4, "gamma");
  close(c.vega, B.bs(100, 105, 0.75, 0.04, 0.015, 0.23, true).price - c.price, 2e-3, "vega per vol pt");
  close(c.theta, B.bs(100, 105, 0.75 - 1 / 365, 0.04, 0.015, 0.22, true).price - c.price, 2e-3, "theta per day");
});
test("implied vol round-trips and rejects arbitrage prices", () => {
  for (const [K, v, call] of [[80, 0.35, false], [100, 0.18, true], [130, 0.25, true], [60, 0.6, false]]) { const F = 101, df = 0.97, T = 0.5; close(B.impliedVol(B.black(F, K, T, v, df, call), F, K, T, df, call), v, 1e-7); }
  assert.equal(B.impliedVol(0.5, 100, 80, 1, 1, true), null, "below intrinsic");
  assert.equal(B.forwardVol(0.2, 1, 0.15, 2), Math.sqrt((0.15 ** 2 * 2 - 0.2 ** 2) / 1)); assert.equal(B.forwardVol(0.3, 1, 0.2, 2), null, "calendar arbitrage → null");
  const series = Array.from({ length: 30 }, (_, i) => ["d" + i, 100 * Math.exp(0.01 * (i % 2 ? 1 : -1) * i * 0 + (i % 2 ? 0.01 : 0))]);
  close(B.realizedVol(series, 20), 0.01 * Math.sqrt(252) * Math.sqrt(20 / 19), 1e-9, "alternating ±1% returns (even window → zero mean)");
});
test("chain: long and wide formats parse to the same quotes; synthetic surface recovers its inputs", () => {
  const wide = C.syntheticChain(100, "2026-11-27", 0.04, 0.015), w = C.parseChain(wide).quotes;
  const long = ["expiry,strike,type,bid,ask", ...wide.split("\n").slice(1).flatMap((l) => { const [e, k, cb, ca, pb, pa] = l.split(","); return [`${e},${k},C,${cb},${ca}`, `${e},${k},P,${pb},${pa}`]; })].join("\n");
  assert.deepEqual(C.parseChain(long).quotes, w);
  assert.equal(C.normDate("1/5/2027"), "2027-01-05"); assert.equal(C.normDate("20270105"), "2027-01-05");
  const s = C.analyzeChain(w, 100, 0.03, "2026-11-27"); assert.equal(s.length, 7);
  for (const e of s.filter((x) => x.days >= 60)) { close(e.rImp, 0.04, 0.003, `rate ${e.days}d`); close(e.carry, 0.015, 0.003, `carry ${e.days}d`); assert.ok(e.rr25 < 0, "equity-like negative skew"); assert.ok(e.varK > e.atm, "var strike above ATM with negative skew"); assert.equal(e.arb, 0); }
  const T1 = s.find((e) => e.days === 365); close(T1.atm, 0.19, 0.003, "ATM vol 1y");
  assert.throws(() => C.parseChain("strike,bid\n1,2"), /expiry/);
});
test("chain: static-arbitrage check flags a non-convex call price", () => {
  const q = C.parseChain(C.syntheticChain(100, "2026-11-27")).quotes.filter((x) => x.exp === C.parseChain(C.syntheticChain(100, "2026-11-27")).quotes.at(-1).exp);
  const i = q.findIndex((x) => x.K >= 110); const bad = q.map((x, j) => (j === i ? { ...x, cb: x.cb + 3, ca: x.ca + 3 } : x));
  assert.ok(C.analyzeExpiry(bad, 100, 0.04, 2).arb > 0);
});
test("notes: Monte Carlo matches closed forms; coupon is exactly solved", () => {
  const m = { assets: [{ vol: 0.2, q: 0.015 }], rho: 0, r: 0.04, fund: 0 };
  const cp = M.solveNote({ type: "cpn", tenorY: 1, freqM: 12, protection: 1, cap: null }, m, 0, 40000);
  close(cp.x, (1 - Math.exp(-0.04)) / B.bs(1, 1, 1, 0.04, 0.015, 0.2, true).price, 0.012, "participation");
  const rc = M.solveNote({ type: "rc", tenorY: 1, freqM: 12, kiBarrier: null }, m, 0, 40000);
  close(rc.x, Math.exp(0.04) - 1 + B.bs(1, 1, 1, 0.04, 0.015, 0.2, false).price / Math.exp(-0.04), 0.003, "reverse convertible coupon");
  close(rc.pv, rc.target, 1e-12, "value equals target at the solved coupon");
});
test("notes: coupons move the right way with barrier, correlation and funding", () => {
  const spec = { type: "autocall", tenorY: 2, freqM: 3, acBarrier: 1, stepDown: 0, cpnBarrier: 0.7, memory: true, kiBarrier: 0.6, nonCallPeriods: 1 };
  const one = { assets: [{ vol: 0.2, q: 0.015 }], rho: 0, r: 0.04, fund: 0.005 }, three = { assets: [{ vol: 0.2, q: 0.015 }, { vol: 0.25, q: 0.01 }, { vol: 0.28, q: 0 }], rho: 0.6, r: 0.04, fund: 0.005 };
  const c = (s, m) => M.solveNote(s, m, 0.01, 8000, 3).x;
  assert.ok(c({ ...spec, kiBarrier: 0.5 }, one) < c(spec, one), "lower knock-in → lower coupon");
  assert.ok(c(spec, three) > c(spec, one), "worst-of pays more");
  assert.ok(c(spec, { ...three, rho: 0.9 }) < c(spec, three), "higher correlation → lower worst-of coupon");
  assert.ok(c(spec, { ...one, fund: 0.015 }) > c(spec, one), "wider issuer funding → higher coupon");
  const s = M.sensitivities(spec, three, c(spec, three), 8000); assert.ok(s.vega1pt < 0 && s.corr10 > 0 && s.delta1pct > 0);
  const r = M.solveNote(spec, one, 0.01, 4000), sumCall = r.pCall.reduce((a, b) => a + b, 0); assert.ok(sumCall <= 1 + 1e-12 && r.expLife <= 2 + 1e-12);
  assert.throws(() => M.cholesky([[1, 1.2], [1.2, 1]]), /positive definite/);
});
test("variance swaps, book Greeks and blotter statistics", async () => {
  const V = await import("../public/eqd/varswap.js"), K = await import("../public/eqd/book.js"), R = await import("../public/eqd/blotter.js");
  const m = V.markVar({ vegaN: 100000, K: 20, realized: 25, nObs: 252, nTot: 252, implied: 20 }); assert.equal(m.varN, 2500); assert.equal(m.pnlVar, 2500 * (625 - 400));
  close(V.volSwapStrike(20, 5), 19.375, 1e-12);
  const g = K.bookGreeks([{ call: true, K: 100, days: 182, vol: 20, qty: 1, mult: 1 }, { call: false, K: 100, days: 182, vol: 20, qty: 1, mult: 1 }], 100, 0, 0);
  assert.ok(Math.abs(g.delta$) < 10 && g.gamma$1pct > 0 && g.vega$ > 0 && g.theta$ < 0, "long straddle");
  assert.equal(K.addMonths("2026-01-31", 1), "2026-02-28");
  const s = R.stats([{ status: "Traded", product: "A", size: 5 }, { status: "No trade", product: "A" }, { status: "Parked", product: "B", follow: "2000-01-01" }]);
  assert.equal(s.hit, 0.5); assert.equal(s.open, 1); assert.equal(s.due, 1); assert.equal(s.by.A.size, 5);
});
test("data layer: FRED allowlist and parsing; routes; module syntax", async () => {
  const D = await import("../lib/eqd/sources.mjs");
  assert.equal((await D.handle("fred", new URLSearchParams("ids=NOPE"))).status, 400);
  const fake = async () => ({ ok: true, status: 200, text: async () => "observation_date,VIXCLS\n2026-11-25,15.1\n2026-11-26,.\n2026-11-27,15.6\n" });
  const r = await D.handle("fred", new URLSearchParams("ids=VIXCLS"), fake); assert.equal(r.status, 200); assert.deepEqual(r.body.series.VIXCLS.data, [["2026-11-25", 15.1], ["2026-11-27", 15.6]]);
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8"); assert.match(cfg, /'\/terminal\/equity-derivatives'/); assert.match(cfg, /surface\|pricing\|variance\|book\|requests\|method/);
  assert.match(readFileSync(new URL("../public/terminal/index.html", import.meta.url), "utf8"), /href="\/terminal\/equity-derivatives"/);
  const html = readFileSync(new URL("../public/eqd/index.html", import.meta.url), "utf8"); assert.match(html, /simba\.beta\.in/); assert.match(html, /noindex/);
  const dir = new URL("../public/eqd/", import.meta.url);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".js"))) { const p = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: readFileSync(new URL(f, dir)) }); assert.equal(p.status, 0, `${f}: ${p.stderr}`); }
  const all = readdirSync(dir).filter((x) => x.endsWith(".js")).map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n");
  assert.doesNotMatch(all, /structur(er|ing)|structured product/i, "no structuring wording in the UI");
});
test("beta dummy market: deterministic, complete, labelled, plausible", async () => {
  const m = await import("../public/eqd/monitor.js"), a = m.dummyMarket(), b = m.dummyMarket();
  assert.equal(a.mode, "dummy"); assert.match(a.source, /DUMMY/); assert.deepEqual(a.series.VIXCLS.data.at(-1), b.series.VIXCLS.data.at(-1));
  assert.equal(Object.keys(a.series).length, 27);
  for (const [id, s] of Object.entries(a.series)) { assert.ok(s.label && s.group, id); assert.ok(s.data.every((p) => Number.isFinite(p[1]) && p[1] > 0), id); }
  const v = m.stats(a.series.VIXCLS.data); assert.ok(v.last > 9 && v.last < 40);
});
