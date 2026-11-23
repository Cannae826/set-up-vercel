// Global Macro tests: calculations, registry coverage, parsers and the data dispatcher.
// Fixtures below are tiny hand-written TEST-ONLY samples of each provider's format, never shown in the app.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../public/global-macro/calc.js";
import * as R from "../public/global-macro/registry.js";
import * as SRC from "../lib/global-macro/sources.mjs";

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

test("curve slopes in basis points, no interpolation", () => {
  const s = C.slopes({ "2Y": 4.1, "5Y": 3.9, "10Y": 4.25, "30Y": 4.6 });
  assert.equal(s.s2s10, 15); assert.equal(s.s5s30, 70); assert.equal(s.fly2s5s10s, -55); // 2*3.9-4.1-4.25 = -0.55%
  assert.deepEqual(C.slopes({ "2Y": 4, "10Y": 4.5 }), { s2s10: 50, s5s30: null, fly2s5s10s: null });
});
test("curve snapshot uses last date on/before and skips empty rows", () => {
  const t = { tenors: ["2Y", "10Y"], dates: ["2026-01-02", "2026-01-05", "2026-01-06"], values: { "2Y": [4, 4.1, null], "10Y": [4.5, 4.6, null] } };
  assert.deepEqual(C.curveOn(t, null), { date: "2026-01-05", values: { "2Y": 4.1, "10Y": 4.6 } });
  assert.equal(C.curveOn(t, "2026-01-04").date, "2026-01-02");
  assert.equal(C.curveOn(t, "2025-12-31"), null);
  assert.deepEqual(C.curveChange({ "2Y": 4, "10Y": 4.5 }, { "2Y": 4.1, "10Y": 4.6, "30Y": 5 }), { "2Y": 10, "10Y": 10 });
});
test("cross-market spreads align on identical dates only", () => {
  const a = [["2026-01-01", 4.2], ["2026-02-01", 4.3], ["2026-03-01", 4.4]], b = [["2026-01-01", 2.5], ["2026-03-01", 2.6]];
  assert.deepEqual(C.spreadBp(a, b), [["2026-01-01", 170], ["2026-03-01", 180]]);
  const x = C.cross([["d", 1.1]], "/", [["d", 1.25]]); near(x[0][1], 0.88);
});
test("index to 100 and windows", () => {
  assert.deepEqual(C.index100([[2000, 50], [2001, 75], [2002, 100]], 2001), [[2001, 100], [2002, 133.33333333333331]]);
  assert.equal(C.index100([[2000, 1]], 2005), null);
  assert.deepEqual(C.lastYears([[2001, 1], [2010, 2], [2020, 3]], 10), [[2020, 3]]);
});
test("comparison list: max 10, no duplicates, reorder", () => {
  let l = []; for (const c of ["USA", "CHN", "USA", "JPN"]) l = C.addCountry(l, c);
  assert.deepEqual(l, ["USA", "CHN", "JPN"]);
  for (let i = 0; i < 20; i++) l = C.addCountry(l, `X${i}`);
  assert.equal(l.length, 10);
  assert.deepEqual(C.moveCountry(["A", "B", "C"], "B", -1), ["B", "A", "C"]);
  assert.deepEqual(C.moveCountry(["A", "B"], "A", -1), ["A", "B"]);
  assert.deepEqual(C.removeCountry(["A", "B"], "A"), ["B"]);
});
test("rankings flag mixed years; balanced panel excludes gaps", () => {
  const d = { A: [[2022, 5], [2023, 6]], B: [[2022, 9]], C: [[2023, 1]] };
  const r = C.rank(d, ["A", "B", "C"], 3);
  assert.deepEqual(r.rows.map((x) => x.code), ["B", "A", "C"]); assert.equal(r.mixedYears, true);
  const b = C.balancedSum(d, ["A", "B", "C"], 2022, 2023);
  assert.deepEqual(b.panel, ["A"]); assert.deepEqual(b.series, [[2022, 5], [2023, 6]]);
});
test("policy change points", () => {
  assert.deepEqual(SRC.changePoints([["d1", 1], ["d2", 1], ["d3", 1.25], ["d4", 1.25]]), { changes: [["d1", 1], ["d3", 1.25]], last: ["d4", 1.25] });
  assert.deepEqual(C.lastChange([["d1", 1], ["d3", 1.25]]), { date: "d3", rate: 1.25, changeBp: 25 });
  assert.equal(C.lastChange([["d1", 1]]).changeBp, null);
});

