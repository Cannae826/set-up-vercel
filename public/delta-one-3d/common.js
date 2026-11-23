// @ts-check
/* Shared state, colours, formatting, tooltips, selection and the 3D stage helper for the Delta One subpages. */
import * as E from "/delta-one-3d/engine.js";
import { BENCHMARK_GROUPS, CLIENTS, COUNTERPARTIES, loadBook, simulatedReturns } from "/delta-one-3d/sim-data.js";
import { View3D } from "/delta-one-3d/view3d.js";

export { E, CLIENTS, COUNTERPARTIES };
export const BOOK = loadBook();
export const RETURNS = simulatedReturns(BOOK, 126);
export const CAT_OF = Object.fromEntries(CLIENTS.map((c) => [c.name, c.category]));
export const CP_INFO = Object.fromEntries(COUNTERPARTIES.map((c) => [c.name, c]));
export const GROUP_OF = BENCHMARK_GROUPS;
export const GROUPS = ["US broad market", "US technology", "US sectors", "Europe", "Japan", "Emerging markets", "Global"];

/* ---------- one colour per node type, used on every page ---------- */
export const CAT_COL = {
  "Hedge Funds": "#f5a524", "Pension Funds": "#3fb5f0", "Asset Managers": "#6c8cff", "Sovereign Wealth Funds": "#2dd4bf",
  "Insurance Companies": "#c084fc", "Banks and Broker-Dealers": "#f25f5c", "ETFs and Investment Funds": "#7bd389",
  "Family Offices": "#f2d16b", "Other Institutional Investors": "#a3acb9",
};
export const CAT_SHORT = {
  "Hedge Funds": "Hedge funds", "Pension Funds": "Pensions", "Asset Managers": "Asset managers", "Sovereign Wealth Funds": "Sovereign wealth",
  "Insurance Companies": "Insurers", "Banks and Broker-Dealers": "Banks & B-Ds", "ETFs and Investment Funds": "ETFs & funds",
  "Family Offices": "Family offices", "Other Institutional Investors": "Other institutions",
};
export const PCOL = { ETF: "#60a5fa", Future: "#a78bfa", TRS: "#fb923c", Basket: "#f472b6" };
export const PSHORT = { ETF: "ETFs", Future: "Futures", TRS: "TRS", Basket: "Baskets" };
export const UND_COL = "#cbd5e1", GROUP_COL = "#94a3b8", CP_COL = "#8fa3bf", MKT_COL = "#e5e7eb";
export const GOOD = "#22c55e", BAD = "#ef4444", AMBER = "#ffa028", INK = "#e6edf3", MUTED = "#8b98a8";
export const CAT2 = ["#3fb5f0", "#f5a524", "#6c8cff", "#2dd4bf", "#c084fc", "#f25f5c", "#7bd389", "#f2d16b", "#a3acb9"];
export const TYPE_LABEL = { client: "Client", counterparty: "Legal counterparty", product: "Product", underlying: "Benchmark", category: "Client type", group: "Benchmark group" };
export const PRESETS = { base: { name: "Base", v: [0, 18, 0, 60] }, crash: { name: "Crash −20%", v: [-20, 45, 15, 60] }, rally: { name: "Rally +12%", v: [12, 16, 0, 60] }, cpty: { name: "Counterparty stress", v: [-10, 35, 35, 75] } };

