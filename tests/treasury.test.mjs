// SIMBA Treasury: bond maths, auction analytics, server connector (fake upstream), routes. Offline.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
const B = await import("../public/treasury/bondmath.js");
const S = await import("../lib/treasury/sources.mjs");
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b}`);

test("bond pricing: par, premium/discount, yield round-trip", () => {
  near(B.price(4, 4, 10), 100, 1e-9, "par"); assert.ok(B.price(5, 4, 10) > 100 && B.price(3, 4, 10) < 100);
  near(B.price(4, 5, 10), 92.2054, 1e-4, "4% 10y at 5%"); near(B.yieldFromPrice(4, 92.2054, 10), 5, 1e-4, "round-trip"); near(B.price(0, 4, 2), 100 / 1.02 ** 4, 1e-9, "zero coupon");
});
test("risk: duration, convexity, DV01 and approximation quality", () => {
  const r = B.risk(4, 4, 10); near(r.modified, 8.1757, 1e-3, "mod dur 10y par"); near(r.macaulay, r.modified * 1.02, 1e-9, "Mac = mod × (1+y/2)"); near(r.dv01, 0.081757, 1e-5, "DV01");
  for (const d of [-100, 50, 100]) near(B.price(4, 4 + d / 100, 10) - 100, B.approxDelta(r, d), 0.05, `convexity approx ${d}bp`);
  const bump = (B.price(4, 3.99, 10) - B.price(4, 4.01, 10)) / 2; near(r.dv01, bump, 1e-6, "DV01 vs finite difference");
});
test("curve tools: interpolation, hedge ratio, carry & roll in bp of yield", () => {
  const c = [[2, 4.2], [5, 4.0], [10, 4.3]]; assert.equal(B.interp(c, 1), 4.2); near(B.interp(c, 7.5), 4.15, 1e-12, "linear"); assert.equal(B.interp(c, 30), 4.3);
  const a = B.risk(4.2, 4.2, 2), b = B.risk(4.3, 4.3, 10), k = B.hedgeRatio(a.dv01, b.dv01); near(k * b.dv01, a.dv01, 1e-12, "DV01-neutral"); assert.ok(k > 0.2 && k < 0.3);
  const cr = B.carryRoll(c, 10, 3, 4.0); near(cr.rollBp, 1.5, 1e-9, "roll 10y→9.75y"); near(cr.carryBp, (0.3 * 100 * 0.25) / cr.modified, 1e-9, "carry in yield bp"); near(cr.priceGain, (1.5 / 1e4) * cr.modified * 100 + 0.075, 1e-9, "horizon return");
});
test("auction analytics: reopenings group with the original tenor; bidder shares; trailing average", () => {
  assert.equal(B.normTerm("9-Year 10-Month"), "10-Year"); assert.equal(B.normTerm("29-Year 11-Month"), "30-Year"); assert.equal(B.normTerm("10-Year"), "10-Year"); assert.equal(B.normTerm("13-Week"), "13-Week");
  const s = B.shares(6, 8, 27, 41); near(s.indirect, 27 / 41, 1e-12, "indirect"); near(s.indirect + s.direct + s.dealer, 1, 1e-12, "sum"); assert.equal(B.shares(null, null, null, null), null);
  assert.deepEqual(B.trailing([2, 4, 6, 8], 2), [null, 2, 3, 5]);
});
test("TreasuryDirect record → row; TGA from the Daily Treasury Statement (both formats)", () => {
  const r = S.auctionRow({ auctionDate: "2026-12-09T00:00:00", issueDate: "2026-12-15T00:00:00", maturityDate: "2036-11-15T00:00:00", securityType: "Note", type: "Note", securityTerm: "9-Year 11-Month", cusip: "91282CXX1", reopening: "Yes", offeringAmount: "39000000000", totalTendered: "100000000000", totalAccepted: "39000000000", bidToCoverRatio: "2.564103", highYield: "4.125", interestRate: "4.000", primaryDealerAccepted: "5000000000", directBidderAccepted: "7000000000", indirectBidderAccepted: "26000000000", competitiveAccepted: "38000000000", announcementDate: "2026-12-04T00:00:00", tips: "No", floatingRate: "No" });
  assert.deepEqual(r, ["2026-12-09", "2026-12-15", "2036-11-15", "Note", "9-Year 11-Month", "91282CXX1", 1, 39e9, 100e9, 39e9, 2.564103, 4.125, null, 4, 5e9, 7e9, 26e9, 38e9, "2026-12-04"]);
  assert.equal(S.auctionRow({ type: "Bill", tips: "No", highInvestmentRate: "4.21", highDiscountRate: "4.10" })[12], 4.21);
  assert.equal(S.auctionRow({ securityType: "Note", tips: "Yes" })[3], "TIPS");
  assert.deepEqual(S.tgaRows([{ record_date: "2026-12-01", account_type: "Treasury General Account (TGA) Opening Balance", open_today_bal: "800000", close_today_bal: "null" }, { record_date: "2026-12-01", account_type: "Treasury General Account (TGA) Closing Balance", open_today_bal: "812345", close_today_bal: "null" }, { record_date: "2021-12-01", account_type: "Federal Reserve Account", open_today_bal: "1", close_today_bal: "215000" }]), [["2021-12-01", 215000], ["2026-12-01", 812345]]);
});
test("server: allowlists, validation, upstream errors surface (no fabricated fallback)", async () => {
  assert.equal((await S.handle("fred", new URLSearchParams("ids=NOPE"))).status, 400);
  assert.equal((await S.handle("fred", new URLSearchParams(""))).status, 400);
  assert.equal((await S.handle("auctions", new URLSearchParams("type=<x>"))).status, 400);
  assert.equal((await S.handle("nope", new URLSearchParams())).status, 404);
  const down = async () => ({ ok: false, status: 503, json: async () => ({}), text: async () => "" });
  const d = await S.handle("debt", new URLSearchParams(), down); assert.equal(d.status, 502); assert.match(d.body.error, /503/); assert.equal(d.maxAge, 0);
  let seen = ""; const ok = async (u) => { seen = u; return { ok: true, status: 200, json: async () => [] }; };
  const a = await S.handle("auctions", new URLSearchParams("type=Bond&days=99999"), ok); assert.equal(a.status, 200); assert.match(seen, /auctioned\?format=json&days=1500&type=Bond/);
  for (const id of ["DGS10", "DFII10", "T10YIE", "SOFR", "RRPONTSYD", "WTREGEN", "THREEFYTP10"]) assert.ok(S.FRED[id], id);
});
test("routes, sidebar, light theme, no dummy data, module syntax", () => {
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8"); assert.match(cfg, /'\/terminal\/treasury'/); for (const ws of ["curve", "real", "auctions", "debt", "liquidity", "calc", "rv", "data"]) assert.match(cfg, new RegExp(`treasury/:ws\\([^)]*\\b${ws}\\b`));
  assert.match(readFileSync(new URL("../public/terminal/index.html", import.meta.url), "utf8"), /href="\/terminal\/treasury"/);
  const h = readFileSync(new URL("../public/treasury/index.html", import.meta.url), "utf8"); assert.match(h, /simba\.beta\.in/); assert.match(h, /noindex/); assert.match(h, /\/eqd\/style\.css/);
  const files = readdirSync(new URL("../public/treasury/", import.meta.url)).filter((x) => x.endsWith(".js"));
  for (const f of files) { const src = readFileSync(new URL(`../public/treasury/${f}`, import.meta.url), "utf8"); assert.doesNotMatch(src, /dummy|Math\.random/i, f); const r = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: src }); assert.equal(r.status, 0, `${f}: ${r.stderr}`); }
  assert.doesNotMatch(readFileSync(new URL("../public/treasury/treasury.css", import.meta.url), "utf8"), /gold|#d4af37|#c9a227/i);
});
