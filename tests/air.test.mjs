// SIMBA AIR — Global Aviation Intelligence: pure logic, server connector (fake upstream), reference data, routes. Offline.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
const R = await import("../public/air/ref.js");
const G = await import("../public/air/registry.js");
const F = await import("../lib/air/feeds.mjs");
const J = (p) => JSON.parse(readFileSync(new URL(`../public/air/data/${p}`, import.meta.url)));
const db = J("aircraft.json"), al = J("airlines.json").byIcao;

test("ADS-B row shaping: ground, age, hex normalisation, missing position", () => {
  const now = 1_800_000_000;
  assert.deepEqual(F.row({ hex: "~A1B2C3", flight: "UAL1    ", r: "N123", t: "B789", lat: 40.12345, lon: -73.98765, alt_baro: 35000, gs: 480.4, track: 90.6, baro_rate: -64, category: "A5", seen_pos: 4.2, squawk: "1234" }, now, 0),
    ["a1b2c3", "UAL1", "N123", "B789", 40.1234, -73.9877, 35000, 480, 91, -64, "A5", now - 4, "1234", 0, 0]);
  const g = F.row({ hex: "abc123", lat: 1, lon: 2, alt_baro: "ground", seen: 1 }, now, 1); assert.equal(g[6], 0); assert.equal(g[13], 1); assert.equal(g[14], 1);
  assert.equal(F.row({ hex: "abc123" }, now, 0), null);
});
test("live snapshot: tiles de-duplicated by ICAO24 (newest wins), stale rows dropped, sources reported; search validates input", async () => {
  const now = Date.now();
  const fake = async (u) => { if (u.includes("/v2/point/")) return { ok: true, status: 200, json: async () => ({ now, ac: [{ hex: "aaa111", flight: "DAL1", lat: 40, lon: -74, alt_baro: 30000, gs: 450, track: 10, seen_pos: u.includes("40.70") ? 1 : 20 }, { hex: "bbb222", lat: 41, lon: -75, alt_baro: 9000, seen_pos: 400 }] }) }; if (u.includes("/v2/callsign/")) return { ok: true, status: 200, json: async () => ({ now, ac: [{ hex: "ccc333", flight: "UAL1", lat: 1, lon: 2, alt_baro: 1000 }] }) }; throw new Error("unexpected " + u); };
  const o = await F.handle("live", new URLSearchParams(), fake);
  assert.equal(o.status, 200); assert.equal(o.body.rows.length, 1, "duplicates merged, 400 s-old row dropped"); assert.equal(o.body.rows[0][0], "aaa111");
  assert.equal(o.body.rows[0][11], Math.round(now / 1000 - 1), "newest observation kept");
  assert.equal(o.body.sources[0].name, "adsb.lol"); assert.equal(o.body.sources[0].tiles, F.TILES.length); assert.equal(o.body.sources[2].ok, false, "OpenSky off without credentials");
  assert.equal((await F.handle("search", new URLSearchParams("callsign=<script>"), fake)).status, 400);
  const s = await F.handle("search", new URLSearchParams("callsign=UAL1,UA1"), fake); assert.equal(s.body.rows[0][1], "UAL1");
  assert.equal((await F.handle("point", new URLSearchParams("lat=999&lon=0"), fake)).status, 400);
});
test("RSS parsing keeps headline, link, date and publisher only", () => {
  const x = F.parseRss(`<rss><item><title><![CDATA[Airbus &amp; Boeing deliveries]]></title><link>https://ex.com/a</link><pubDate>Thu, 03 Dec 2026 10:00:00 GMT</pubDate><description>body text</description></item><item><title>No link</title><link>javascript:x</link></item></rss>`, "Pub");
  assert.deepEqual(x, [{ title: "Airbus & Boeing deliveries", link: "https://ex.com/a", date: "2026-12-03T10:00:00.000Z", publisher: "Pub" }]);
});
test("display policy: bounded dead-reckoning, stale freeze, geodesy", () => {
  const now = 1_800_000_000, a = { lat: 0, lon: 0, ts: now - 30, gs: 600, track: 90 };
  const p = R.displayPos(a, now); assert.equal(p.extrap, 30); assert.ok(Math.abs(p.lon - (600 * 0.514444 * 30) / 111195) < 1e-3);
  assert.equal(R.displayPos({ ...a, ts: now - 100 }, now).extrap, R.EXTRAP_CAP_S, "capped at 60 s");
  const s = R.displayPos({ ...a, ts: now - R.STALE_S - 1 }, now); assert.ok(s.stale); assert.equal(s.lon, 0, "stale aircraft are frozen");
  assert.equal(R.displayPos({ ...a, ground: 1 }, now).extrap, 0);
  assert.ok(Math.abs(R.gcKm(40.6413, -73.7781, 51.47, -0.4543) - 5540) < 15, "JFK–LHR ≈ 5,540 km");
});
test("classification, flight-number conversion and inferred country", () => {
  assert.equal(R.classify("CX831"), "flight"); assert.equal(R.classify("N12345"), "reg"); assert.equal(R.classify("G-XWBA"), "reg"); assert.equal(R.classify("a1b2c3"), "hex"); assert.equal(R.classify("JFK"), "airport"); assert.equal(R.classify("delta"), "text");
  assert.ok(R.callsignCandidates("CX831", al).includes("CPA831")); assert.ok(R.callsignCandidates("UA 1", al).includes("UAL1"));
  assert.equal(R.serviceClass("FDX123", "A5"), "cargo"); assert.equal(R.serviceClass("UAL1", "A3"), "passenger"); assert.equal(R.serviceClass("N123AB", "A1"), "other");
  assert.equal(R.hexCountry("a1b2c3"), "United States"); assert.equal(R.hexCountry("406a1b"), "United Kingdom"); assert.equal(R.hexCountry("zzz"), null);
  assert.equal(R.manufacturer("A20N"), "Airbus"); assert.equal(R.manufacturer("B38M"), "Boeing"); assert.equal(R.manufacturer("BCS3"), "Airbus (A220)");
});
test("OpenAP fuel model: plausible cruise burn, monotone in mass, unknown types return null", () => {
  const kgh = (t, tas, ft, m) => R.fuelFlow(db, t, tas, ft, 0, m)?.kgPerS * 3600;
  const a320 = kgh("A320", 450, 35000), b77w = kgh("B77W", 490, 35000), e190 = kgh("E190", 430, 35000);
  assert.ok(a320 > 2000 && a320 < 3200, `A320 ${a320}`); assert.ok(b77w > 6500 && b77w < 12500, `B77W ${b77w}`); assert.ok(e190 > 1300 && e190 < 2400, `E190 ${e190}`);
  assert.ok(kgh("A320", 450, 35000, 75000) > kgh("A320", 450, 35000, 55000));
  assert.equal(R.fuelFlow(db, "ZZZZ", 450, 35000), null);
  assert.ok(Math.abs(R.density(0) - 1.225) < 0.001 && Math.abs(R.density(11000) - 0.3639) < 0.002, "ISA density");
});
test("supply-chain registry: aviation only, every relationship sourced, no exposure figures", () => {
  const ids = new Set(G.COMPANIES.map((c) => c.id)); assert.equal(ids.size, G.COMPANIES.length);
  for (const c of G.COMPANIES) { assert.ok(G.TIERS[c.tier], c.id); assert.doesNotMatch(c.kind, /payment|card|issuer|acquirer/i); }
  for (const r of G.RELATIONSHIPS) { assert.ok(ids.has(r.a) && ids.has(r.b)); assert.ok(r.src.length > 10); assert.ok(r.verified === null || /^\d{4}-\d{2}-\d{2}$/.test(r.verified)); assert.doesNotMatch(JSON.stringify(r), /%/); }
  assert.equal(G.engineOem("CFM56-5B4"), "CO-CFM"); assert.equal(G.engineOem("Trent XWB-84"), "CO-RR"); assert.equal(G.engineOem("GE90-115B"), "CO-GE");
  for (const c of G.COMPANIES) assert.doesNotMatch(JSON.stringify(c), /#F[0-9A-F]{1}C[0-9A-F]{3}|gold/i);
});
test("routes, navigation, reference data, no payment modules, module syntax", () => {
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  for (const ws of ["live", "flts", "airp", "airl", "splc", "acft", "flet", "rout", "fuel", "carg", "mro", "leas", "risk", "esg", "news", "data"]) assert.match(cfg, new RegExp(`\\b${ws}\\b`));
  assert.doesNotMatch(cfg, /terminal\/picn/); assert.doesNotMatch(cfg.match(/air\/:ws\(([^)]*)\)/)[1], /payments/);
  const term = readFileSync(new URL("../public/terminal/index.html", import.meta.url), "utf8"); assert.match(term, /href="\/terminal\/air"/);
  const h = readFileSync(new URL("../public/air/index.html", import.meta.url), "utf8"); assert.match(h, /simba\.beta\.in/); assert.match(h, /noindex/); assert.match(h, /ODbL/);
  const files = readdirSync(new URL("../public/air/", import.meta.url)).filter((x) => x.endsWith(".js"));
  for (const n of ["ovrv", "live", "flts", "airp", "airl", "splc", "acft", "flet", "rout", "fuel", "carg", "mro", "leas", "risk", "esg", "news", "data"]) assert.ok(files.includes(`${n}.js`), n);
  assert.ok(!files.includes("payments.js")); assert.doesNotMatch(readFileSync(new URL("../public/air/app.js", import.meta.url), "utf8"), /payment/i);
  const css = readFileSync(new URL("../public/air/air.css", import.meta.url), "utf8"); assert.doesNotMatch(css, /gold|#d6a34d|#f2c14e/i);
  const ap = J("airports.json"); assert.ok(ap.rows.length > 3000 && ap.rows.some((r) => r[0] === "JFK")); assert.ok(J("runways.json").byIata.JFK.length >= 4);
  assert.ok(Object.keys(db.types).length >= 30 && db.commit && db.engines["CFM56-5B4/P"]);
  for (const c of G.SEC_AIRLINES) assert.ok(J("routes.json").airlines[c.iata]?.length > 50, c.iata);
  for (const f of files) { const r = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: readFileSync(new URL(`../public/air/${f}`, import.meta.url)) }); assert.equal(r.status, 0, `${f}: ${r.stderr}`); }
});
test("FRED allowlist rejects unknown series", async () => {
  const S = await import("../lib/commerce/sources.mjs");
  assert.equal((await S.handle("fred", new URLSearchParams("ids=NOPE"))).status, 400);
  assert.ok(S.FRED.DJFUELUSGULF && S.FRED.DCOILBRENTEU);
});
test("old SIMBA AIR links redirect to current functions; stale tabs reload once", async () => {
  const cfg = (await import("../next.config.mjs")).default, r = await cfg.redirects();
  for (const [a, b] of [["flights", "/terminal/air/live"], ["airports", "/terminal/air/airp"], ["payments", "/terminal/air"]]) assert.equal(r.find((x) => x.source === `/terminal/air/${a}`)?.destination, b);
  const rw = (await cfg.rewrites()).map((x) => x.source).join(" "); for (const a of ["flights", "airports", "payments"]) assert.ok(!new RegExp(`air/:ws\\([^)]*\\b${a}\\b`).test(rw));
  assert.match(readFileSync(new URL("../public/commerce/shell.js", import.meta.url), "utf8"), /dynamically imported module/);
});
