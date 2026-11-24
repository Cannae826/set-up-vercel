// @ts-check
/* Shared UI helpers for Power Intelligence: inputs, badges, formatting, SVG charts (vendored d3, ISC). */
export const $ = (s, r = document) => /** @type {HTMLElement} */ (r.querySelector(s));
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const PAL = ["#45B8A9", "#D6A34D", "#6FA3D8", "#C96C69", "#9C8BD6", "#7DBE7A", "#D98B4A", "#C77DA8", "#5FC4D8", "#A8B3B8", "#8E9C6B", "#B58B6B"];
export const TECH_COL = { Nuclear: "#9C8BD6", Hydro: "#5FC4D8", Wind: "#7DBE7A", Solar: "#E2C25B", "Gas CC": "#D98B4A", "Gas CT": "#C96C69", Coal: "#8a7f74", Oil: "#7a5c5c", Imports: "#A8B3B8", Battery: "#6FA3D8", Other: "#8E9C6B" };

/** Number formatting with explicit units. */
export function f(v, unit = "", d = 1) {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v), s = v < 0 ? "−" : "";
  if (unit === "$") return `${s}$${a >= 1e9 ? (a / 1e9).toFixed(2) + "bn" : a >= 1e6 ? (a / 1e6).toFixed(1) + "m" : a >= 1e4 ? Math.round(a).toLocaleString("en-US") : a.toFixed(d)}`;
  if (unit === "%") return `${s}${(a * 100).toFixed(d)}%`;
  const n = a >= 1e6 ? `${(a / 1e6).toFixed(2)}m` : a >= 1e4 ? Math.round(a).toLocaleString("en-US") : a.toFixed(d);
  return `${s}${n}${unit ? ` ${unit}` : ""}`;
}
export const fx = (v, d = 1) => (v == null || !Number.isFinite(v) ? "—" : `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(d)}×`);

/** Badges that keep observations and simulations visually distinct everywhere. */
export const badge = (kind) => kind === "obs"
  ? `<span class="badge obs" title="Sourced market observation">Market observation</span>`
  : kind === "hyp" ? `<span class="badge hyp" title="Values you enter; not market data">Hypothetical inputs</span>`
  : `<span class="badge sim" title="Model output from your assumptions; not an ISO price">Simulation</span>`;

/** Labelled numeric input (range + number kept in sync). */
export function field(id, label, value, min, max, step, unit = "", note = "") {
  return `<label class="fld" title="${esc(note)}"><span>${esc(label)}${unit ? ` <i>${esc(unit)}</i>` : ""}</span>
    <span class="pair"><input type="range" data-k="${id}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${esc(label)}"><input type="number" data-k="${id}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${esc(label)} value"></span></label>`;
}
/** Read all [data-k] inputs inside root into an object; keep range/number twins in sync. */
export function bind(root, onChange) {
  const read = () => { const o = {}; root.querySelectorAll("[data-k]").forEach((el) => { /** @type {any} */ const i = el; if (i.type === "range") return; o[i.getAttribute("data-k")] = i.type === "number" ? Number(i.value) : i.type === "checkbox" ? i.checked : i.value; }); return o; };
  root.addEventListener("input", (e) => {
    /** @type {any} */ const t = e.target; const k = t.getAttribute?.("data-k"); if (!k) return;
    root.querySelectorAll(`[data-k="${CSS.escape(k)}"]`).forEach((/** @type {any} */ x) => { if (x !== t && x.type !== "checkbox") x.value = t.value; });
    onChange(read());
  });
  root.addEventListener("change", (e) => { /** @type {any} */ const t = e.target; if (t.tagName === "SELECT" || t.type === "checkbox") onChange(read()); });
  onChange(read());
  return read;
}
export const kv = (rows) => `<dl class="kv">${rows.map(([k, v, cls = ""]) => `<dt>${k}</dt><dd class="${cls}">${v}</dd>`).join("")}</dl>`;
export const note = (t) => `<p class="note">${t}</p>`;
export const src = (t) => `<p class="src">${t}</p>`;