/* ---------- state (kept for the browser tab, so pages share the scenario and the selection) ---------- */
const KEY = "simba.d1.state.v1";
const DEFAULT = { move: 0, vol: 18, haircut: 0, lgd: 60, sel: null, focus: false, cats: [], prod: "all", heatRows: "client", heatMetric: "gross", entities: true, underlyings: true, labels: "auto", auto: true, pnlView: "total", pnlRange: "126", catMode: "gross", sort: ["gross", -1], geoTab: "map", geoDim: "market", geoMetric: "gross", geoProd: "all", geoSel: null, geoRegion: "global", geoSpin: false };
export const S = (() => { try { return { ...DEFAULT, ...JSON.parse(sessionStorage.getItem(KEY) || "{}") }; } catch { return { ...DEFAULT }; } })();
export function save() { try { const { move, vol, haircut, lgd, sel, focus, cats, prod, heatRows, heatMetric, entities, underlyings, labels, auto, pnlView, pnlRange, catMode, geoTab, geoDim, geoMetric, geoProd, geoSel, geoRegion, geoSpin } = S; sessionStorage.setItem(KEY, JSON.stringify({ move, vol, haircut, lgd, sel, focus, cats, prod, heatRows, heatMetric, entities, underlyings, labels, auto, pnlView, pnlRange, catMode, geoTab, geoDim, geoMetric, geoProd, geoSel, geoRegion, geoSpin })); } catch {} }

/* ---------- rows under the current scenario ---------- */
export let ALL = [], BASE = [];
const enrich = (p) => ({ ...E.positionMetrics(p), category: p.client ? CAT_OF[p.client] : null, group: GROUP_OF[p.underlying] ?? "Other" });
export function recompute() {
  ALL = E.scenarioBook(BOOK, S.move / 100).map(enrich);
  if (!BASE.length) BASE = BOOK.map(enrich);
}
export const stressOpts = () => ({ vol: S.vol / 100, haircut: S.haircut / 100, lgd: S.lgd / 100 });
export const stress = (rs) => E.counterpartyStress(rs, COUNTERPARTIES, stressOpts());
/** Position ids behind the current selection (or null when nothing is selected). */
export function selIds(sel = S.sel) {
  if (!sel) return null;
  const f = { client: "client", counterparty: "counterparty", product: "product", underlying: "underlying", category: "category", group: "group" }[sel.type];
  return new Set(ALL.filter((r) => r[f] === sel.key).map((r) => r.id));
}
export const selRows = (sel = S.sel) => { const ids = selIds(sel); return ids ? ALL.filter((r) => ids.has(r.id)) : ALL; };

/* ---------- formatting ---------- */
export const $ = (sel, root = document) => /** @type {HTMLElement} */ (root.querySelector(sel));
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export function money(v, { sign = false, dp } = {}) {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v), s = v < 0 ? "−" : sign && v > 0 ? "+" : "";
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(dp ?? 2)}bn`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(dp ?? 1)}M`;
  if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(dp ?? 0)}K`;
  return `${s}$${a.toFixed(0)}`;
}
export const pct = (v, dp = 1) => (Number.isFinite(v) ? `${(v * 100).toFixed(dp)}%` : "—");
export const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
export const fmtDate = (iso, long = false) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", long ? { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" });
export const width = (el) => Math.max(260, Math.floor(el.getBoundingClientRect().width));
export const short = (s, n = 22) => (String(s).length > n ? String(s).slice(0, n - 1) + "…" : String(s));
export const nameOf = (type, key) => (type === "product" ? E.PRODUCT_LABEL[key] : type === "category" ? key : key);
export function colorOf(type, key) {
  if (type === "client") return CAT_COL[CAT_OF[key]] ?? MUTED;
  if (type === "category") return CAT_COL[key] ?? MUTED;
  if (type === "product") return PCOL[key] ?? MUTED;
  if (type === "counterparty") return CP_INFO[key]?.client ? CP_COL : MKT_COL;
  if (type === "group") return GROUP_COL;
  return UND_COL;
}
export const kv = (pairs) => `<dl class="kv">${pairs.map(([k, v, c]) => `<dt>${esc(k)}</dt><dd class="${c || ""}">${esc(v)}</dd>`).join("")}</dl>`;
export function ticks(lo, hi, n = 5) {
  const span = hi - lo || Math.abs(hi) || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}
export function mix(a, b, t) { const h = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), A = h(a), B = h(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`; }

