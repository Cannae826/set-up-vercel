// @ts-check
/* SIMBA Treasury client data helpers. Official public data only; no placeholder fallback — a failed source is shown as unavailable. */
import { esc, f } from "/eqd/ui.js";
const memo = new Map();
async function getJson(u, ms = 20000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(u, { signal: ctl.signal }); let j = null; try { j = await r.json(); } catch {} if (!r.ok) throw new Error(j?.error || `HTTP ${r.status}`); return j; }
  catch (e) { throw new Error(/** @type {any} */ (e).name === "AbortError" ? `no answer within ${ms / 1000}s` : /** @type {any} */ (e).message); } finally { clearTimeout(t); }
}
const once = (k, fn) => { if (!memo.has(k)) memo.set(k, fn().catch((e) => { memo.delete(k); throw e; })); return memo.get(k); };
export const api = (path) => once(path, () => getJson(`/api/treasury/${path}`));
/** FRED series → { id: [[date, value]] } plus errors; ids are sorted so the shared CDN cache key is stable. */
export async function fred(ids) { const j = await api(`fred?ids=${[...ids].sort().join(",")}`); const out = {}; for (const id of ids) out[id] = j.series?.[id]?.data || []; return { s: out, errors: j.errors || {}, source: j.source }; }
export const CURVE = [["1M", "DGS1MO", 1 / 12], ["3M", "DGS3MO", 0.25], ["6M", "DGS6MO", 0.5], ["1Y", "DGS1", 1], ["2Y", "DGS2", 2], ["3Y", "DGS3", 3], ["5Y", "DGS5", 5], ["7Y", "DGS7", 7], ["10Y", "DGS10", 10], ["20Y", "DGS20", 20], ["30Y", "DGS30", 30]];
export const CURVE_IDS = CURVE.map((c) => c[1]);
export { interp } from "./bondmath.js";
export const last = (d) => (d?.length ? d[d.length - 1] : null);
/** Value on or before a date (ISO). */
export function at(d, iso) { if (!d?.length) return null; let lo = 0, hi = d.length - 1, b = null; while (lo <= hi) { const m = (lo + hi) >> 1; if (d[m][0] <= iso) { b = d[m]; lo = m + 1; } else hi = m - 1; } return b; }
export const back = (iso, days) => new Date(Date.parse(iso) - days * 864e5).toISOString().slice(0, 10);
/** Curve snapshot [[years, yield]] on or before a date, using each tenor's latest value up to that date. */
export function curveAt(S, iso) { return CURVE.map(([lab, id, t]) => { const p = at(S[id], iso); return [t, p ? p[1] : null, lab, p?.[0]]; }); }
/** Spread series (b − a) in bp on common dates. */
export function spread(a, b) { const m = new Map(a.map((p) => [p[0], p[1]])); return b.filter((p) => m.has(p[0])).map((p) => [p[0], +((p[1] - /** @type {number} */ (m.get(p[0]))) * 100).toFixed(1)]); }
export const from = (d, iso) => (d || []).filter((p) => p[0] >= iso);
export const bp = (v, d = 0) => { if (v == null || !Number.isFinite(v)) return "—"; const r = +v.toFixed(d) || 0; return `${r > 0 ? "+" : ""}${f(r, d)} bp`; };
export const usd = (v, unit = 1) => { if (v == null || !Number.isFinite(v)) return "—"; const x = v * unit, a = Math.abs(x); return a >= 1e12 ? `$${f(x / 1e12, 2)}tn` : a >= 1e9 ? `$${f(x / 1e9, 1)}bn` : a >= 1e6 ? `$${f(x / 1e6, 0)}mn` : `$${f(x, 0)}`; };
export const asof = (iso, srcName, url) => `<span class="badge">${esc(srcName)}${iso ? ` · as of ${esc(iso)}` : ""}${url ? ` · <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">source</a>` : ""}</span>`;
export const unavailable = (what, err) => `<p class="warn">${esc(what)} unavailable${err ? `: ${esc(err)}` : ""}. Nothing is shown rather than estimated values.</p>`;
export const PERIODS = [["6M", 182], ["1Y", 365], ["3Y", 1096], ["5Y", 1826], ["10Y", 3652]];
export const periodSeg = (cur) => `<div class="seg" role="group" aria-label="Period">${PERIODS.map(([k]) => `<button data-per="${k}" aria-pressed="${k === cur}">${k}</button>`).join("")}</div>`;
export const perDays = (k) => (PERIODS.find((p) => p[0] === k) || PERIODS[1])[1];
/** Yield-curve chart: x = tenor index (labelled), several dated snapshots. series: [{name, color, pts:[[years,yield,label]]}] */
export function curveChart(el, series, o = {}) {
  const labs = CURVE.map((c) => c[0]), W = 760, H = o.h || 280, m = { l: 46, r: 14, t: 12, b: 26 }, ys = series.flatMap((s) => s.pts.map((p) => p[1]).filter((v) => v != null));
  if (!ys.length) { el.innerHTML = `<p class="muted">No data.</p>`; return; }
  let y0 = Math.min(...ys), y1 = Math.max(...ys); const pad = (y1 - y0) * 0.08 || 0.25; y0 -= pad; y1 += pad;
  const sx = (i) => m.l + (i / (labs.length - 1)) * (W - m.l - m.r), sy = (y) => H - m.b - ((y - y0) / (y1 - y0)) * (H - m.t - m.b), yt = Array.from({ length: 5 }, (_, i) => y0 + ((y1 - y0) * i) / 4);
  el.innerHTML = `<div class="chartwrap"><svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(o.label || "Yield curve")}">${yt.map((y) => `<line x1="${m.l}" x2="${W - m.r}" y1="${sy(y)}" y2="${sy(y)}" class="grid"/><text x="${m.l - 6}" y="${sy(y) + 4}" text-anchor="end">${y.toFixed(2)}%</text>`).join("")}${labs.map((l, i) => `<text x="${sx(i)}" y="${H - 7}" text-anchor="middle">${l}</text>`).join("")}
    ${series.map((s) => { const pts = s.pts.map((p, i) => [i, p[1]]).filter((p) => p[1] != null); return `<path d="${pts.map((p, k) => `${k ? "L" : "M"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join("")}" fill="none" stroke="${s.color}" stroke-width="${s.w || 2}" ${s.dash ? 'stroke-dasharray="5 4"' : ""}/>${pts.map((p) => `<circle cx="${sx(p[0])}" cy="${sy(p[1])}" r="3" fill="${s.color}"><title>${esc(s.name)} ${labs[p[0]]}: ${p[1].toFixed(2)}%</title></circle>`).join("")}`; }).join("")}</svg>
    <div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join("")}</div></div>`;
}
export const COLORS = ["#1565C0", "#00897B", "#7B1FA2", "#9AA2AC", "#C2185B", "#EF6C00"];
