// @ts-check
/* SIMBA AIR client data layer. One shared live snapshot (polled every 30 s from /api/air/live, which is itself a
 * server/CDN-cached snapshot shared by all viewers), bounded dead-reckoning between observations, selected-aircraft
 * tracking (5 s), reference data loaders. Never fabricates aircraft: if the feed fails, the globe is empty and says so. */
import { airports, airlines, routes, fred, sec, latest, money } from "/commerce/data.js";
export { airports, airlines, routes, fred, sec, latest, money };
import { esc } from "/eqd/ui.js";
import { EXTRAP_CAP_S, STALE_S, dest, gcKm, displayPos } from "./ref.js";
export { EXTRAP_CAP_S, STALE_S, dest, gcKm, displayPos };

const within = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`no answer within ${ms / 1000}s`)), ms))]);
export async function getJson(u, ms = 15000) { const r = await within(fetch(u), ms); let j = null; try { j = await r.json(); } catch {} if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`); return j; }
const memo = new Map(); const once = (k, f) => { if (!memo.has(k)) memo.set(k, f().catch((e) => { memo.delete(k); throw e; })); return memo.get(k); };
export const aircraftDb = () => once("acdb", () => getJson("/air/data/aircraft.json"));
export const runways = () => once("rwy", () => getJson("/air/data/runways.json"));
export async function airportMap() { const j = await airports(); const m = new Map(), byIcao = new Map(); for (const r of j.rows) { const o = { iata: r[0], icao: r[1], name: r[2], city: r[3], country: r[4], lat: r[5], lon: r[6], size: r[7] }; m.set(r[0], o); if (r[1]) byIcao.set(r[1], o); } return { ...j, map: m, byIcao }; }

/** Row array → object using the server's column list. */
export function toObjs(j) { const c = j.cols; return (j.rows || []).map((r) => { const o = {}; c.forEach((k, i) => (o[k] = r[i])); o.srcName = j.srcNames?.[o.src] || "?"; return o; }); }
/* ---------- shared live snapshot ---------- */
const subs = new Set(); let timer = 0, inflight = null;
export const LIVE = { list: /** @type {any[]} */ ([]), byHex: new Map(), meta: /** @type {any} */ (null), error: /** @type {string|null} */ (null), fetchedAt: 0 };
async function pull() {
  if (inflight) return inflight;
  inflight = (async () => {
    try { const j = await getJson("/api/air/live", 30000); LIVE.list = toObjs(j); LIVE.byHex = new Map(LIVE.list.map((a) => [a.hex, a])); LIVE.meta = j; LIVE.error = null; LIVE.fetchedAt = Date.now(); }
    catch (e) { LIVE.error = String(/** @type {any} */ (e).message || e); }
    finally { inflight = null; }
    for (const f of subs) try { f(LIVE); } catch (e) { console.error(e); }
    paintFresh();
  })();
  return inflight;
}
/** Subscribe to snapshot updates; returns an unsubscribe function. Polling runs only while someone listens. */
export function onLive(f) { subs.add(f); if (LIVE.fetchedAt) f(LIVE); if (!timer) { timer = /** @type {any} */ (setInterval(() => { if (!document.hidden) pull(); }, 30000)); if (!LIVE.fetchedAt || Date.now() - LIVE.fetchedAt > 25000) pull(); } return () => { subs.delete(f); if (!subs.size) { clearInterval(timer); timer = 0; } }; }
export const refreshLive = () => pull();
export function freshness() {
  const m = LIVE.meta; if (LIVE.error && !m) return { label: "Live feed unavailable", cls: "st-unavailable", detail: LIVE.error };
  if (!m) return { label: "Connecting…", cls: "st-unavailable", detail: "" };
  const age = Math.round(Date.now() / 1000 - m.generated), stale = age > STALE_S || LIVE.error;
  return { label: `${LIVE.list.length.toLocaleString()} aircraft · snapshot ${age}s old`, cls: stale ? "st-stale" : "st-observed", detail: LIVE.error ? `Last refresh failed: ${LIVE.error}` : "" };
}
function paintFresh() { const el = document.getElementById("fresh"); if (!el) return; const f = freshness(); el.innerHTML = `<span class="st ${f.cls}" title="${esc(f.detail)}">${f.cls === "st-observed" ? "Live" : f.cls === "st-stale" ? "Stale" : "Offline"}</span> ${esc(f.label)}`; }
setInterval(paintFresh, 5000);

/* ---------- selected-aircraft tracking ---------- */
/** Poll one aircraft by ICAO24 every 5 s; keeps the trail observed during this session (not historical track data). */
export function track(hex, onUpdate) {
  let stop = false; const trail = []; let last = null;
  const seed = LIVE.byHex.get(hex); if (seed) { trail.push([seed.lat, seed.lon, seed.alt, seed.ts]); last = seed; }
  async function tick() {
    if (stop) return;
    try { const j = await getJson(`/api/air/search?hex=${hex}`, 10000); const a = toObjs(j)[0]; if (a) { last = a; if (!trail.length || trail[trail.length - 1][3] !== a.ts) trail.push([a.lat, a.lon, a.alt, a.ts]); LIVE.byHex.set(hex, Object.assign(LIVE.byHex.get(hex) || {}, a)); onUpdate({ a, trail, error: null }); } else onUpdate({ a: last, trail, error: "not currently received by the network" }); }
    catch (e) { onUpdate({ a: last, trail, error: String(/** @type {any} */ (e).message || e) }); }
    if (!stop) setTimeout(tick, 5000);
  }
  tick(); return () => { stop = true; };
}
/** Search live aircraft by callsign / registration / ICAO24 (server side, live positions only). */
export async function searchLive({ callsign = [], reg = [], hex = [] }) {
  const q = new URLSearchParams(); if (callsign.length) q.set("callsign", callsign.join(",")); if (reg.length) q.set("reg", reg.join(",")); if (hex.length) q.set("hex", hex.join(","));
  const j = await getJson(`/api/air/search?${q}`, 15000); return { ...j, list: toObjs(j) };
}
export async function nearby(lat, lon) { const j = await getJson(`/api/air/point?lat=${Math.round(lat)}&lon=${Math.round(lon)}`, 15000); return { ...j, list: toObjs(j) }; }

/* ---------- formatting & data-status tags ---------- */
export const ST = { observed: "Observed", reported: "Reported", estimated: "Estimated", historical: "Historical", simulated: "Simulated", unavailable: "Unavailable", stale: "Stale" };
export const tag = (k, title = "") => `<span class="st st-${k}"${title ? ` title="${esc(title)}"` : ""}>${ST[k] || k}</span>`;
export const unavailable = (why) => `<span class="muted">—</span> ${tag("unavailable", why)}`;
export const n0 = (v) => (v == null || !Number.isFinite(+v) ? "—" : Math.round(+v).toLocaleString("en-US"));
export const ago = (s) => (s == null ? "—" : s < 90 ? `${Math.round(s)} s ago` : s < 5400 ? `${Math.round(s / 60)} min ago` : `${(s / 3600).toFixed(1)} h ago`);
export const utc = (epochS) => (epochS ? new Date(epochS * 1000).toISOString().replace("T", " ").slice(0, 19) + " UTC" : "—");
/** FRED series via the shared server proxy — no dummy fallback in SIMBA AIR: failures are reported as unavailable. */
export const fredLive = (ids) => once(`fred:${ids}`, () => getJson(`/api/commerce/fred?ids=${ids.join(",")}`, 12000));