/* ---------- selection: one entity at a time (progressive disclosure) ---------- */
let onChange = () => {};
export function setOnChange(fn) { onChange = fn; }
/** Select an entity ("client", "counterparty", "product", "underlying", "category", "group"), or clear with null. */
export function select(type, key, { toggle = true } = {}) {
  S.sel = type == null ? null : toggle && S.sel && S.sel.type === type && S.sel.key === key ? null : { type, key };
  save(); onChange({ selection: true });
}
/** `data-sel="type|key"` attribute: clicking it selects that entity. */
export const selAttr = (type, key) => `data-sel="${esc(type)}|${esc(key)}" tabindex="0" role="button"`;

/* ---------- tooltips ---------- */
const TIPS = new Map(); let tipN = 0;
export const tipHtml = (title, pairs, hint, kicker, kcol) => `${kicker ? `<span class="k" style="color:${kcol || AMBER}">${esc(kicker)}</span>` : ""}<b>${esc(title)}</b>${pairs.map(([l, v, c]) => `<div class="r"><span>${esc(l)}</span><span class="${c || ""}">${esc(v)}</span></div>`).join("")}${hint ? `<div class="hint">${esc(hint)}</div>` : ""}`;
export function tip(title, pairs, hint = "Click to inspect", kicker = "", kcol = "") { const k = `t${++tipN}`; TIPS.set(k, tipHtml(title, pairs, hint, kicker, kcol)); return `data-tip="${k}"`; }
export function clearTips() { TIPS.clear(); }
const tipEl = () => $("#tip");
export function showTip(html, x, y) {
  const t = tipEl(); t.innerHTML = html; t.hidden = false;
  const r = t.getBoundingClientRect(), pad = 14;
  let left = x + pad, top = y + pad;
  if (left + r.width > innerWidth - 8) left = x - r.width - pad;
  if (top + r.height > innerHeight - 8) top = y - r.height - pad;
  t.style.left = `${Math.max(8, left)}px`; t.style.top = `${Math.max(8, top)}px`;
}
export const hideTip = () => { const t = tipEl(); if (t) t.hidden = true; };
document.addEventListener("pointermove", (e) => {
  const t = /** @type {Element} */ (e.target);
  if (t.closest?.("canvas")) return; // 3D views drive their own tooltip
  const el = t.closest?.("[data-tip]");
  if (el && TIPS.has(el.getAttribute("data-tip"))) showTip(TIPS.get(el.getAttribute("data-tip")), e.clientX, e.clientY);
  else if (!t.closest?.("#pnl-cap")) hideTip();
});
document.addEventListener("focusin", (e) => {
  const el = /** @type {Element} */ (e.target).closest?.("[data-tip]");
  if (el && TIPS.has(el.getAttribute("data-tip"))) { const r = el.getBoundingClientRect(); showTip(TIPS.get(el.getAttribute("data-tip")), r.right, r.top); }
});
document.addEventListener("focusout", hideTip);

/* ---------- 3D stage ---------- */
/**
 * Stage card markup. Tools and legend are filled by the page.
 * @param {string} id @param {string} title
 */
export const stageHtml = (id, title, { tall = false } = {}) => `
  <section class="card stagecard">
    <header><h2>${title}</h2><div class="tools" id="${id}-tools"></div></header>
    <div class="stage ${tall ? "tall" : ""}" id="${id}-stage">
      <canvas id="${id}-cv" tabindex="0" role="img" aria-label="${esc(title.replace(/<[^>]+>/g, ""))}. The tables and the detail panel show the same data as text."></canvas>
      <div class="zoom"><button type="button" data-zoom="in" data-stage="${id}" aria-label="Zoom in">+</button><button type="button" data-zoom="out" data-stage="${id}" aria-label="Zoom out">−</button><button type="button" data-zoom="fit" data-stage="${id}" aria-label="Fit to selection" title="Fit to selection" style="font-size:11px">⤢</button><button type="button" data-zoom="reset" data-stage="${id}" aria-label="Reset view" title="Reset view" style="font-size:12px">⟲</button></div>
      <div class="hint">Drag to rotate · scroll or pinch to zoom · right-drag to pan · click to inspect · double-click to reset</div>
    </div>
    <div class="stagefoot"><div class="legend" id="${id}-legend"></div></div>
  </section>`;

