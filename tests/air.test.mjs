// SIMBA AIR: registry, aviation payment model, data proxy, routes and reference data. Offline.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
const E = await import("../public/commerce/entities.js");
const T = await import("../public/commerce/txecon.js");
const close = (a, b, tol, m = "") => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b}`);

test("shared registry: unique standardized IDs, resolvable references, provenance on every record", () => {
  assert.deepEqual(E.validate(), []);
  for (const c of E.COMPANIES) { assert.match(c.id, /^CO-[A-Z0-9]+$/); assert.ok(c.src); }
  for (const i of E.INDUSTRIES) assert.match(i.id, /^IND-/);
  for (const f of E.FACILITIES) assert.match(f.id, /^FAC-[A-Z]{3}$/);
  assert.equal(E.byIcao("DAL").id, "CO-DAL"); assert.equal(E.byTicker("ual").id, "CO-UAL"); assert.ok(E.isAviation(E.byId("CO-PANYNJ")));
  assert.ok(!E.COMPANIES.some((c) => c.id === "CO-KR" || c.id === "CO-NYSOGS"), "non-aviation merchants removed");
  assert.equal(new Set(E.COMPANIES.map((c) => c.name)).size, E.COMPANIES.length, "no duplicate company records");
});
test("transaction economics: reported → modeled with labelled kinds; ranges ordered", () => {
  const a = T.vals(T.AVIATION_DEFAULTS), r = T.aviation({ revenue: 1e10 }, a), L = Object.fromEntries(r.lines.map((x) => [x.k, x]));
  assert.equal(L.revenue.kind, "reported"); assert.equal(L.total.kind, "modeled");
  close(L.ticketCard.v, 1e10 * a.passengerShare * (a.directShare * a.cardDirect + a.agencyShare * a.cardAgency + a.airportShare * a.cardAirport), 1);
  const g = T.range("aviation", { revenue: 1e10 }, a); assert.ok(g.low.total < g.base.total && g.base.total < g.high.total);
  for (const i of E.INDUSTRIES.filter((x) => x.template)) assert.ok(T.DEFAULTS[i.template], i.id);
});
test("routes, navigation, reference data and module syntax", () => {
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  assert.match(cfg, /'\/terminal\/air'/); assert.doesNotMatch(cfg, /terminal\/picn/);
  const term = readFileSync(new URL("../public/terminal/index.html", import.meta.url), "utf8"); assert.match(term, /href="\/terminal\/air"/); assert.doesNotMatch(term, /terminal\/picn/);
  for (const a of ["air"]) { const h = readFileSync(new URL(`../public/${a}/index.html`, import.meta.url), "utf8"); assert.match(h, /simba\.beta\.in/); assert.match(h, /noindex/); }
  const ap = JSON.parse(readFileSync(new URL("../public/air/data/airports.json", import.meta.url))); assert.ok(ap.rows.length > 3000 && ap.rows.some((r) => r[0] === "JFK"));
  const rt = JSON.parse(readFileSync(new URL("../public/air/data/routes.json", import.meta.url))); for (const c of E.COMPANIES.filter((x) => x.kind === "airline")) assert.ok(rt.airlines[c.iata]?.length > 100, c.iata);
  for (const c of E.COMPANIES.filter((x) => x.kind === "airline")) for (const h of c.hubs) assert.ok(ap.rows.some((r) => r[0] === h), `${c.id} hub ${h}`);
  for (const dir of ["commerce", "air"]) { const d = new URL(`../public/${dir}/`, import.meta.url); for (const f of readdirSync(d).filter((x) => x.endsWith(".js"))) { const r = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: readFileSync(new URL(f, d)) }); assert.equal(r.status, 0, `${dir}/${f}: ${r.stderr}`); } }
});
test("server proxy: FRED allowlist and OpenSky row shaping", async () => {
  const S = await import("../lib/commerce/sources.mjs");
  assert.equal((await S.handle("fred", new URLSearchParams("ids=NOPE"))).status, 400);
  const fake = async (u) => (u.includes("opensky") ? { ok: true, status: 200, json: async () => ({ time: 1, states: [["abc", "DAL123 ", "United States", 0, 0, -73.1, 40.6, 10000.4, false, 230.2, 90.6], ["x", "N1", "US", 0, 0, null, null]] }) } : { ok: true, status: 200, text: async () => "observation_date,DJFUELUSGULF\n2026-11-30,2.11\n" });
  const o = await S.handle("opensky", new URLSearchParams(), fake); assert.equal(o.body.count, 1); assert.deepEqual(o.body.rows[0], ["abc", "DAL123", "United States", -73.1, 40.6, 10000, false, 230, 91]);
  const f = await S.handle("fred", new URLSearchParams("ids=DJFUELUSGULF"), fake); assert.deepEqual(f.body.series.DJFUELUSGULF.data, [["2026-11-30", 2.11]]);
});
