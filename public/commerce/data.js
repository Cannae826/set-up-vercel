// @ts-check
/* Client data access shared by SIMBA AIR and PICN. Every loader returns provenance and never waits more than a few
 * seconds; when FRED is unreachable a clearly labelled BETA dummy series is returned instead (mode:"dummy"). SEC
 * financials are never simulated: when SEC is unreachable the UI says so and lets the user type figures in. */
const within = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`no answer within ${ms / 1000}s`)), ms))]);
const getJson = async (u, ms = 5000) => { const r = await within(fetch(u), ms); let j = null; try { j = await r.json(); } catch {} if (!r.ok && !(j && j.series && Object.keys(j.series).length)) throw new Error(j?.error || `HTTP ${r.status}`); return j; };
const memo = new Map(); const once = (k, f) => { if (!memo.has(k)) memo.set(k, f().catch((e) => { memo.delete(k); throw e; })); return memo.get(k); };

const LAST = { RSAFS: 735000, RSGCS: 85000, RSHPCS: 39000, RSGMS: 77000, RSGASS: 52000, RSNSR: 125000, RSFSDP: 100000, DJFUELUSGULF: 2.15, LOADFACTOR: 84, AIRRPMTSID11: 82000000, CUSR0000SETG01: 260 };
/** Deterministic labelled dummy series (monthly; jet fuel daily-like weekly) used only when FRED is unreachable. */
export function dummySeries(id, seed = 7) {
  let a = [...id].reduce((s, c) => s * 31 + c.charCodeAt(0), seed) >>> 0; const u = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296);
  const out = [], end = LAST[id] ?? 100, n = id === "DJFUELUSGULF" ? 520 : 120, step = id === "DJFUELUSGULF" ? 7 : 30.44; let x = 0; const xs = [];
  for (let i = 0; i < n; i++) { x += (u() - 0.5) * (id === "DJFUELUSGULF" ? 0.05 : 0.02) + (id === "LOADFACTOR" ? 0 : 0.002); xs.push(x); }
  const k = Math.log(end) - xs[n - 1];
  for (let i = 0; i < n; i++) { const d = new Date(Date.now() - (n - 1 - i) * step * 86400000); const season = id === "LOADFACTOR" ? 4 * Math.sin((d.getUTCMonth() / 12) * 2 * Math.PI - 1.2) : 0; out.push([d.toISOString().slice(0, 10), +(Math.exp(xs[i] + k) + season).toFixed(id === "DJFUELUSGULF" ? 3 : 1)]); }
  return out;
}
export async function fred(ids) {
  return once(`fred:${ids}`, async () => {
    try { const j = await getJson(`/api/commerce/fred?ids=${ids.join(",")}`, 4000); if (Object.keys(j.series || {}).length) return { ...j, mode: "live" }; } catch {}
    return { mode: "dummy", source: "BETA DUMMY DATA — simulated, not FRED data", errors: {}, series: Object.fromEntries(ids.map((id) => [id, { label: id, data: dummySeries(id), url: "" }])) };
  });
}
/** SEC EDGAR XBRL facts via the existing Power Intelligence proxy (/api/power/sec-batch). */
export async function sec(tickers) { return once(`sec:${tickers}`, () => getJson(`/api/power/sec-batch?tickers=${tickers.join(",")}`, 12000)); }
/** Latest annual value of a concept from an SEC facts record. */
export function latest(f, concept) { const rows = f?.concepts?.[concept]?.rows; if (!rows?.length) return null; const r = rows[rows.length - 1]; return { val: r.val, end: r.end, fy: r.fy, form: r.form }; }
export const airports = () => once("airports", () => getJson("/air/data/airports.json", 8000));
export const routes = () => once("routes", () => getJson("/air/data/routes.json", 8000));
export const airlines = () => once("airlines", () => getJson("/air/data/airlines.json", 8000));
export async function airportIndex() { const j = await airports(); const m = new Map(); for (const r of j.rows) m.set(r[0], { iata: r[0], icao: r[1], name: r[2], city: r[3], country: r[4], lat: r[5], lon: r[6], size: r[7] }); return { ...j, map: m }; }
export async function opensky() { const r = await within(fetch("/api/commerce/opensky"), 9000); const j = await r.json(); if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`); return j; }
/** Money formatting: $61.6bn, $4.2m. */
export const money = (v, d = 1) => v == null || !Number.isFinite(v) ? "—" : Math.abs(v) >= 1e9 ? `$${(v / 1e9).toFixed(d)}bn` : Math.abs(v) >= 1e6 ? `$${(v / 1e6).toFixed(d)}m` : Math.abs(v) >= 1e3 ? `$${(v / 1e3).toFixed(d)}k` : `$${v.toFixed(0)}`;
export const KIND = { reported: ["Reported", "obs"], modeled: ["Modeled", "sim"], hypothetical: ["Assumption", "loc"], actual: ["Actual", "obs"] };
export const kindTag = (k) => `<span class="kind k-${k}">${(KIND[k] || [k])[0]}</span>`;