test("every listed Asian country is selectable (boundary or point marker)", () => {
  const ids = new Set(JSON.parse(readFileSync(new URL("../public/global-macro/world.geo.json", import.meta.url))).features.map((f) => f.id));
  const missing = Object.values(R.ASIA_SUBREGIONS).flat().filter((c) => !ids.has(c) && !R.SMALL_PLACES[c]);
  assert.deepEqual(missing, []);
  const all = Object.values(R.ASIA_SUBREGIONS).flat(); assert.equal(new Set(all).size, all.length);
});
test("geography conventions", () => {
  assert.equal(R.geoOf("RUS", "Europe & Central Asia").continent, "Europe");
  assert.deepEqual(R.geoOf("TUR", "Europe & Central Asia"), { continent: "Asia", sub: "West Asia" });
  assert.equal(R.geoOf("KAZ", "Europe & Central Asia").sub, "Central Asia");
  assert.equal(R.geoOf("AUS", "East Asia & Pacific").continent, "Oceania");
  assert.ok(R.REGIONS.mea.has(R.geoOf("SAU"), "SAU") && !R.REGIONS.mea.has(R.geoOf("TUR"), "TUR"));
  assert.ok(R.REGIONS.mea.has(R.geoOf("EGY", "Middle East & North Africa"), "EGY"));
});
test("G10 registry: ten currencies plus optional DKK, unique BIS areas, all series whitelisted", () => {
  assert.equal(R.G10.filter((g) => !g.optional).length, 10);
  assert.equal(new Set(R.G10.map((g) => g.bis)).size, R.G10.length);
  for (const g of R.G10) assert.ok(SRC.BIS_AREAS.includes(g.bis), g.bis);
  for (const m of R.Y10_MARKETS) assert.ok(SRC.FRED_IDS.has(m.key), m.key);
  for (const p of R.FX) for (const id of p.fred ? [p.fred] : [p.cross[0], p.cross[2]]) assert.ok(SRC.FRED_IDS.has(id), id);
  assert.deepEqual(Object.keys(R.IND).sort(), [...SRC.WB_CODES].sort());
  for (const p of Object.values(R.PRESETS)) assert.ok(p.length >= 2 && p.length <= R.MAX_COMPARE);
});

test("parsers: World Bank, FRED, SDMX CSV, Bank of Canada", () => {
  const countries = SRC.parseWbCountries([{ page: 1 }, [
    { id: "USA", iso2Code: "US", name: "United States", region: { id: "NAC", value: "North America" }, incomeLevel: { value: "High income" }, capitalCity: "Washington D.C.", longitude: "-77.03", latitude: "38.89" },
    { id: "WLD", iso2Code: "1W", name: "World", region: { id: "NA", value: "Aggregates" } }]]);
  assert.deepEqual(countries.map((c) => c.iso3), ["USA"]);
  const ind = SRC.parseWbIndicator([[{ lastupdated: "2026-10-01", pages: 1 }, [
    { indicator: { value: "GDP (current US$)" }, countryiso3code: "USA", date: "2024", value: 2 },
    { indicator: { value: "GDP (current US$)" }, countryiso3code: "USA", date: "2023", value: 1 },
    { countryiso3code: "USA", date: "2022", value: null }, { countryiso3code: "WLD", date: "2024", value: 9 }]]], new Set(["USA"]));
  assert.deepEqual(ind, { name: "GDP (current US$)", lastUpdated: "2026-10-01", data: { USA: [[2023, 1], [2024, 2]] } });
  assert.deepEqual(SRC.parseFredCsv("observation_date,DGS10\n2026-01-01,\n2026-01-02,4.10\n2026-01-05,.\n"), { DGS10: [["2026-01-02", 4.1]] });
  assert.throws(() => SRC.parseFredCsv("<html>"));
  const sd = SRC.parseSdmxCsv('KEY,REF_AREA,TIME_PERIOD,OBS_VALUE\n"WS_CBPOL.D.US",US,2026-01-02,3.875\nx,US,2026-01-01,3.875\nx,XM,2026-01-01,\n', "REF_AREA");
  assert.deepEqual(sd, { US: [["2026-01-01", 3.875], ["2026-01-02", 3.875]] });
  assert.deepEqual(SRC.parseBocJson({ observations: [{ d: "2026-01-02", A: { v: "3.1" }, B: { v: "" } }] }, { "2Y": "A", "5Y": "B" }), { "2Y": [["2026-01-02", 3.1]], "5Y": [] });
  assert.deepEqual(SRC.toCurveTable({ "2Y": [["d1", 1], ["d2", 2]], "10Y": [["d2", 3]], "30Y": [] }), { tenors: ["2Y", "10Y"], dates: ["d1", "d2"], values: { "2Y": [1, 2], "10Y": [null, 3] } });
});

