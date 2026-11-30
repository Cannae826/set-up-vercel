// @ts-check
/* Shared UI helpers for the Equity Derivatives terminal: DOM, formatting, local storage, small SVG charts. */
export const $ = (s, r = document) => /** @type {HTMLElement} */ (r.querySelector(s));
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const COL = ["#1565C0", "#00897B", "#7B1FA2", "#2E7D32", "#C2185B", "#5F6773", "#EF6C00"];
/** Number formatting; null/NaN → "—". */
export function f(v, d = 2, suf = "") { return v == null || !Number.isFinite(v) ? "—" : `${v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}${suf}`; }
export const pct = (v, d = 1) => f(v == null ? null : v * 100, d, "%");
export const vp = (v, d = 1) => f(v == null ? null : v * 100, d); // vol points
export const sgn = (v, d = 2, suf = "") => (v == null || !Number.isFinite(v) ? "—" : `${v > 0 ? "+" : ""}${f(v, d, suf)}`);
export const cls = (v) => (v == null ? "" : v > 0 ? "up" : v < 0 ? "dn" : "");
export const note = (t) => `<p class="note">${t}</p>`;
export const badge = (t, k = "") => `<span class="badge ${k}">${t}</span>`;
export const src = (t) => `<p class="src">Source: ${t}</p>`;
export function store(key, val) { try { if (val === undefined) return JSON.parse(localStorage.getItem(key) || "null"); localStorage.setItem(key, JSON.stringify(val)); } catch {} return null; }
/** Cross-workspace session state (in memory): last analysed surface, last pricing request. */
export const S = { surface: null, spot: null, chainName: "", lastPrice: null, market: null };

/** JSON API helper with clear errors. */
export async function api(path) {
  const r = await fetch(path); let j = null; try { j = await r.json(); } catch {}
  if (!r.ok && !(j && j.series && Object.keys(j.series).length)) throw new Error(j?.error || `HTTP ${r.status}`);
  return j;
}

/** Responsive SVG line chart. series: [{name, color, data:[[x(date string|number), y]], dash}] */
export function lineChart(el, series, o = {}) {
  const W = 760, H = o.h || 260, m = { l: 46, r: 12, t: 10, b: 24 }, all = series.flatMap((s) => s.data);
  if (!all.length) { el.innerHTML = `<p class="muted">No data.</p>`; return; }
  const isDate = typeof all[0][0] === "string", X = (x) => (isDate ? Date.parse(x) : x);
  let x0 = Math.min(...all.map((p) => X(p[0]))), x1 = Math.max(...all.map((p) => X(p[0]))), y0 = Math.min(...all.map((p) => p[1]), ...(o.ref ?? [])), y1 = Math.max(...all.map((p) => p[1]), ...(o.ref ?? []));
  if (o.y0 != null) y0 = Math.min(y0, o.y0); const pad = (y1 - y0) * 0.06 || 1; y0 -= pad; y1 += pad; if (x1 === x0) x1 = x0 + 1;
  const sx = (x) => m.l + ((X(x) - x0) / (x1 - x0)) * (W - m.l - m.r), sy = (y) => H - m.b - ((y - y0) / (y1 - y0)) * (H - m.t - m.b);
  const yf = o.yfmt || ((v) => f(v, Math.abs(y1 - y0) < 5 ? 2 : 0)), xf = o.xfmt || ((x) => (isDate ? new Date(X(x)).toISOString().slice(0, 7) : f(x, 0)));
  const ticks = 5, yt = Array.from({ length: ticks }, (_, i) => y0 + ((y1 - y0) * i) / (ticks - 1)), xt = Array.from({ length: 5 }, (_, i) => x0 + ((x1 - x0) * i) / 4);
  const path = (d) => d.map((p, i) => `${i ? "L" : "M"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join("");
  el.innerHTML = `<div class="chartwrap"><svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(o.label || series.map((s) => s.name).join(", "))}">
    ${yt.map((y) => `<line x1="${m.l}" x2="${W - m.r}" y1="${sy(y)}" y2="${sy(y)}" class="grid"/><text x="${m.l - 6}" y="${sy(y) + 4}" text-anchor="end">${yf(y)}</text>`).join("")}
    ${xt.map((x) => `<text x="${sx(isDate ? new Date(x).toISOString() : x)}" y="${H - 6}" text-anchor="middle">${xf(isDate ? new Date(x).toISOString() : x)}</text>`).join("")}
    ${(o.ref || []).map((y) => `<line x1="${m.l}" x2="${W - m.r}" y1="${sy(y)}" y2="${sy(y)}" class="ref"/>`).join("")}
    ${series.map((s, i) => `<path d="${path(s.data)}" fill="none" stroke="${s.color || COL[i % COL.length]}" stroke-width="${s.w || 1.6}" ${s.dash ? 'stroke-dasharray="4 3"' : ""}/>${s.dots ? s.data.map((p) => `<circle cx="${sx(p[0])}" cy="${sy(p[1])}" r="2.6" fill="${s.color || COL[i % COL.length]}"/>`).join("") : ""}`).join("")}
    <line class="xh" y1="${m.t}" y2="${H - m.b}" x1="-10" x2="-10"/></svg>
    <div class="legend">${series.map((s, i) => `<span><i style="background:${s.color || COL[i % COL.length]}"></i>${esc(s.name)}</span>`).join("")}</div><div class="ctip" hidden></div></div>`;
  const svg = /** @type {SVGSVGElement} */ (el.querySelector("svg")), tip = /** @type {HTMLElement} */ (el.querySelector(".ctip")), xh = el.querySelector(".xh");
  svg.addEventListener("mousemove", (e) => {
    const b = svg.getBoundingClientRect(), px = ((e.clientX - b.left) / b.width) * W; if (px < m.l || px > W - m.r) { tip.hidden = true; return; }
    const xv = x0 + ((px - m.l) / (W - m.l - m.r)) * (x1 - x0); let lab = "", xs = null;
    const rows = series.map((s, i) => { let best = null, bd = Infinity; for (const p of s.data) { const d = Math.abs(X(p[0]) - xv); if (d < bd) { bd = d; best = p; } } if (best && xs == null) { xs = best[0]; lab = isDate ? String(best[0]).slice(0, 10) : f(best[0], 1); } return best ? `<span><i style="background:${s.color || COL[i % COL.length]}"></i>${esc(s.name)}: <b>${yf(best[1])}</b></span>` : ""; });
    xh?.setAttribute("x1", String(sx(xs))); xh?.setAttribute("x2", String(sx(xs)));
    tip.hidden = false; tip.innerHTML = `<div>${esc(o.xlab ? `${o.xlab} ${lab}` : lab)}</div>${rows.join("<br>")}`; tip.style.left = `${Math.min(((e.clientX - b.left) / b.width) * 100, 70)}%`;
  });
  svg.addEventListener("mouseleave", () => { tip.hidden = true; xh?.setAttribute("x1", "-10"); xh?.setAttribute("x2", "-10"); });
}
/** Colour for a heat cell: negative red, positive green, scaled by |v|/max. */
export function heat(v, max) { if (v == null || !Number.isFinite(v) || !max) return ""; const a = Math.min(1, Math.abs(v) / max) * 0.55; return `background:${v >= 0 ? `rgba(34,197,94,${a})` : `rgba(239,68,68,${a})`}`; }
/** Percentile rank of the last value in a window of values (0–1). */
export function pctRank(vals, x) { if (!vals.length) return null; let b = 0; for (const v of vals) if (v <= x) b++; return b / vals.length; }