/* ---------------- charts ---------------- */
// @ts-ignore
const D3 = () => window.d3;
function frame(el, o) {
  const d3 = D3(), W = Math.max(280, el.clientWidth || 600), H = o.height || 240, M = { t: 10, r: 14, b: 28, l: 56 };
  const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("class", "chart").attr("role", "img").attr("aria-label", o.label || "chart");
  return { d3, W, H, M, svg };
}
function axes(c, xs, ys, o) {
  const { d3, svg, W, H, M } = c;
  svg.append("g").attr("transform", `translate(0,${H - M.b})`).call(o.xAxis ? o.xAxis(xs) : d3.axisBottom(xs).ticks(Math.min(8, W / 80)));
  svg.append("g").attr("transform", `translate(${M.l},0)`).call(d3.axisLeft(ys).ticks(5).tickFormat(o.yFmt || d3.format(",.0f")).tickSize(-(W - M.l - M.r))).call((g) => g.selectAll(".tick line").attr("stroke-opacity", 0.12)).call((g) => g.select(".domain").remove());
  if (ys.domain()[0] < 0 && ys.domain()[1] > 0) svg.append("line").attr("x1", M.l).attr("x2", W - M.r).attr("y1", ys(0)).attr("y2", ys(0)).attr("stroke", "#e5ecef").attr("stroke-opacity", 0.4);
  if (o.yLabel) svg.append("text").attr("x", M.l).attr("y", M.t + 2).attr("class", "ylab").text(o.yLabel);
}
function tooltip(el, c, xs, series, fmtX, fmtY) {
  const { d3, svg, W, H, M } = c, tip = document.createElement("div"); tip.className = "ctip"; tip.hidden = true;
  const rule = svg.append("line").attr("y1", M.t).attr("y2", H - M.b).attr("stroke", "#fff").attr("stroke-opacity", 0);
  svg.append("rect").attr("x", M.l).attr("y", M.t).attr("width", W - M.l - M.r).attr("height", H - M.t - M.b).attr("fill", "transparent")
    .on("pointermove", (e) => { const [mx] = d3.pointer(e), xv = xs.invert(mx); const rows = series.map((s) => { let b = null, bd = Infinity; for (const p of s.data) { const dd = Math.abs(+p[0] - +xv); if (dd < bd) { bd = dd; b = p; } } return b && { s, p: b }; }).filter(Boolean); if (!rows.length) return;
      rule.attr("x1", xs(rows[0].p[0])).attr("x2", xs(rows[0].p[0])).attr("stroke-opacity", 0.3); tip.hidden = false; tip.style.left = `${(Math.min(mx + 12, W - 200) / W) * 100}%`;
      tip.innerHTML = `<b>${esc(fmtX(rows[0].p[0]))}</b>` + rows.map(({ s, p }) => `<div><i style="background:${s.color}"></i>${esc(s.label)} <b>${esc(fmtY(p[1]))}</b></div>`).join(""); })
    .on("pointerleave", () => { tip.hidden = true; rule.attr("stroke-opacity", 0); });
  el.append(tip);
}
/** Line chart: series [{label,color,data:[[x,y]], step?, dash?}], x numeric or Date. Gaps (null y) stay gaps. */
export function lineChart(el, o) {
  const series = o.series.filter((s) => s.data.length); if (!series.length) { el.innerHTML = `<p class="empty">No observations.</p>`; return; }
  const c = frame(el, o), { d3, W, H, M, svg } = c, all = series.flatMap((s) => s.data).filter((p) => p[1] != null);
  const xs = (o.time ? d3.scaleUtc() : d3.scaleLinear()).domain(o.xDomain || d3.extent(all, (p) => p[0])).range([M.l, W - M.r]);
  let [a, b] = d3.extent(all, (p) => p[1]); if (o.zero) { a = Math.min(0, a); b = Math.max(0, b); } const pad = (b - a) * 0.08 || 1;
  const ys = d3.scaleLinear().domain([a - pad, b + pad]).nice().range([H - M.b, M.t]);
  axes(c, xs, ys, o);
  for (const s of series) { const ln = d3.line().defined((p) => p[1] != null && Number.isFinite(p[1])).x((p) => xs(p[0])).y((p) => ys(p[1])); if (s.step) ln.curve(d3.curveStepAfter); svg.append("path").attr("d", ln(s.data)).attr("fill", "none").attr("stroke", s.color).attr("stroke-width", s.width || 1.8).attr("stroke-dasharray", s.dash ? "5 4" : null); }
  el.innerHTML = ""; el.classList.add("chartwrap"); el.append(svg.node());
  tooltip(el, c, xs, series, o.fmtX || ((x) => (o.time ? new Date(x).toISOString().slice(0, 16).replace("T", " ") + " UTC" : String(x))), o.fmtY || ((v) => v.toFixed(2)));
  if (o.legend !== false) el.insertAdjacentHTML("beforeend", `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join("")}</div>`);
}
/** Stacked area (e.g. generation by fuel). layers: [{label,color,values:number[]}] aligned with xs (numbers or Dates). */
export function stackChart(el, o) {
  const c = frame(el, o), { d3, W, H, M, svg } = c, n = o.x.length;
  if (!n) { el.innerHTML = `<p class="empty">No observations.</p>`; return; }
  const keys = o.layers.map((l) => l.label), rows = o.x.map((x, i) => Object.fromEntries([["x", x], ...o.layers.map((l) => [l.label, Math.max(0, l.values[i] ?? 0)])]));
  const st = d3.stack().keys(keys)(rows), xs = (o.time ? d3.scaleUtc() : d3.scaleLinear()).domain(d3.extent(o.x)).range([M.l, W - M.r]);
  const lineMax = Math.max(0, ...(o.lines || []).flatMap((l) => l.values.filter(Number.isFinite)));
  const ys = d3.scaleLinear().domain([0, Math.max(d3.max(st.at(-1), (p) => p[1]), lineMax) * 1.05 || 1]).nice().range([H - M.b, M.t]);
  axes(c, xs, ys, o);
  st.forEach((layer, j) => svg.append("path").attr("d", d3.area().x((p) => xs(p.data.x)).y0((p) => ys(p[0])).y1((p) => ys(p[1]))(layer)).attr("fill", o.layers[j].color).attr("fill-opacity", 0.85));
  (o.lines || []).forEach((l) => svg.append("path").attr("d", d3.line().defined((p) => p != null).x((_, i) => xs(o.x[i])).y((p) => ys(p))(l.values)).attr("fill", "none").attr("stroke", l.color).attr("stroke-width", 2).attr("stroke-dasharray", l.dash ? "5 4" : null));
  el.innerHTML = ""; el.classList.add("chartwrap"); el.append(svg.node());
  el.insertAdjacentHTML("beforeend", `<div class="legend">${[...o.layers, ...(o.lines || [])].map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join("")}</div>`);
}
/** Merit-order supply stack: steps [{from,to,mc,tech,name,dispatched}], demand line, clearing price. */
export function meritChart(el, steps, demand, price, o = {}) {
  const c = frame(el, { height: 300, ...o }), { d3, W, H, M, svg } = c, max = Math.max(demand * 1.1, steps.at(-1)?.to || 1);
  const xs = d3.scaleLinear().domain([0, max]).range([M.l, W - M.r]), ys = d3.scaleLinear().domain([Math.min(0, d3.min(steps, (s) => s.mc)), (d3.max(steps, (s) => s.mc) || 1) * 1.15]).nice().range([H - M.b, M.t]);
  axes(c, xs, ys, { yFmt: (v) => `$${v}`, yLabel: "$/MWh" });
  svg.append("g").selectAll("rect").data(steps.filter((s) => s.to > s.from)).join("rect").attr("x", (s) => xs(s.from)).attr("width", (s) => Math.max(0.5, xs(s.to) - xs(s.from) - 1)).attr("y", (s) => ys(Math.max(0, s.mc))).attr("height", (s) => Math.abs(ys(0) - ys(s.mc)) || 1)
    .attr("fill", (s) => TECH_COL[s.tech] || "#888").attr("fill-opacity", (s) => (s.dispatched > 0 ? 0.9 : 0.35)).append("title").text((s) => `${s.name}: ${s.to - s.from} MW available at $${s.mc.toFixed(2)}/MWh; dispatched ${s.dispatched.toFixed(0)} MW`);
  svg.append("line").attr("x1", xs(demand)).attr("x2", xs(demand)).attr("y1", M.t).attr("y2", H - M.b).attr("stroke", "#fff").attr("stroke-dasharray", "4 3");
  svg.append("text").attr("x", xs(demand) + 4).attr("y", M.t + 12).attr("class", "ylab").text(`Residual demand ${Math.round(demand)} MW`);
  if (price != null) { svg.append("line").attr("x1", M.l).attr("x2", W - M.r).attr("y1", ys(price)).attr("y2", ys(price)).attr("stroke", "#D6A34D").attr("stroke-width", 1.5); svg.append("text").attr("x", W - M.r - 4).attr("y", ys(price) - 5).attr("text-anchor", "end").attr("class", "ylab gold").text(`Modelled clearing price $${price.toFixed(2)}/MWh`); }
  svg.append("text").attr("x", W - M.r).attr("y", H - 2).attr("text-anchor", "end").attr("class", "ylab").text("Cumulative available capacity (MW)");
  el.innerHTML = ""; el.classList.add("chartwrap"); el.append(svg.node());
  const techs = [...new Set(steps.map((s) => s.tech))];
  el.insertAdjacentHTML("beforeend", `<div class="legend">${techs.map((t) => `<span><i style="background:${TECH_COL[t] || "#888"}"></i>${esc(t)}</span>`).join("")}<span class="muted">faded = not dispatched</span></div>`);
}
/** Bar chart of labelled values (e.g. cost breakdown). */
export function bars(el, items, o = {}) {
  const c = frame(el, { height: o.height || 220 }), { d3, W, H, M, svg } = c;
  const xs = d3.scaleBand().domain(items.map((d) => d.label)).range([M.l, W - M.r]).padding(0.25), ys = d3.scaleLinear().domain([Math.min(0, d3.min(items, (d) => d.value)), Math.max(0, d3.max(items, (d) => d.value))]).nice().range([H - M.b, M.t]);
  axes(c, xs, ys, { yFmt: o.yFmt, xAxis: (x) => d3.axisBottom(x) });
  svg.append("g").selectAll("rect").data(items).join("rect").attr("x", (d) => xs(d.label)).attr("width", xs.bandwidth()).attr("y", (d) => ys(Math.max(0, d.value))).attr("height", (d) => Math.abs(ys(d.value) - ys(0))).attr("fill", (d) => d.color || "#45B8A9").append("title").text((d) => `${d.label}: ${o.fmt ? o.fmt(d.value) : d.value}`);
  el.innerHTML = ""; el.classList.add("chartwrap"); el.append(svg.node());
}

/* ---------------- shared selections + data access ---------------- */
const KEY = "simba.power.v1";
/** Yesterday in New York (published, complete day). */
export const nyYesterday = () => new Date(Date.now() - 5 * 3600000 - 86400000).toISOString().slice(0, 10);
/** @type {any} */
export const S = (() => { let v = {}; try { v = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {} return { date: nyYesterday(), zone: "N.Y.C.", ...v }; })();
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }
const mem = new Map();
/** GET /api/power/... once per page load; resolves {ok} or {err} (never throws). */
export function api(path) {
  if (!mem.has(path)) mem.set(path, fetch(`/api/power/${path}`).then(async (r) => { const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` })); if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`); return { ok: j }; }).catch((e) => { mem.delete(path); return { err: String(e.message || e) }; }));
  return mem.get(path);
}
export const ymd = (d) => d.replace(/-/g, "");
export const when = (iso) => (iso ? new Date(iso).toISOString().slice(0, 16).replace("T", " ") + " UTC" : "—");
export const ZONES = [["CAPITL", "F – Capital"], ["CENTRL", "C – Central"], ["DUNWOD", "I – Dunwoodie"], ["GENESE", "B – Genesee"], ["HUD VL", "G – Hudson Valley"], ["LONGIL", "K – Long Island"], ["MHK VL", "E – Mohawk Valley"], ["MILLWD", "H – Millwood"], ["N.Y.C.", "J – New York City"], ["NORTH", "D – North"], ["WEST", "A – West"]];
export const unavailable = (what, err) => `<p class="warn">Data unavailable — ${esc(what)}${err ? `: <span class="muted">${esc(String(err).slice(0, 160))}</span>` : ""}</p>`;
/** Local hour-of-day (fractional) from a NYISO "MM/DD/YYYY HH:MM[:SS]" stamp. */
export const localHour = (s) => { const m = /(\d{2}):(\d{2})/.exec(s.slice(11)); return m ? +m[1] + +m[2] / 60 : NaN; };
