// Base map, H3 columns and imagery comparison (§77–84). Offline: no tiles are fetched.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

globalThis.localStorage ??= { getItem: () => null, setItem() {} };
globalThis.matchMedia ??= () => ({ matches: false });
const H = await import("../public/power/hexagg.js");
const M = await import("../public/power/infra-map.js");
const C = await import("../public/power/infra-compare.js");
const L = await import("../public/power/satlab.js");
const h3 = await import("../public/power/vendor/h3/h3-js.js");

const plant = (lon, lat, fuel, mw, gwh) => ({ kind: "plant", lon, lat, value: mw, unit: "MW", ref: { fuel, capacityMW: mw, gen2019GWh: gwh } });
const dc = (lon, lat, sqft) => ({ kind: "dc", lon, lat, value: sqft, unit: "sq ft", ref: { sqft } });

test("vendored h3-js gives the documented cell ids and parents", () => {
  assert.equal(h3.latLngToCell(40.71, -74.01, 5), "852a1073fffffff");
  assert.equal(h3.cellToParent("852a1073fffffff", 3), "832a10fffffffff");
  assert.ok(existsSync(new URL("../public/power/vendor/h3/LICENSE", import.meta.url)) && existsSync(new URL("../public/power/vendor/h3/NOTICE", import.meta.url)));
  assert.match(readFileSync(new URL("../public/power/vendor/maplibre/LICENSE.txt", import.meta.url), "utf8"), /BSD|Redistribution/);
  assert.match(readFileSync(new URL("../public/power/vendor/maplibre/maplibre-gl.js", import.meta.url), "utf8").slice(0, 300), /MapLibre GL JS/);
});

test("aggregation keeps one layer and one unit per column set", () => {
  const items = [plant(-74.0, 40.7, "Gas", 500, 2000), plant(-74.01, 40.71, "Solar", 100, 150), dc(-74.0, 40.7, 50000), { kind: "price", lon: -74, lat: 40.7, value: 40, ref: {} }];
  const a = H.aggregate(items, "plant", "capacity", 5);
  assert.equal(a.cells.length, 1); assert.equal(a.cells[0].sum, 600); assert.equal(a.cells[0].n, 2); assert.equal(a.cells[0].dom, "Gas");
  assert.ok(a.cells[0].items.every((x) => x.kind === "plant"), "data centers / prices never enter plant columns");
  const r = H.aggregate(items, "plant", "renewable", 5); assert.equal(r.cells[0].sum, 100); assert.equal(r.excluded, 1);
  const g = H.aggregate(items, "plant", "gen2019", 5); assert.equal(g.cells[0].sum, 2150);
  assert.equal(H.aggregate(items, "dc", "sqft", 5).cells[0].sum, 50000);
  assert.ok(!H.HEXABLE.includes("price") && !H.HEXABLE.includes("load"), "market observations are not allocated to cells");
});

test("unavailable metrics are listed but never computed", () => {
  const it = H.METRICS.dc.find((m) => m[0] === "it"); assert.ok(it[3]);
  assert.equal(H.metricValue(dc(0, 0, 10), "it"), null);
  assert.equal(H.metricOf("dc", "it")[0], "sqft", "falls back to an available metric");
  assert.equal(H.metricValue(plant(0, 0, "Gas", 10, null), "gen2019"), null);
});

test("resolution follows zoom and can be fixed", () => {
  assert.equal(H.resForZoom(3.5), 3); assert.equal(H.resForZoom(5), 4); assert.equal(H.resForZoom(6.5), 5); assert.equal(H.resForZoom(7.5), 6); assert.equal(H.resForZoom(10), 0);
  assert.equal(H.resForZoom(10, "4"), 4);
  const ring = H.cellRing("852a1073fffffff"); assert.equal(ring.length, 7); assert.deepEqual(ring[0], ring[6]);
});

const OFM = { version: 8, glyphs: "https://example/{fontstack}/{range}.pbf", sources: { openmaptiles: { type: "vector", url: "x" } }, layers: [
  { id: "background", type: "background", paint: { "background-color": "#fff" } }, { id: "water", type: "fill", source: "openmaptiles", "source-layer": "water", paint: {} },
  { id: "boundary_state", type: "line", source: "openmaptiles", "source-layer": "boundary", paint: {} }, { id: "highway_major", type: "line", source: "openmaptiles", "source-layer": "transportation", paint: {} },
  { id: "place_city", type: "symbol", source: "openmaptiles", "source-layer": "place", layout: { "text-field": "{name}" }, paint: {} }] };
const vis = (s, id) => s.layers.find((l) => l.id === id)?.layout?.visibility ?? "visible";