/** All live 3D views, so the shell can destroy them on page change and route zoom buttons. */
export const VIEWS = new Map();
/**
 * Create the 3D view for a stage. Items in the scene carry `ids` (position ids), `tip` and `sel` ([type, key]).
 * Hovering highlights every item sharing positions with the hovered one; clicking selects it.
 */
export function makeView(id) {
  const holder = { scene: null };
  const v = new View3D(/** @type {HTMLCanvasElement} */ ($(`#${id}-cv`)), {
    onHover: (it, x, y) => { holder.hover = it; if (it?.tip) showTip(it.tip, x, y); else hideTip(); highlight(v, holder); },
    onClick: (it) => { if (it?.sel) { select(it.sel[0], it.sel[1]); if (it.pos) v.focusOn(it.pos, Math.max(60, v.cam.dist * 0.75)); } else if (!it && S.sel) select(null); },
  });
  v.setAuto(S.auto);
  VIEWS.set(id, { v, holder });
  return { v, holder };
}
/** Dim everything that does not share positions with the hovered item, or with the selection. */
export function highlight(v, holder) {
  const sc = holder.scene; if (!sc) return;
  const ids = holder.hover?.ids ? new Set(holder.hover.ids) : selIds();
  if (!ids) { v.highlight(null); return; }
  const items = [...(sc.nodes || []), ...(sc.bars || []), ...(sc.edges || [])];
  v.highlight(items.filter((it) => (it.ids || []).some((i) => ids.has(i))).map((it) => it.id));
}
/** Put a scene on a view, keep it for highlighting, and mark the selected node. */
export function show(view, scene, animate = true) {
  view.holder.scene = scene;
  view.v.setScene(scene, animate);
  const s = S.sel; view.v.select(s ? `n:${s.type}:${s.key}` : null);
  highlight(view.v, view.holder);
}
/** Fit the camera to the selection's nodes (or the whole scene). */
export function fitSelection(view) {
  const sc = view.holder.scene; if (!sc) return;
  const ids = selIds();
  const pts = (sc.nodes || []).filter((n) => !ids || (n.ids || []).some((i) => ids.has(i))).map((n) => n.pos)
    .concat((sc.bars || []).filter((b) => !ids || (b.ids || []).some((i) => ids.has(i))).map((b) => [b.x, b.h / 2, b.z]));
  view.v.fitTo(pts.length ? pts : (sc.nodes || []).map((n) => n.pos));
}

/* ---------- small building blocks ---------- */
export function minibars(items, color) {
  const max = Math.max(1, ...items.map((i) => Math.abs(i.v)));
  return `<div class="minibars">${items.map((i) => `<div class="mb" ${i.sel ? selAttr(i.sel[0], i.sel[1]) : ""} ${i.tip || ""}><span>${i.dot ? `<span class="pdot ${i.sq ? "sq" : ""}" style="background:${i.dot}"></span>` : ""}${esc(i.k)}</span><b class="${i.cls || ""}">${esc(i.fmt ? i.fmt(i.v) : money(i.v, { dp: 1 }))}</b><div class="bar"><i style="width:${(100 * Math.abs(i.v) / max).toFixed(1)}%;background:${i.c || color}"></i></div></div>`).join("")}</div>`;
}
export function plist(rs) {
  return `<div class="plist">${rs.slice().sort((a, b) => b.gross - a.gross).map((r) => `<div><span><span class="pdot sq" style="background:${PCOL[r.product]}"></span>${esc(r.name)}</span><span class="${r.mv >= 0 ? "up" : "down"}">${esc(money(r.mv, { sign: true }))}</span></div>`).join("")}</div>`;
}
/** Layout helper: n points evenly on a circle. */
export const ringPts = (n, R, y = 0, a0 = 0) => [...Array(n)].map((_, i) => [Math.cos(a0 + (i / Math.max(1, n)) * Math.PI * 2) * R, y, Math.sin(a0 + (i / Math.max(1, n)) * Math.PI * 2) * R]);