test("dispatcher: whitelists, pagination, aggregate filtering, failures not cached", async () => {
  const calls = [];
  const res = (body, ok = true) => ({ ok, status: ok ? 200 : 503, json: async () => body, text: async () => body });
  const fake = async (url) => {
    calls.push(url);
    if (url.includes("/v2/country?")) return res([{}, [{ id: "JPN", iso2Code: "JP", name: "Japan", region: { value: "East Asia & Pacific" } }, { id: "EAS", region: { value: "Aggregates" } }]]);
    if (url.includes("SP.POP.TOTL")) return url.includes("&page=2") ? res([{ pages: 2 }, [{ countryiso3code: "JPN", date: "2023", value: 2 }]]) : res([{ pages: 2 }, [{ countryiso3code: "JPN", date: "2024", value: 3 }, { countryiso3code: "EAS", date: "2024", value: 99 }, { countryiso3code: "EMU", date: "2024", value: 7 }]]);
    if (url.includes("fredgraph")) return res("", false);
    throw new Error("unexpected " + url);
  };
  const q = (s) => new URLSearchParams(s);
  assert.equal((await SRC.handle("wb", q("ind=EVIL"), fake)).status, 400);
  assert.equal((await SRC.handle("fred", q("ids=SP500"), fake)).status, 400);
  assert.equal((await SRC.handle("nope", q(""), fake)).status, 404);
  const w = await SRC.handle("wb", q("ind=SP.POP.TOTL"), fake);
  assert.equal(w.status, 200);
  assert.deepEqual(w.body.data, { JPN: [[2023, 2], [2024, 3]], EMU: [[2024, 7]] });
  assert.equal(w.body.license, "CC BY 4.0"); assert.ok(w.body.retrieved);
  const f1 = await SRC.handle("fred", q("ids=DGS10"), fake);
  assert.equal(f1.status, 200); assert.ok(f1.body.errors.DGS10); assert.deepEqual(f1.body.series, {});
  const n = calls.length; await SRC.handle("fred", q("ids=DGS10"), fake); assert.equal(calls.length, n + 1, "failed series is retried, not cached");
});

test("Terminal routes and isolation from Delta One", async () => {
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  assert.match(cfg, /\/terminal\/:page\(global-macro\|live-earth\|countries\|compare\|g10-rates\|macro-trends\)/);
  assert.match(cfg, /source: '\/terminal', destination: '\/terminal\/index.html'/, "existing Terminal page preserved");
  const term = readFileSync(new URL("../public/terminal/index.html", import.meta.url), "utf8");
  for (const r of ["global-macro", "live-earth", "countries", "compare", "g10-rates", "macro-trends"]) assert.ok(term.includes(`href="/terminal/${r}"`), r);
  const { readdirSync } = await import("node:fs");
  for (const f of readdirSync(new URL("../public/global-macro/", import.meta.url))) if (f.endsWith(".js")) assert.ok(!/delta-one/.test(readFileSync(new URL(`../public/global-macro/${f}`, import.meta.url), "utf8")), `${f} must not import Delta One`);
  const c = await SRC.handle("cesium-config", new URLSearchParams(""));
  assert.deepEqual(c.body, { ionToken: process.env.CESIUM_ION_TOKEN || null });
});

test("Global Macro pages are members-only and not linked from the public homepage", () => {
  const html = readFileSync(new URL("../public/global-macro/index.html", import.meta.url), "utf8");
  assert.match(html, /sessionStorage\.getItem\("simba\.beta\.in"\) === "1"[^\n]*location\.replace\("\/terminal"\)/);
  assert.match(html, /noindex/);
  for (const f of ["../components/site-header.tsx", "../components/sections.tsx", "../app/page.tsx"]) assert.ok(!/global-macro|live-earth|g10-rates/.test(readFileSync(new URL(f, import.meta.url), "utf8")), f);
});