test("base maps are independent styles built from free sources", () => {
  for (const b of Object.keys(M.BASES)) {
    const s = M.buildStyle(b, OFM), txt = JSON.stringify(s);
    assert.doesNotMatch(txt, /api[_-]?key|access_token|token=/i, `${b}: no keys`);
    assert.ok(s.layers[0].type === "background");
    assert.ok(M.BASES[b].note.length > 20, "every base states what it is");
  }
  const sat = M.buildStyle("satellite", OFM); assert.equal(vis(sat, "place_city"), "none"); assert.equal(vis(sat, "water"), "none"); assert.ok(sat.sources["sx-naip"] && sat.sources["sx-bm"]); assert.match(sat.sources["sx-naip"].attribution, /NAIP/);
  const sl = M.buildStyle("satlabels", OFM); assert.equal(vis(sl, "place_city"), "visible"); assert.equal(vis(sl, "boundary_state"), "visible"); assert.equal(vis(sl, "highway_major"), "none");
  const tr = M.buildStyle("terrain", OFM); assert.equal(tr.terrain.source, "sx-dem"); assert.equal(tr.sources["sx-dem"].encoding, "terrarium"); assert.ok(tr.layers.some((l) => l.type === "hillshade"));
  const dk = M.buildStyle("dark", OFM); assert.equal(dk.layers[0].paint["background-color"], "#0B1220"); assert.ok(!dk.sources["sx-naip"]);
  assert.equal(OFM.layers[0].paint["background-color"], "#fff", "source style is not mutated");
  const off = M.buildStyle("dark", null); assert.equal(off.layers.length, 1, "offline fallback still renders (state lines are our overlay)");
  const raster = sat.layers.findIndex((l) => l.id === "sx-base-naip"), sym = sl.layers.findIndex((l) => l.id === "place_city"); assert.ok(raster < sat.layers.length && sl.layers.findIndex((l) => l.id === "sx-base-naip") < sym, "imagery sits below labels");
});

test("imagery comparison: dated layers clamp to their archive, static layers carry fixed dates", () => {
  const now = Date.parse("2026-11-23T12:00:00Z");
  assert.equal(C.clampDate("dnb", "2010-01-01", now), "2016-11-30");
  assert.equal(C.clampDate("viirs", "2030-01-01", now), "2026-11-21");
  assert.equal(C.clampDate("naip", "2020-01-01", now), "");
  for (const [k, l] of Object.entries(C.IMAGERY)) { assert.ok(l.res && l.caveat && l.credit, k); assert.ok(l.dated || l.fixed, `${k} shows an acquisition date or period`); }
  assert.match(C.sourceFor("dnb", "2024-01-02").tiles[0], /TIME=2024-01-02/); assert.doesNotMatch(C.sourceFor("bm2016", "2024-01-02").tiles[0], /TIME=/);
  assert.match(C.sourceFor("viirs", "2024-01-02").tiles[0], /^https:\/\/gibs\.earthdata\.nasa\.gov\/wms\/epsg3857\/best\/wms\.cgi\?/);
});

test("alt-data lab helpers and routes", () => {
  assert.equal(L.median([3, null, 1, 2]), 2); assert.equal(L.median([4, 1]), 2.5); assert.equal(L.median([null]), null);
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8"); assert.match(cfg, /satellite-research/);
  const app = readFileSync(new URL("../public/power/app.js", import.meta.url), "utf8"); assert.match(app, /"satellite-research"/); assert.match(app, /mountInfra\(r, null, "map"\)/);
  const infra = readFileSync(new URL("../public/power/infra.js", import.meta.url), "utf8"); assert.match(infra, /view: "map"/, "US map is the default view"); assert.match(infra, /infra-globe\.js/, "globe retained");
});

test("§87 sidebar lists every Power Intelligence workspace; Power 360 keeps its strip", () => {
  const app = readFileSync(new URL("../public/power/app.js", import.meta.url), "utf8");
  const ws = [...app.slice(app.indexOf("export const WS"), app.indexOf("];", app.indexOf("export const WS"))).matchAll(/\["([a-z\-\/]*)", "/g)].map((m) => m[1]);
  const side = app.slice(app.indexOf("export const SIDEBAR"), app.indexOf("];\n", app.indexOf("export const SIDEBAR")));
  assert.ok(ws.length >= 19);
  for (const w of ws) assert.ok(side.includes(`["${w}", "`), `sidebar has ${w || "overview"}`);
  for (const l of ["Market Overview", "Regional Power Markets", "Infrastructure Map", "AI Data Center Atlas", "Power Plant Atlas", "Generation & Dispatch", "LMP & Congestion", "Renewables & Storage", "Power Equity Intelligence", "Equity Screener", "Power Trading Lab", "Project Finance", "Scenario & Risk Analytics", "Catalyst Monitor", "Backtesting"]) assert.ok(side.includes(`"${l}"`), l);
  assert.match(app, /if \(P360\) \$\("#ws"\)\.innerHTML/);
});
