// @ts-check
/* Shared state, country registry and formatting for Global Macro. */
import { ASIA_SUBREGIONS, NO_WB, PRESETS, SMALL_PLACES, geoOf } from "/global-macro/registry.js";
import * as D from "/global-macro/data.js";
export { esc } from "/global-macro/charts.js";

const KEY = "simba.gm.v1";
const DEFAULT = {
  sel: null, metric: "gdp", layer: "econ", g10Metric: "policy", region: "global", compareMode: false, spin: false,
  compare: ["USA", "CHN", "JPN", "DEU", "IND"], presets: PRESETS, cmpInd: "NY.GDP.MKTP.CD", cmpRange: 20, cmpIndex: false, cmpHidden: [], cmpSort: null,
  curves: ["US", "EA_AAA"], curveCmp: "1M", spread: ["IRLTLT01USM156N", "IRLTLT01DEM156N"], fx: "EUR/USD", rateSel: [], trendRegion: "global", trendInd: "NY.GDP.MKTP.CD", histRange: 20,
};
/** @type {any} */
export const S = (() => { try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { ...DEFAULT }; } })();
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }

/** Country registry: World Bank country list + boundary-file names (for places the World Bank does not cover). */
export const CTRY = new Map();
export const CENTER = {};
export let FEATURES = [];
export let countryMeta = null; // {source, url, retrieved} or {err}
let READY = null;
/** Loads d3, boundaries and the World Bank country list once per page load. */
export function loadRegistry() { return (READY ||= loadOnce()); }
async function loadOnce() {
  // @ts-ignore
  if (!window.d3) await new Promise((ok, fail) => { const s = document.createElement("script"); s.src = "/global-macro/vendor/d3.min.js"; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
  // @ts-ignore
  const d3 = window.d3;
  const [geo, wbc] = await Promise.all([fetch("/global-macro/world.geo.json").then((r) => r.json()), D.settle(D.countries())]);
  for (const f of geo.features) {
    if (d3.geoArea(f) > 2 * Math.PI) { const g = f.geometry; (g.type === "Polygon" ? [g.coordinates] : g.coordinates).forEach((p) => p.forEach((r) => r.reverse())); }
    CENTER[f.id] = d3.geoCentroid(f);
  }
  Object.assign(CENTER, { USA: [-98, 39], CAN: [-100, 57], NOR: [9, 61], FRA: [2.5, 46.5], RUS: [95, 62], NLD: [5.3, 52.2] });
  for (const [c, p] of Object.entries(SMALL_PLACES)) CENTER[c] = p.at;
  FEATURES = geo.features;
  if (wbc.ok) { countryMeta = { source: wbc.ok.source, url: wbc.ok.url, retrieved: wbc.ok.retrieved }; for (const c of wbc.ok.countries) CTRY.set(c.iso3, { ...c, geo: geoOf(c.iso3, c.wbRegion) }); }
  else countryMeta = { err: wbc.err };
  for (const f of geo.features) if (/^[A-Z]{3}$/.test(f.id) && !CTRY.has(f.id)) CTRY.set(f.id, { iso3: f.id, name: f.properties.name, wbRegion: null, income: null, capital: null, geo: geoOf(f.id, null), noWb: NO_WB[f.id] || "Not in the World Bank country list." });
  for (const c of Object.values(ASIA_SUBREGIONS).flat()) if (!CTRY.has(c)) CTRY.set(c, { iso3: c, name: SMALL_PLACES[c]?.name || c, geo: geoOf(c, null), noWb: "Not in the World Bank country list." });
  for (const [c, x] of CTRY) if (!CENTER[c] && Number.isFinite(x.lon)) CENTER[c] = [x.lon, x.lat];
}
export const nameOf = (c) => (c === "EMU" ? "Euro area" : CTRY.get(c)?.name || c);
export const countryCodes = () => [...CTRY.keys()].filter((c) => !CTRY.get(c).noWb);

/* formatting */
export function fmt(f, v) {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v), sgn = v < 0 ? "−" : "";
  const big = (x) => (x >= 1e12 ? `${(x / 1e12).toFixed(2)}tn` : x >= 1e9 ? `${(x / 1e9).toFixed(1)}bn` : x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e3 ? `${(x / 1e3).toFixed(1)}k` : x.toFixed(0));
  if (f === "count") return sgn + big(a);
  if (f === "usd") return `${sgn}$${big(a)}`;
  if (f === "usd0") return `${sgn}$${Math.round(a).toLocaleString("en-US")}`;
  if (f === "pct") return `${sgn}${a.toFixed(1)}%`;
  if (f === "pct2") return `${sgn}${a.toFixed(2)}%`;
  if (f === "bp") { const r = Math.round(v); return r === 0 ? "0 bp" : `${r > 0 ? "+" : "−"}${Math.abs(r)} bp`; }
  if (f === "num1") return sgn + a.toLocaleString("en-US", { maximumFractionDigits: 1 });
  return sgn + a.toLocaleString("en-US", { maximumFractionDigits: f === "fx" ? 4 : 2 });
}
export const when = (iso) => (iso ? new Date(iso).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }) : "—");
export const $ = (s, r = document) => /** @type {HTMLElement} */ (r.querySelector(s));
export const srcLink = (label, url) => `<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
export const unavailable = (what, err) => `<p class="empty">Data unavailable — ${what}.${err ? ` <span class="muted">(${String(err).slice(0, 120).replace(/[<>&]/g, "")})</span>` : ""}</p>`;
