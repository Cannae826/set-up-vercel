// @ts-check
/* Delta One exposure network: rendering and interaction only.
 * All maths lives in engine.js; all data in sim-data.js; the 3D drawing in view3d.js.
 * Every view is computed from the same scenario rows, so the 3D network, 3D heatmap, 2D charts and tables agree. */
import * as E from "/delta-one-3d/engine.js";
import { AS_OF, CLIENTS, COUNTERPARTIES, loadBook, simulatedReturns } from "/delta-one-3d/sim-data.js";
import { View3D } from "/delta-one-3d/view3d.js";

/* ---------- constants ---------- */
const BOOK = loadBook();
const RETURNS = simulatedReturns(BOOK, 126);
const CAT_OF = Object.fromEntries(CLIENTS.map((c) => [c.name, c.category]));
const CP_INFO = Object.fromEntries(COUNTERPARTIES.map((c) => [c.name, c]));
const CAT_COL = {
  "Hedge Funds": "#f5a524", "Pension Funds": "#3fb5f0", "Asset Managers": "#6c8cff", "Sovereign Wealth Funds": "#2dd4bf",
  "Insurance Companies": "#c084fc", "Banks and Broker-Dealers": "#f25f5c", "ETFs and Investment Funds": "#7bd389",
  "Family Offices": "#f2d16b", "Other Institutional Investors": "#a3acb9",
};
const CAT_SHORT = {
  "Hedge Funds": "Hedge funds", "Pension Funds": "Pensions", "Asset Managers": "Asset managers", "Sovereign Wealth Funds": "Sovereign wealth",
  "Insurance Companies": "Insurers", "Banks and Broker-Dealers": "Banks & B-Ds", "ETFs and Investment Funds": "ETFs & funds",
  "Family Offices": "Family offices", "Other Institutional Investors": "Other institutions",
};
const PCOL = { ETF: "#60a5fa", Future: "#a78bfa", TRS: "#fb923c", Basket: "#f472b6" };
const PSHORT = { ETF: "ETFs", Future: "Futures", TRS: "TRS", Basket: "Baskets" };
const UND_COL = "#cbd5e1", CP_COL = "#8fa3bf", MKT_COL = "#e5e7eb";
const GOOD = "#22c55e", BAD = "#ef4444", AMBER = "#ffa028", INK = "#e6edf3", MUTED = "#8b98a8";
const CAT2 = ["#3fb5f0", "#f5a524", "#6c8cff", "#2dd4bf", "#c084fc", "#f25f5c", "#7bd389", "#f2d16b", "#a3acb9"];
const DIMS = ["category", "client", "counterparty", "product", "underlying", "region", "sector"];
const DIM_LABEL = { category: "Client type", client: "Client", counterparty: "Counterparty", product: "Product", underlying: "Underlying", region: "Region", sector: "Sector" };
const PRESETS = { base: [0, 18, 0, 60], crash: [-20, 45, 15, 60], rally: [12, 16, 0, 60], cpty: [-10, 35, 35, 75] };

/** UI state */
const S = {
  view: "network", f: Object.fromEntries(DIMS.map((d) => [d, null])),
  move: 0, vol: 18, haircut: 0, lgd: 60,
  entities: true, underlyings: true, labels: true, auto: true, heatRows: "client", heatMetric: "gross",
  catMode: "gross", prodMode: "ls", pnlView: "total", pnlRange: "126", sort: ["gross", -1], open: null,
  hover: null,
};

/* ---------- formatting ---------- */
const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function money(v, { sign = false, dp } = {}) {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v), s = v < 0 ? "−" : sign && v > 0 ? "+" : "";
  if (a >= 1e9) return `${s}$${(a / 1e9).toFixed(dp ?? 2)}bn`;
  if (a >= 1e6) return `${s}$${(a / 1e6).toFixed(dp ?? 1)}M`;
  if (a >= 1e3) return `${s}$${(a / 1e3).toFixed(dp ?? 0)}K`;
  return `${s}$${a.toFixed(0)}`;
}
const pct = (v, dp = 1) => (Number.isFinite(v) ? `${(v * 100).toFixed(dp)}%` : "—");
const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
const fmtDate = (iso, long = false) => new Date(iso + "T12:00:00Z").toLocaleDateString("en-US", long ? { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" } : { month: "short", day: "numeric", timeZone: "UTC" });
const width = (el) => Math.max(280, Math.floor(el.getBoundingClientRect().width));
const short = (s, n = 22) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
const catOf = (r) => (r.client ? CAT_OF[r.client] : null);

/* ---------- rows (scenario applied, then filters) ---------- */
let ALL = [];   // all scenario rows
let BASE = [];  // all rows at current marks (for scenario P&L)
function recompute() {
  ALL = E.scenarioBook(BOOK, S.move / 100).map((p) => ({ ...E.positionMetrics(p), category: catOf(p) }));
  if (!BASE.length) BASE = BOOK.map((p) => ({ ...E.positionMetrics(p), category: catOf(p) }));
}
const pass = (r, except = null) => DIMS.every((d) => d === except || !S.f[d] || r[d] === S.f[d]);
const rows = (except = null) => ALL.filter((r) => pass(r, except));
const anyFilter = () => DIMS.some((d) => S.f[d]);
const isDim = (dim, key) => S.f[dim] && S.f[dim] !== key;
const stressOpts = () => ({ vol: S.vol / 100, haircut: S.haircut / 100, lgd: S.lgd / 100 });
const stress = (rs) => E.counterpartyStress(rs, COUNTERPARTIES, stressOpts());

/* ---------- tooltips ---------- */
const TIPS = new Map(); let tipN = 0;
const tipHtml = (title, pairs, hint, kicker, kcol) => `${kicker ? `<span class="k" style="color:${kcol || AMBER}">${esc(kicker)}</span>` : ""}<b>${esc(title)}</b>${pairs.map(([l, v, c]) => `<div class="r"><span>${esc(l)}</span><span class="${c || ""}">${esc(v)}</span></div>`).join("")}${hint ? `<div class="hint">${esc(hint)}</div>` : ""}`;
function tip(title, pairs, hint = "Click to drill down", kicker = "", kcol = "") { const k = `t${++tipN}`; TIPS.set(k, tipHtml(title, pairs, hint, kicker, kcol)); return `data-tip="${k}"`; }
const tipEl = $("#tip");
function showTip(html, x, y) {
  tipEl.innerHTML = html; tipEl.hidden = false;
  const r = tipEl.getBoundingClientRect(), pad = 14;
  let left = x + pad, top = y + pad;
  if (left + r.width > innerWidth - 8) left = x - r.width - pad;
  if (top + r.height > innerHeight - 8) top = y - r.height - pad;
  tipEl.style.left = `${Math.max(8, left)}px`; tipEl.style.top = `${Math.max(8, top)}px`;
}
const hideTip = () => { tipEl.hidden = true; };
document.addEventListener("pointermove", (e) => {
  const t = /** @type {Element} */ (e.target);
  if (t.closest?.("#cv")) return; // the 3D view drives its own tooltip
  const el = t.closest?.("[data-tip]");
  if (el && TIPS.has(el.getAttribute("data-tip"))) showTip(TIPS.get(el.getAttribute("data-tip")), e.clientX, e.clientY);
  else if (!t.closest?.("#pnl-cap")) hideTip();
});
document.addEventListener("focusin", (e) => {
  const el = /** @type {Element} */ (e.target).closest?.("[data-tip]");
  if (el && TIPS.has(el.getAttribute("data-tip"))) { const r = el.getBoundingClientRect(); showTip(TIPS.get(el.getAttribute("data-tip")), r.right, r.top); }
});
document.addEventListener("focusout", hideTip);
const act = (f) => `data-f="${esc(f)}" tabindex="0" role="button"`;

/* ---------- KPIs ---------- */
function renderKpis() {
  const rs = rows(), t = E.sumUp(rs), base = E.sumUp(BASE.filter((r) => pass(r)));
  const st = stress(rs), exp = st.reduce((a, c) => a + c.exposure, 0), el = st.reduce((a, c) => a + c.expectedLoss, 0);
  const cb = E.clientBreakdown(rs, CLIENTS);
  const scen = t.pnl - base.pnl;
  const cards = [
    ["Gross exposure", money(t.gross), `${t.count} positions`],
    ["Net exposure", money(t.net, { sign: true }), `${pct(t.gross ? t.net / t.gross : 0)} of gross`, cls(t.net)],
    ["β-adj delta", money(t.betaDelta, { sign: true }), "vs S&P 500", cls(t.betaDelta)],
    ["Scenario P&L", S.move ? money(scen, { sign: true }) : "—", S.move ? `S&P ${S.move > 0 ? "+" : ""}${S.move}%` : "move the equity slider", cls(scen)],
    ["1-day VaR 99%", money(E.betaVaR(rs, S.vol / 100)), `β only · vol ${S.vol}%`],
    ["Credit exposure", money(exp), (() => { const n = st.filter((c) => c.exposure > 0).length; return `${n} counterpart${n === 1 ? "y" : "ies"}`; })(), exp > 0 ? "warn" : ""],
    ["Expected loss", money(el), `LGD ${S.lgd}% · haircut ${S.haircut}%`, el > 0 ? "down" : ""],
    ["Largest client", cb.top ? pct(cb.top.share, 0) : "—", cb.top ? short(cb.top.key, 24) : "", ""],
    ["Unrealised P&L", money(t.pnl, { sign: true }), `carry ${money(t.carry, { sign: true })}`, cls(t.pnl)],
  ];
  $("#kpis").innerHTML = cards.map(([l, v, sub, c]) => `<div class="stat"><span class="l">${esc(l)}</span><span class="v ${c || ""}" title="${esc(v)}">${esc(v)}</span><span class="s" title="${esc(sub)}">${esc(sub)}</span></div>`).join("");
}

/* ---------- filter bar ---------- */
function labelFor(d, v) { return d === "product" ? E.PRODUCT_LABEL[v] : v; }
function renderFilters() {
  const on = DIMS.filter((d) => S.f[d]);
  $("#filters").innerHTML = on.length
    ? `<span>Drill-down:</span>${on.map((d) => `<span class="chip">${esc(DIM_LABEL[d])}: <b>${esc(labelFor(d, S.f[d]))}</b><button type="button" data-clear="${d}" aria-label="Remove ${esc(DIM_LABEL[d])} filter">×</button></span>`).join("")}<button type="button" class="linkbtn" data-clear="all">Clear all</button>`
    : `<span>Whole book. Click a node, bar, cell, slice or row to drill down · Esc clears.</span>`;
}

/* =====================================================================
   3D
   ===================================================================== */
const view = new View3D(/** @type {HTMLCanvasElement} */ ($("#cv")), {
  onHover: (it, x, y) => { S.hover = it; if (it && it.tip) showTip(it.tip, x, y); else hideTip(); applyHighlight(); },
  onClick: (it) => { if (it && it.f) { applyFilter(it.f, true); if (it.pos) view.focusOn(it.pos); } },
});

/** Node ids and edge ids touched by a set of position ids. */
function touched(graph, ids) {
  const set = new Set(ids), out = [];
  for (const n of graph.nodes) if (n.ids.some((i) => set.has(i))) out.push(`n:${n.id}`);
  for (const e of graph.edges) if (e.ids.some((i) => set.has(i))) out.push(`e:${e.id}`);
  return out;
}
let GRAPH = null;
function applyHighlight() {
  if (S.view !== "network" || !GRAPH) {
    if (S.view === "heat") {
      const hovIds = S.hover?.ids;
      if (hovIds) view.highlight([S.hover.id]); else view.highlight(anyFilter() ? HEAT_ON : null);
    }
    return;
  }
  const hovIds = S.hover?.ids;
  if (hovIds) view.highlight(touched(GRAPH, hovIds));
  else if (anyFilter()) view.highlight(touched(GRAPH, rows().map((r) => r.id)));
  else view.highlight(null);
}

function nodeTip(n, st) {
  const pairs = [["Gross", money(n.gross)], ["Net", money(n.net, { sign: true }), cls(n.net)], ["Unrealised P&L", money(n.pnl, { sign: true }), cls(n.pnl)], ["Positions", String(n.ids.length)]];
  if (n.type === "client") return tipHtml(n.key, pairs, "Click for the client's positions and risk", CAT_SHORT[n.category], CAT_COL[n.category]);
  if (n.type === "counterparty") {
    const c = st.find((x) => x.key === n.key), info = CP_INFO[n.key];
    const extra = info?.kind === "Bilateral" && c ? [["Collateral (after haircut)", money(c.collAfter)], ["Stressed credit exposure", money(c.exposure), c.exposure > 0 ? "down" : ""]] : [["Credit", info?.kind === "Cleared" ? "Cleared, margined daily" : "Cash securities, settled"]];
    return tipHtml(n.key, pairs.concat(extra), "Click for the legal entity's risk", info?.client ? `Legal entity · ${info.client}` : info?.type ?? "Counterparty", info?.client ? CP_COL : MKT_COL);
  }
  if (n.type === "product") return tipHtml(E.PRODUCT_LABEL[n.key], pairs, "Click to see who trades it", "Product", PCOL[n.key]);
  return tipHtml(n.key, pairs, "Click to see the positions on it", `Underlying · ${n.region}`, UND_COL);
}

const LAYOUT = { client: { R: 60, y: 27 }, counterparty: { R: 43, y: 11 }, market: { R: 20, y: 11 }, product: { R: 10, y: -5 }, underlying: { R: 46, y: -22 } };
function networkScene() {
  GRAPH = E.buildGraph(ALL, CLIENTS, COUNTERPARTIES, { entities: S.entities, underlyings: S.underlyings });
  const st = stress(ALL);
  const N = GRAPH.nodes;
  const tierMax = (t) => Math.max(1, ...N.filter((n) => n.type === t).map((n) => n.gross));
  const size = (n, lo, hi) => lo + (hi - lo) * Math.sqrt(n.gross / tierMax(n.type));
  // clients around the outer ring, grouped by category
  const clients = N.filter((n) => n.type === "client").sort((a, b) => E.CATEGORIES.indexOf(a.category) - E.CATEGORIES.indexOf(b.category) || b.gross - a.gross);
  const ang = {};
  clients.forEach((n, i) => { ang[n.key] = (i / clients.length) * Math.PI * 2; });
  const pos = {};
  const ring = (a, R, y) => [Math.cos(a) * R, y, Math.sin(a) * R];
  clients.forEach((n) => { pos[n.id] = ring(ang[n.key], LAYOUT.client.R, LAYOUT.client.y); });
  // legal entities under their client; market counterparties on an inner ring
  const cps = N.filter((n) => n.type === "counterparty");
  const byClient = {};
  for (const n of cps) if (n.client) (byClient[n.client] ||= []).push(n);
  for (const [cl, list] of Object.entries(byClient)) list.forEach((n, i) => { pos[n.id] = ring((ang[cl] ?? 0) + (i - (list.length - 1) / 2) * 0.16, LAYOUT.counterparty.R, LAYOUT.counterparty.y); });
  const mk = cps.filter((n) => !n.client);
  mk.forEach((n, i) => { pos[n.id] = ring(Math.PI / 6 + (i / mk.length) * Math.PI * 2, LAYOUT.market.R, LAYOUT.market.y); });
  // products in a square at the core
  E.PRODUCTS.forEach((p, i) => { pos[`product:${p}`] = ring(Math.PI / 4 + i * Math.PI / 2, LAYOUT.product.R, LAYOUT.product.y); });
  // underlyings on the lower ring, ordered by the average angle of the clients that trade them
  const unds = N.filter((n) => n.type === "underlying");
  const uAng = (n) => {
    const cl = ALL.filter((r) => r.underlying === n.key && r.client).map((r) => ang[r.client]);
    if (!cl.length) return 10;
    const sx = cl.reduce((a, v) => a + Math.cos(v), 0), sy = cl.reduce((a, v) => a + Math.sin(v), 0);
    return (Math.atan2(sy, sx) + Math.PI * 2) % (Math.PI * 2);
  };
  unds.sort((a, b) => uAng(a) - uAng(b)).forEach((n, i) => { pos[n.id] = ring((i / unds.length) * Math.PI * 2, LAYOUT.underlying.R, LAYOUT.underlying.y); });

  const nodes = N.map((n) => {
    const base = { id: `n:${n.id}`, pos: pos[n.id], label: n.type === "product" ? PSHORT[n.key] : short(n.key, 26), tip: nodeTip(n, st), ids: n.ids };
    if (n.type === "client") return { ...base, shape: "sphere", r: size(n, 1.5, 4.8), color: CAT_COL[n.category], labelAlways: S.labels, labelPriority: 2, f: `client|${n.key}` };
    if (n.type === "counterparty") {
      const c = st.find((x) => x.key === n.key);
      const ringCol = c && c.exposure > 0 ? (c.exposure > 15e6 ? BAD : AMBER) : null;
      return { ...base, shape: "octa", r: size(n, 1.2, 3.6), color: n.client ? CP_COL : MKT_COL, ring: ringCol, labelAlways: S.labels && !n.client, labelPriority: 1, f: `counterparty|${n.key}` };
    }
    if (n.type === "product") return { ...base, shape: "box", r: size(n, 2.4, 4.6), color: PCOL[n.key], labelAlways: true, labelPriority: 4, f: `product|${n.key}` };
    return { ...base, shape: "sphere", r: size(n, 1.1, 3.2), color: UND_COL, labelAlways: S.labels, labelPriority: 1, f: `underlying|${n.key}` };
  });
  const maxE = Math.max(1, ...GRAPH.edges.map((e) => e.gross));
  const nodeOf = Object.fromEntries(N.map((n) => [n.id, n]));
  const edges = GRAPH.edges.map((e) => {
    const a = nodeOf[e.a], b = nodeOf[e.b];
    const col = a.type === "client" ? CAT_COL[a.category] : b.type === "product" ? PCOL[b.key] : a.type === "product" ? PCOL[a.key] : UND_COL;
    const nameA = a.type === "product" ? E.PRODUCT_LABEL[a.key] : a.key, nameB = b.type === "product" ? E.PRODUCT_LABEL[b.key] : b.key;
    return { id: `e:${e.id}`, a: pos[e.a], b: pos[e.b], bend: 2.5, w: 0.8 + 11 * (e.gross / maxE), color: col, ids: e.ids,
      tip: tipHtml(`${nameA} → ${nameB}`, [["Gross", money(e.gross)], ["Net", money(e.net, { sign: true }), cls(e.net)], ["Positions", String(e.ids.length)]], "Line width = gross exposure · click to filter", "Trading relationship", col),
      f: [a, b].map((n) => `${n.type}|${n.key}`).join("&") };
  });
  return { nodes, edges, floor: { lines: [], texts: [] } };
}

let HEAT_ON = null;
function heatScene() {
  const rs = ALL, st = stress(rs);
  let keys, colorOf, labelOf, cols;
  if (S.heatRows === "category") {
    keys = E.CATEGORIES.filter((c) => rs.some((r) => r.category === c)); colorOf = (k) => CAT_COL[k]; labelOf = (k) => CAT_SHORT[k];
  } else if (S.heatRows === "client") {
    keys = CLIENTS.map((c) => c.name).filter((k) => rs.some((r) => r.client === k)).sort((a, b) => E.CATEGORIES.indexOf(CAT_OF[a]) - E.CATEGORIES.indexOf(CAT_OF[b]));
    colorOf = (k) => CAT_COL[CAT_OF[k]]; labelOf = (k) => short(k, 18);
  } else {
    keys = COUNTERPARTIES.map((c) => c.name).filter((k) => rs.some((r) => r.counterparty === k));
    colorOf = (k) => (CP_INFO[k]?.client ? CAT_COL[CAT_OF[CP_INFO[k].client]] : MKT_COL); labelOf = (k) => short(k, 18);
  }
  const rowField = S.heatRows === "category" ? "category" : S.heatRows === "client" ? "client" : "counterparty";
  cols = [...E.PRODUCTS]; if (S.heatRows === "counterparty") cols.push("Credit");
  const net = S.heatMetric === "net";
  const cells = [];
  for (const k of keys) for (const c of cols) {
    if (c === "Credit") {
      const x = st.find((s) => s.key === k);
      if (x && x.info.kind === "Bilateral") cells.push({ k, c, v: x.exposure, g: x.exposure, credit: x, ids: rs.filter((r) => r.counterparty === k && r.product === "TRS").map((r) => r.id) });
      continue;
    }
    const sub = rs.filter((r) => r[rowField] === k && r.product === c);
    if (!sub.length) continue;
    const t = E.sumUp(sub);
    cells.push({ k, c, v: net ? t.net : t.gross, g: t.gross, t, ids: sub.map((r) => r.id) });
  }
  const max = Math.max(1, ...cells.map((c) => Math.abs(c.v)));
  const dx = keys.length > 12 ? 5.2 : 7.5, dz = 8, H = 30;
  const x0 = -((keys.length - 1) * dx) / 2, z0 = -((cols.length - 1) * dz) / 2;
  const filtered = new Set(rows().map((r) => r.id));
  HEAT_ON = [];
  const bars = cells.map((c) => {
    const i = keys.indexOf(c.k), j = cols.indexOf(c.c), h = Math.max(0.15, H * Math.abs(c.v) / max);
    const color = c.c === "Credit" ? (c.v > 15e6 ? BAD : AMBER) : net ? (c.v >= 0 ? GOOD : BAD) : colorOf(c.k);
    const id = `b:${c.k}|${c.c}`;
    if (c.ids.some((x) => filtered.has(x))) HEAT_ON.push(id);
    const pairs = c.credit
      ? [["MTM owed to desk", money(c.credit.mtm, { sign: true }), cls(c.credit.mtm)], ["10-day add-on", money(c.credit.addOn)], ["Collateral (after haircut)", money(c.credit.collAfter)], ["Stressed exposure", money(c.credit.exposure), c.credit.exposure > 0 ? "down" : ""], ["Expected loss", money(c.credit.expectedLoss)]]
      : [["Gross", money(c.t.gross)], ["Net", money(c.t.net, { sign: true }), cls(c.t.net)], ["β-adj delta", money(c.t.betaDelta, { sign: true })], ["Unrealised P&L", money(c.t.pnl, { sign: true }), cls(c.t.pnl)], ["Positions", String(c.t.count)]];
    const rowLabel = S.heatRows === "category" ? c.k : c.k;
    return { id, x: x0 + i * dx, z: z0 + j * dz, w: dx * 0.62, d: dz * 0.6, h, color, ids: c.ids, label: money(c.v, { sign: net, dp: 0 }),
      tip: tipHtml(`${rowLabel} · ${c.c === "Credit" ? "Credit exposure" : E.PRODUCT_LABEL[c.c]}`, pairs, "Click to drill down", S.heatRows === "counterparty" ? "Counterparty" : S.heatRows === "client" ? CAT_SHORT[CAT_OF[c.k]] : "Client type", colorOf(c.k)),
      f: c.c === "Credit" ? `counterparty|${c.k}` : `${rowField}|${c.k}&product|${c.c}`, pos: [x0 + i * dx, h / 2, z0 + j * dz] };
  });
  const lines = [], texts = [];
  const xa = x0 - dx * 0.7, xb = x0 + (keys.length - 1) * dx + dx * 0.7, za = z0 - dz * 0.6, zb = z0 + (cols.length - 1) * dz + dz * 0.6;
  for (let j = 0; j <= cols.length; j++) { const z = za + j * (zb - za) / cols.length; lines.push([[xa, 0, z], [xb, 0, z]]); }
  for (let i = 0; i <= keys.length; i++) { const x = xa + i * (xb - xa) / keys.length; lines.push([[x, 0, za], [x, 0, zb]]); }
  keys.forEach((k, i) => texts.push({ pos: [x0 + i * dx, 0, zb + 1.5], text: labelOf(k), color: colorOf(k), size: 11, weight: 600, align: "right", rotate: -0.62 }));
  cols.forEach((c, j) => texts.push({ pos: [xb + 3, 0, z0 + j * dz], text: c === "Credit" ? "Credit exp." : PSHORT[c], align: "left", color: c === "Credit" ? AMBER : PCOL[c], size: 11.5, weight: 700 }));
  const extent = Math.max(xb - xa, zb - za);
  return { bars, nodes: [], edges: [], floor: { lines, texts }, home: { yaw: 0, pitch: 0.6, dist: Math.max(70, extent * 1.05), target: [0, 4, 4] } };
}

function render3d(animate = true) {
  if (S.view === "network") {
    const sc = networkScene();
    view.setScene(sc, animate);
    view.setHome({ yaw: 0.6, pitch: 0.34, dist: 175 * fitWide(1.25), target: [0, 0, 0] });
  } else if (S.view === "heat") {
    const sc = heatScene();
    view.setScene(sc, animate);
    view.setHome({ ...sc.home, dist: sc.home.dist * fitWide(1.5) });
  }
  view.select(selectedId());
  applyHighlight();
  renderStageChrome();
}
/** Pull the camera back on tall, narrow screens (the projection fits height, scenes are wide). */
function fitWide(aspect) { const r = view.W / Math.max(1, view.H); return r < aspect ? Math.min(2.2, aspect / r) : 1; }
function selectedId() {
  for (const d of ["client", "counterparty", "product", "underlying"]) if (S.f[d]) return `n:${d}:${S.f[d]}`;
  return null;
}

function renderStageChrome() {
  const net = S.view === "network";
  $("#stage-title").innerHTML = net ? `Client &amp; counterparty exposure network<small>3D</small>` : `Exposure heatmap<small>3D · bar height = ${S.heatMetric === "net" ? "|net|" : "gross"}</small>`;
  $("#stage-tools").innerHTML = net
    ? `<button type="button" class="tbtn" data-tog="entities" aria-pressed="${S.entities}">Legal entities</button><button type="button" class="tbtn" data-tog="underlyings" aria-pressed="${S.underlyings}">Underlyings</button><button type="button" class="tbtn" data-tog="labels" aria-pressed="${S.labels}">Labels</button><button type="button" class="tbtn" data-tog="auto" aria-pressed="${S.auto}">Auto-rotate</button>`
    : `<div class="seg" role="group" aria-label="Heatmap rows" data-seg="heatRows"><button type="button" data-v="category" aria-pressed="${S.heatRows === "category"}">Client types</button><button type="button" data-v="client" aria-pressed="${S.heatRows === "client"}">Clients</button><button type="button" data-v="counterparty" aria-pressed="${S.heatRows === "counterparty"}">Legal entities</button></div>
       <div class="seg" role="group" aria-label="Heatmap measure" data-seg="heatMetric"><button type="button" data-v="gross" aria-pressed="${S.heatMetric === "gross"}">Gross</button><button type="button" data-v="net" aria-pressed="${S.heatMetric === "net"}">Net</button></div>
       <button type="button" class="tbtn" data-tog="auto" aria-pressed="${S.auto}">Auto-rotate</button>`;
  const cats = E.CATEGORIES.map((c) => `<button type="button" data-f="category|${esc(c)}" aria-pressed="${S.f.category === c}"><i style="background:${CAT_COL[c]}"></i>${esc(CAT_SHORT[c])}</button>`).join("");
  $("#stage-legend").innerHTML = net
    ? `${cats}<span style="width:100%"></span><span><i class="dia" style="background:${CP_COL}"></i>Client legal entity</span><span><i class="dia" style="background:${MKT_COL}"></i>Market counterparty</span>${E.PRODUCTS.map((p) => `<span><i class="sq" style="background:${PCOL[p]}"></i>${esc(E.PRODUCT_LABEL[p])}</span>`).join("")}<span><i style="background:${UND_COL}"></i>Underlying</span><span><i style="background:transparent;border:2px solid ${AMBER}"></i>Credit exposure</span><span><i style="background:transparent;border:2px solid ${BAD}"></i>&gt; $15M</span><span>Size = gross within each tier · line width = gross on that link</span>`
    : S.heatRows === "counterparty" ? `<span>Bars coloured by the client behind each legal entity; market counterparties in white.</span><span><i class="sq" style="background:${AMBER}"></i>Credit exposure (stressed)</span><span><i class="sq" style="background:${BAD}"></i>&gt; $15M</span>`
    : S.heatMetric === "net" ? `<span><i class="sq" style="background:${GOOD}"></i>Net long</span><span><i class="sq" style="background:${BAD}"></i>Net short</span>` : cats;
}

/* =====================================================================
   2D charts
   ===================================================================== */
function ticks(lo, hi, n = 5) {
  const span = hi - lo || Math.abs(hi) || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

function renderCategoryChart() {
  const el = $("#c-cat"), W = width(el), rs = rows("category"), cb = E.clientBreakdown(rs, CLIENTS);
  const mode = S.catMode, val = (g) => mode === "gross" ? g.gross : mode === "net" ? g.net : mode === "beta" ? g.betaDelta : g.pnl;
  const cats = cb.byCategory;
  const labW = Math.min(170, W * 0.3), R = 90, rowH = 30, T = 6, H = T + Math.max(1, cats.length) * rowH + 22;
  const vals = cats.map(val).concat(0), lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const sx = (v) => labW + (v - lo) / span * (W - labW - R);
  let g = ticks(lo, hi, 4).map((v) => `<line class="grid-l" x1="${sx(v)}" x2="${sx(v)}" y1="${T}" y2="${H - 18}"/><text x="${sx(v)}" y="${H - 4}" text-anchor="middle">${esc(money(v, { dp: 0 }))}</text>`).join("");
  g += `<line class="zero" x1="${sx(0)}" x2="${sx(0)}" y1="${T}" y2="${H - 18}"/>`;
  cats.forEach((c, i) => {
    const y0 = T + i * rowH, v = val(c), col = mode === "gross" ? CAT_COL[c.key] : v >= 0 ? GOOD : BAD;
    const t = tip(c.key, [["Gross", money(c.gross)], ["Net", money(c.net, { sign: true }), cls(c.net)], ["β-adj delta", money(c.betaDelta, { sign: true })], ["Unrealised P&L", money(c.pnl, { sign: true }), cls(c.pnl)], ["Share of client gross", pct(c.share)], ["Clients", String(c.clients)], ["Largest client", c.top ?? "—"], ["Concentration (HHI)", c.hhi.toFixed(2)]], "Click to drill down", "Client type", CAT_COL[c.key]);
    g += `<g class="${isDim("category", c.key) ? "dim" : ""}" ${act(`category|${c.key}`)} ${t}><rect x="0" y="${y0}" width="${W}" height="${rowH}" fill="transparent"/>
      <circle cx="10" cy="${y0 + 14}" r="4.5" fill="${CAT_COL[c.key]}"/><text x="20" y="${y0 + 18}" style="fill:${INK};font-weight:500">${esc(short(c.key, Math.floor(labW / 6.6)))}</text>
      <rect x="${Math.min(sx(0), sx(v))}" y="${y0 + 6}" width="${Math.max(1, Math.abs(sx(v) - sx(0)))}" height="16" fill="${col}" rx="2"/>
      <text class="v" x="${Math.max(sx(0), sx(v)) + 6}" y="${y0 + 18}" style="font-size:10.5px">${esc(money(v, { sign: mode !== "gross" }))} <tspan style="fill:${MUTED}">${mode === "gross" ? pct(c.share, 0) : ""}</tspan></text></g>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Client exposure by institution type">${g}</svg>`;
}

function renderProduct() {
  const el = $("#c-product"), W = width(el), H = 260, L = 58, R = 10, T = 12, B = 40;
  const groups = E.groupBy(rows("product"), "product", E.PRODUCTS), mode = S.prodMode;
  const val = (g) => mode === "gross" ? [g.gross] : mode === "net" ? [g.net] : [g.long, g.short];
  const all = groups.flatMap(val).concat(0);
  let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.08 || 1; lo = lo < 0 ? lo - pad : 0; hi += pad;
  const y = (v) => T + (hi - v) / (hi - lo) * (H - T - B), bw = (W - L - R) / Math.max(groups.length, 1);
  let g = ticks(lo, hi).map((v) => `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${esc(money(v, { dp: 0 }))}</text>`).join("");
  g += `<line class="zero" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>`;
  groups.forEach((d, i) => {
    const cx = L + i * bw + bw / 2, w = Math.min(54, bw * 0.5);
    let bars = "";
    if (mode === "ls") {
      bars += `<rect x="${cx - w / 2}" y="${y(d.long)}" width="${w}" height="${Math.max(0, y(0) - y(d.long))}" fill="${GOOD}" opacity=".85" rx="2"/><rect x="${cx - w / 2}" y="${y(0)}" width="${w}" height="${Math.max(0, y(d.short) - y(0))}" fill="${BAD}" opacity=".85" rx="2"/>`;
      bars += `<path d="M${cx} ${y(d.net) - 6} l6 6 l-6 6 l-6 -6z" fill="${INK}" stroke="#0a0d12" stroke-width="1.5"/>`;
    } else {
      const v = val(d)[0], c = mode === "gross" ? PCOL[d.key] : v >= 0 ? GOOD : BAD;
      bars += `<rect x="${cx - w / 2}" y="${Math.min(y(v), y(0))}" width="${w}" height="${Math.abs(y(0) - y(v))}" fill="${c}" rx="2"/><text class="v" x="${cx}" y="${v >= 0 ? y(v) - 5 : y(v) + 13}" text-anchor="middle" style="font-size:10px">${esc(money(v, { sign: mode !== "gross", dp: 0 }))}</text>`;
    }
    g += `<g class="${isDim("product", d.key) ? "dim" : ""}" ${act(`product|${d.key}`)} ${tip(E.PRODUCT_LABEL[d.key], [["Gross", money(d.gross)], ["Net", money(d.net, { sign: true }), cls(d.net)], ["Long", money(d.long)], ["Short", money(d.short)], ["β-adj delta", money(d.betaDelta, { sign: true })], ["Unrealised P&L", money(d.pnl, { sign: true }), cls(d.pnl)]], "Click to drill down", "Product", PCOL[d.key])}>
      <rect x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B + 28}" fill="transparent"/>${bars}
      <text x="${cx}" y="${H - B + 16}" text-anchor="middle" style="fill:${PCOL[d.key]};font-weight:600">${esc(PSHORT[d.key])}</text><text x="${cx}" y="${H - B + 30}" text-anchor="middle">${esc(money(d.gross, { dp: 0 }))}</text></g>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Exposure by product">${g}</svg>`;
  $("#l-product").innerHTML = mode === "ls" ? `<span><i class="sq" style="background:${GOOD}"></i>Long</span><span><i class="sq" style="background:${BAD}"></i>Short</span><span><i class="dia" style="background:${INK}"></i>Net</span>` : "";
}

function renderCredit() {
  const el = $("#c-credit"), W = width(el), st = stress(rows("counterparty")).filter((c) => c.info.kind === "Bilateral").sort((a, b) => b.exposure - a.exposure || b.addOn - a.addOn);
  const labW = Math.min(150, W * 0.36), R = 60, rowH = 24, T = 4, H = T + Math.max(1, st.length) * rowH + 20;
  const max = Math.max(1, ...st.map((c) => Math.max(c.mtm + c.addOn, c.collAfter)));
  const sx = (v) => labW + Math.max(0, v) / max * (W - labW - R);
  let g = ticks(0, max, 3).map((v) => `<line class="grid-l" x1="${sx(v)}" x2="${sx(v)}" y1="${T}" y2="${H - 16}"/><text x="${sx(v)}" y="${H - 3}" text-anchor="middle">${esc(money(v, { dp: 0 }))}</text>`).join("");
  st.forEach((c, i) => {
    const y0 = T + i * rowH, need = Math.max(0, c.mtm + c.addOn), col = c.exposure > 15e6 ? BAD : AMBER;
    const t = tip(c.key, [["Client", c.info.client ?? "—"], ["MTM owed to desk", money(c.mtm, { sign: true }), cls(c.mtm)], ["10-day add-on", money(c.addOn)], ["Collateral (after haircut)", money(c.collAfter)], ["Stressed exposure", money(c.exposure), c.exposure > 0 ? "down" : ""], ["Expected loss", money(c.expectedLoss)]], "Click to drill down", "Legal entity", CP_COL);
    g += `<g class="${isDim("counterparty", c.key) ? "dim" : ""}" ${act(`counterparty|${c.key}`)} ${t}><rect x="0" y="${y0}" width="${W}" height="${rowH}" fill="transparent"/>
      <text x="${labW - 6}" y="${y0 + 15}" text-anchor="end" style="fill:${INK}">${esc(short(c.key, Math.floor(labW / 6.4)))}</text>
      <rect x="${labW}" y="${y0 + 5}" width="${sx(need) - labW}" height="13" fill="#2a3542" rx="2"/>
      ${c.exposure > 0 ? `<rect x="${sx(c.collAfter)}" y="${y0 + 5}" width="${Math.max(1, sx(need) - sx(c.collAfter))}" height="13" fill="${col}" rx="2"/>` : ""}
      <line x1="${sx(c.collAfter)}" x2="${sx(c.collAfter)}" y1="${y0 + 2}" y2="${y0 + 21}" stroke="${INK}" stroke-width="2"/>
      <text class="v" x="${Math.max(sx(need), sx(c.collAfter)) + 5}" y="${y0 + 15}" style="font-size:10px;fill:${c.exposure > 0 ? col : MUTED}">${esc(c.exposure > 0 ? money(c.exposure, { dp: 1 }) : "covered")}</text></g>`;
  });
  el.innerHTML = st.length ? `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Stressed counterparty credit exposure">${g}</svg>` : `<p class="explain">No bilateral swap counterparties in this selection.</p>`;
  $("#l-credit").innerHTML = `<span><i class="sq" style="background:#2a3542"></i>MTM + 10-day add-on</span><span><i class="sq" style="background:${INK};width:2px"></i>Collateral after haircut</span><span><i class="sq" style="background:${AMBER}"></i>Uncovered exposure</span>`;
}

function donut(dim, title, colorFn, labelFn = (k) => k) {
  const comp = E.composition(rows(dim).filter((r) => r[dim] != null), dim);
  const size = 160, r = 70, ir = 47, cx = size / 2, cy = size / 2, tot = comp.reduce((a, c) => a + c.gross, 0);
  let a0 = -Math.PI / 2, arcs = "";
  const p = (rad, ang) => `${cx + rad * Math.cos(ang)},${cy + rad * Math.sin(ang)}`;
  comp.forEach((c, i) => {
    const gap = comp.length > 1 ? 0.014 : 0, a1 = a0 + c.share * Math.PI * 2 - gap, large = a1 - a0 > Math.PI ? 1 : 0;
    const d = c.share >= 0.9999 ? `M${p(r, 0)} A${r} ${r} 0 1 1 ${p(r, Math.PI)} A${r} ${r} 0 1 1 ${p(r, 0)} M${p(ir, 0)} A${ir} ${ir} 0 1 0 ${p(ir, Math.PI)} A${ir} ${ir} 0 1 0 ${p(ir, 0)}z` : `M${p(r, a0)} A${r} ${r} 0 ${large} 1 ${p(r, a1)} L${p(ir, a1)} A${ir} ${ir} 0 ${large} 0 ${p(ir, a0)}z`;
    arcs += `<path d="${d}" fill="${colorFn(c.key, i)}" fill-rule="evenodd" class="${isDim(dim, c.key) ? "dim" : ""}" ${act(`${dim}|${c.key}`)} ${tip(labelFn(c.key), [["Share of gross", pct(c.share)], ["Gross", money(c.gross)], ["Net", money(c.net, { sign: true }), cls(c.net)]], "Click to drill down", title)}/>`;
    a0 = a1 + gap;
  });
  const sel = S.f[dim] ? comp.find((c) => c.key === S.f[dim]) : null;
  const centre = sel ? [pct(sel.share, 0), short(labelFn(sel.key), 16)] : [money(tot, { dp: tot >= 1e9 ? 2 : 0 }), "gross"];
  const list = comp.map((c, i) => `<li ${act(`${dim}|${c.key}`)} class="${isDim(dim, c.key) ? "dim" : ""}"><span><i style="background:${colorFn(c.key, i)}"></i>${esc(labelFn(c.key))}</span><span class="num">${pct(c.share, 0)}</span></li>`).join("");
  return `<div class="donut"><h3>${esc(title)}</h3><div class="chart"><svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(title)} composition">${arcs}<text x="${cx}" y="${cy}" text-anchor="middle" class="v" style="font-size:14px;font-weight:600">${esc(centre[0])}</text><text x="${cx}" y="${cy + 15}" text-anchor="middle" style="font-size:10px">${esc(centre[1])}</text></svg></div><ul>${list}</ul></div>`;
}
function renderDonuts() {
  $("#c-donuts").innerHTML = donut("category", "Client type", (k) => CAT_COL[k], (k) => CAT_SHORT[k]) + donut("product", "Product", (k) => PCOL[k], (k) => E.PRODUCT_LABEL[k])
    + donut("region", "Region", (_, i) => CAT2[i % CAT2.length]) + donut("sector", "Sector", (_, i) => CAT2[(i + 3) % CAT2.length]);
}

let PNL = null;
function renderPnl() {
  const el = $("#c-pnl"), W = width(el), H = 320, L = 62, R = 12, T = 12, mid = 196, B = 24;
  const ids = new Set(rows().map((r) => r.id));
  const hist = E.pnlHistory(BOOK.filter((p) => ids.has(p.id)), RETURNS).slice(-Number(S.pnlRange));
  if (!hist.length) { el.innerHTML = `<p class="explain">No positions in this selection.</p>`; $("#l-pnl").innerHTML = ""; return; }
  let c = 0; const byP = Object.fromEntries(E.PRODUCTS.map((p) => [p, 0]));
  const pts = hist.map((h) => { c += h.daily; E.PRODUCTS.forEach((p) => (byP[p] += h.byProduct[p])); return { ...h, cum: c, cumP: { ...byP } }; });
  const n = pts.length, x = (i) => L + (n === 1 ? 0 : i * (W - L - R) / (n - 1));
  const lines = S.pnlView === "product" ? E.PRODUCTS.filter((p) => pts.some((q) => q.byProduct[p] !== 0)).map((p) => ({ key: p, color: PCOL[p], vals: pts.map((q) => q.cumP[p]) })) : [{ key: "Book", color: AMBER, vals: pts.map((q) => q.cum) }];
  const allC = lines.flatMap((l) => l.vals).concat(0);
  let lo = Math.min(...allC), hi = Math.max(...allC); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
  const y = (v) => T + (hi - v) / (hi - lo) * (mid - T - 10);
  const dMax = Math.max(...pts.map((p) => Math.abs(p.daily)), 1), yd0 = mid + 8 + (H - B - mid - 8) / 2, yd = (v) => yd0 - v / dMax * (H - B - mid - 8) / 2;
  let g = ticks(lo, hi, 4).map((v) => `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${esc(money(v, { dp: 0 }))}</text>`).join("");
  g += `<line class="zero" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/><text x="${W - R}" y="${T + 4}" text-anchor="end" style="font-size:10px;font-weight:700;letter-spacing:.1em">CUMULATIVE</text>`;
  g += `<line class="zero" x1="${L}" x2="${W - R}" y1="${yd0}" y2="${yd0}"/><text x="${W - R}" y="${mid + 16}" text-anchor="end" style="font-size:10px;font-weight:700;letter-spacing:.1em">DAILY</text>`;
  g += `<text x="${L - 6}" y="${yd(dMax) + 8}" text-anchor="end">${esc(money(dMax, { dp: 1 }))}</text><text x="${L - 6}" y="${yd(-dMax)}" text-anchor="end">${esc(money(-dMax, { dp: 1 }))}</text>`;
  const bwid = Math.max(1, (W - L - R) / n * 0.7);
  g += pts.map((p, i) => `<rect x="${x(i) - bwid / 2}" y="${Math.min(yd(p.daily), yd0)}" width="${bwid}" height="${Math.max(0.5, Math.abs(yd(p.daily) - yd0))}" fill="${p.daily >= 0 ? GOOD : BAD}" opacity=".8"/>`).join("");
  g += lines.map((l) => `<polyline fill="none" stroke="${l.color}" stroke-width="2" stroke-linejoin="round" points="${l.vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"/>`).join("");
  const tk = n <= 6 ? [...Array(n).keys()] : [0, Math.round(n * .25), Math.round(n * .5), Math.round(n * .75), n - 1];
  g += tk.map((i) => `<text x="${x(i)}" y="${H - 5}" text-anchor="${i === 0 ? "start" : i === n - 1 ? "end" : "middle"}">${esc(fmtDate(pts[i].date))}</text>`).join("");
  g += `<g id="pnl-hover" visibility="hidden"><line x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="${INK}" stroke-dasharray="3 3" stroke-width="1"/></g><rect id="pnl-cap" x="${L}" y="${T}" width="${W - L - R}" height="${H - B - T}" fill="transparent" style="cursor:crosshair"/>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily and cumulative P&L, simulated">${g}</svg>`;
  PNL = { pts, x, L, R, W, n };
  const last = pts[n - 1], vol = Math.sqrt(pts.reduce((a, p) => a + p.daily ** 2, 0) / n);
  $("#l-pnl").innerHTML = (S.pnlView === "product" ? lines.map((l) => `<span><i class="sq" style="background:${l.color}"></i>${esc(E.PRODUCT_LABEL[l.key])}</span>`).join("") : `<span><i class="sq" style="background:${AMBER}"></i>Cumulative</span>`)
    + `<span><i class="sq" style="background:${GOOD}"></i>Up day</span><span><i class="sq" style="background:${BAD}"></i>Down day</span><span>Period <b class="num ${cls(last.cum)}">${esc(money(last.cum, { sign: true }))}</b></span><span>Daily σ <b class="num">${esc(money(vol))}</b></span>`;
}
document.addEventListener("pointermove", (e) => {
  const cap = /** @type {Element} */ (e.target).closest?.("#pnl-cap"), hov = document.getElementById("pnl-hover");
  if (!cap || !PNL) { hov?.setAttribute("visibility", "hidden"); return; }
  const svg = /** @type {SVGGraphicsElement} */ (cap).ownerSVGElement, r = svg.getBoundingClientRect(), sx = (e.clientX - r.left) * PNL.W / r.width;
  const i = Math.max(0, Math.min(PNL.n - 1, Math.round((sx - PNL.L) / (PNL.W - PNL.L - PNL.R) * (PNL.n - 1)))), p = PNL.pts[i], X = PNL.x(i);
  hov.setAttribute("visibility", "visible"); hov.firstElementChild.setAttribute("x1", X); hov.firstElementChild.setAttribute("x2", X);
  showTip(tipHtml(fmtDate(p.date, true), [["Daily P&L", money(p.daily, { sign: true }), cls(p.daily)], ["Cumulative", money(p.cum, { sign: true }), cls(p.cum)], ...E.PRODUCTS.filter((k) => p.byProduct[k] !== 0).map((k) => [`${E.PRODUCT_LABEL[k]} (day)`, money(p.byProduct[k], { sign: true }), cls(p.byProduct[k])])], "Simulated"), e.clientX, e.clientY);
});

function mix(a, b, t) { const h = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), A = h(a), B = h(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`; }
function renderHeat2d() {
  const rs = ALL.filter((r) => r.client), M = E.matrix(rs, "client", "product");
  const sel = new Set(rows().map((r) => r.id));
  const head = `<thead><tr><th style="width:32%"></th>${E.PRODUCTS.map((p) => `<th ${act(`product|${p}`)} class="${isDim("product", p) ? "dim" : ""}" title="${esc(E.PRODUCT_LABEL[p])}"><span class="pdot sq" style="background:${PCOL[p]}"></span>${esc(PSHORT[p])}</th>`).join("")}<th>Total</th></tr></thead>`;
  let body = "";
  for (const cat of E.CATEGORIES) {
    const cl = CLIENTS.filter((c) => c.category === cat && rs.some((r) => r.client === c.name));
    if (!cl.length) continue;
    body += `<tr class="cat"><th colspan="6" ${act(`category|${cat}`)} style="color:${CAT_COL[cat]}">${esc(cat)}</th></tr>`;
    for (const c of cl) {
      const tds = E.PRODUCTS.map((p) => {
        const x = M.cells.find((m) => m.row === c.name && m.col === p);
        if (!x) return `<td class="empty">·</td>`;
        const t = 0.12 + 0.88 * x.gross / M.max, on = rs.some((r) => r.client === c.name && r.product === p && sel.has(r.id));
        return `<td class="${x.share >= 0.1 ? "conc" : ""} ${on ? "" : "dim"}" style="background:${mix("#18202a", CAT_COL[cat], t)};color:${t > 0.55 ? "#0a0d12" : INK}" ${act(`client|${c.name}&product|${p}`)} ${tip(`${c.name} · ${E.PRODUCT_LABEL[p]}`, [["Gross", money(x.gross)], ["Net", money(x.net, { sign: true }), cls(x.net)], ["Share of client gross", pct(x.share)], ["Positions", String(x.count)]])}>${esc(money(x.gross, { dp: 0 }))}<small>${pct(x.share, 0)}</small></td>`;
      }).join("");
      const tot = M.cells.filter((m) => m.row === c.name).reduce((a, m) => a + m.gross, 0);
      body += `<tr><th ${act(`client|${c.name}`)} class="${isDim("client", c.name) ? "dim" : ""}" title="${esc(c.name)}">${esc(c.name)}</th>${tds}<td class="tot num">${esc(money(tot, { dp: 0 }))}</td></tr>`;
    }
  }
  $("#c-heat2").innerHTML = `<table class="heat" aria-label="Client by product exposure">${head}<tbody>${body}</tbody></table>`;
  $("#l-heat2").innerHTML = `<span>Colour = client type, intensity = gross</span><span><span style="display:inline-block;width:12px;height:12px;border:1.5px solid ${AMBER};border-radius:3px;vertical-align:-2px"></span> cell ≥ 10% of all client gross</span><span>Small figure = share of client gross</span>`;
}

/* =====================================================================
   Drill-down panel
   ===================================================================== */
const CAT_RISK = {
  "Hedge Funds": ["Leveraged, fast-moving positions; collateral can be withdrawn quickly", "Wrong-way risk when the client is long the market the desk is short", "Watch margin-call capacity under a sell-off"],
  "Pension Funds": ["Large, slow-moving notionals; often VM-only or low initial margin", "Credit exposure grows when the desk's short swaps gain in a sell-off", "Low default risk, high concentration"],
  "Asset Managers": ["Fund-level legal entities: exposure sits with each fund, not the manager", "Flows (subscriptions/redemptions) change positions quickly"],
  "Sovereign Wealth Funds": ["Often unsecured (no collateral posted)", "Very large single-name concentration", "Sovereign immunity and legal-documentation risk"],
  "Insurance Companies": ["Typically hedging equity risk on their books (desk long swap)", "Regulatory capital drives trade timing"],
  "Banks and Broker-Dealers": ["Interbank, VM-only CSA; exposure is mostly the add-on", "Correlated with the desk's own credit and funding"],
  "ETFs and Investment Funds": ["Synthetic ETFs depend on the swap: collateral rules are set by the fund (e.g. UCITS)", "Creation/redemption flows can change size daily"],
  "Family Offices": ["Smaller, concentrated books; documentation and KYC risk", "Liquidity of collateral can be uneven"],
  "Other Institutional Investors": ["Endowments and foundations: long-horizon, usually low leverage", "Governance limits on derivatives use"],
};
const PRODUCT_NOTE = {
  ETF: "Cash ETF inventory from client facilitation and hedging. Risk: delta, premium/discount to NAV, creation/redemption cost.",
  Future: "Exchange-traded index futures cleared at CME, margined daily. Risk: delta, basis to fair value, roll.",
  TRS: "Bilateral total return swaps against SOFR + spread. Risk: delta (hedged elsewhere), financing spread, dividends and counterparty credit.",
  Basket: "Cash equity baskets used for hedging and client program trades. Risk: delta, tracking versus the index, liquidity, borrow on shorts.",
};
function minibars(items, color) {
  const max = Math.max(1, ...items.map((i) => i.v));
  return `<div class="minibars">${items.map((i) => `<div class="mb" ${i.f ? act(i.f) : ""}><span>${esc(i.k)}</span><b>${esc(money(i.v, { dp: 1 }))}</b><div class="bar"><i style="width:${(100 * i.v / max).toFixed(1)}%;background:${i.c || color}"></i></div></div>`).join("")}</div>`;
}
const kv = (pairs) => `<dl class="kv">${pairs.map(([k, v, c]) => `<dt>${esc(k)}</dt><dd class="${c || ""}">${esc(v)}</dd>`).join("")}</dl>`;
function plist(rs) { return `<div class="plist">${rs.slice().sort((a, b) => b.gross - a.gross).map((r) => `<div><span><span class="pdot sq" style="background:${PCOL[r.product]}"></span>${esc(r.name)}</span><span class="${r.mv >= 0 ? "up" : "down"}">${esc(money(r.mv, { sign: true }))}</span></div>`).join("")}</div>`; }

function renderDetail() {
  const el = $("#detail"), rs = rows(), t = E.sumUp(rs), st = stress(rs);
  let html = "";
  const scenNote = S.move || S.haircut || S.vol !== 18 ? `<p class="explain warn">Scenario: S&amp;P ${S.move >= 0 ? "+" : ""}${S.move}%, vol ${S.vol}%, haircut ${S.haircut}%, LGD ${S.lgd}%.</p>` : "";
  if (S.f.client) {
    const name = S.f.client, cat = CAT_OF[name], cr = ALL.filter((r) => r.client === name), ct = E.sumUp(cr);
    const allClient = ALL.filter((r) => r.client).reduce((a, r) => a + r.gross, 0);
    const ents = COUNTERPARTIES.filter((c) => c.client === name), cs = stress(cr);
    html = `<div class="dh"><span class="type" style="color:${CAT_COL[cat]}">${esc(cat)}</span><span class="name">${esc(name)}</span><span class="sub">${ents.length} legal entit${ents.length === 1 ? "y" : "ies"} · ${cr.length} positions</span></div>${scenNote}
      ${kv([["Gross notional", money(ct.gross)], ["Net exposure (desk side)", money(ct.net, { sign: true }), cls(ct.net)], ["Delta exposure", money(ct.delta, { sign: true })], ["β-adj delta", money(ct.betaDelta, { sign: true })], ["Unrealised P&L (desk)", money(ct.pnl, { sign: true }), cls(ct.pnl)], ["Share of all client gross", pct(allClient ? ct.gross / allClient : 0)]])}
      <div class="meter" title="Concentration: share of all client gross"><i style="width:${(100 * (allClient ? ct.gross / allClient : 0)).toFixed(1)}%;background:${CAT_COL[cat]}"></i></div>
      <div class="sec">Products</div>${minibars(E.groupBy(cr, "product", E.PRODUCTS).map((g) => ({ k: E.PRODUCT_LABEL[g.key], v: g.gross, c: PCOL[g.key], f: `client|${name}&product|${g.key}` })))}
      <div class="sec">Underlyings</div>${minibars(E.groupBy(cr, "underlying").map((g) => ({ k: g.key, v: g.gross, c: UND_COL, f: `client|${name}&underlying|${g.key}` })))}
      <div class="sec">Legal entities &amp; credit</div>${kv(cs.flatMap((c) => c.info.kind === "Bilateral" ? [[short(c.key, 30), ""], ["  MTM owed / add-on", `${money(c.mtm, { sign: true })} / ${money(c.addOn)}`], ["  Collateral after haircut", money(c.collAfter)], ["  Stressed exposure", money(c.exposure), c.exposure > 0 ? "down" : ""]] : [[short(c.key, 30), "Cash, settled"]]))}
      <div class="sec">Key risks</div><ul class="risks">${(CAT_RISK[cat] || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <div class="sec">Positions (desk side)</div>${plist(cr)}`;
  } else if (S.f.counterparty) {
    const name = S.f.counterparty, info = CP_INFO[name], cr = ALL.filter((r) => r.counterparty === name), c = stress(cr)[0], ct = E.sumUp(cr);
    html = `<div class="dh"><span class="type" style="color:${info?.client ? CP_COL : MKT_COL}">${info?.client ? `Legal entity · ${esc(info.client)}` : "Market counterparty"}</span><span class="name">${esc(name)}</span><span class="sub">${esc(info?.type ?? "")} · ${esc(info?.rating ?? "")}</span></div>${scenNote}
      ${kv([["Relationship", info?.kind === "Bilateral" ? "Bilateral (ISDA/CSA)" : info?.kind === "Cleared" ? "Cleared" : "Cash, settled"], ["Gross notional", money(ct.gross)], ["Net exposure", money(ct.net, { sign: true }), cls(ct.net)], ["β-adj delta", money(ct.betaDelta, { sign: true })]])}
      ${info?.kind === "Bilateral" && c ? `<div class="sec">Credit (stressed)</div>${kv([["MTM owed to the desk", money(c.mtm, { sign: true }), cls(c.mtm)], ["10-day 99% add-on", money(c.addOn)], ["Collateral held", money(c.collateral)], ["After haircut", money(c.collAfter)], ["Stressed exposure", money(c.exposure), c.exposure > 0 ? "down" : ""], ["Expected loss (×LGD)", money(c.expectedLoss), c.expectedLoss > 0 ? "down" : ""], ["Collateral coverage", Number.isFinite(c.coverage) ? pct(Math.min(c.coverage, 9.99), 0) : "n/a"]])}
        <p class="explain">Exposure = max(MTM + add-on − collateral × (1 − haircut), 0). Add-on = 2.33 × vol × √(10/252) × |net β-adj swap delta|.</p>`
        : `<p class="explain">${info?.kind === "Cleared" ? "Futures clear through the clearing house and are margined daily, so there is no bilateral credit line." : "Cash securities settle delivery-versus-payment; after settlement there is no ongoing credit exposure."}</p>`}
      <div class="sec">Products</div>${minibars(E.groupBy(cr, "product", E.PRODUCTS).map((g) => ({ k: E.PRODUCT_LABEL[g.key], v: g.gross, c: PCOL[g.key] })))}
      <div class="sec">Positions (desk side)</div>${plist(cr)}`;
  } else if (S.f.product || S.f.underlying || S.f.category || S.f.region || S.f.sector) {
    const d = DIMS.find((k) => S.f[k]);
    html = `<div class="dh"><span class="type" style="color:${d === "product" ? PCOL[S.f.product] : d === "category" ? CAT_COL[S.f.category] : AMBER}">${esc(DIM_LABEL[d])}</span><span class="name">${esc(labelFor(d, S.f[d]))}</span><span class="sub">${rs.length} positions in this selection</span></div>${scenNote}
      ${d === "product" ? `<p class="explain">${esc(PRODUCT_NOTE[S.f.product])}</p>` : d === "category" ? `<ul class="risks">${(CAT_RISK[S.f.category] || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${kv([["Gross", money(t.gross)], ["Net", money(t.net, { sign: true }), cls(t.net)], ["β-adj delta", money(t.betaDelta, { sign: true })], ["Unrealised P&L", money(t.pnl, { sign: true }), cls(t.pnl)], ["Stressed credit exposure", money(st.reduce((a, c) => a + c.exposure, 0))]])}
      <div class="sec">Clients</div>${minibars(E.groupBy(rs.filter((r) => r.client), "client").slice(0, 10).map((g) => ({ k: g.key, v: g.gross, c: CAT_COL[CAT_OF[g.key]], f: `client|${g.key}` })))}
      <div class="sec">Positions (desk side)</div>${plist(rs)}`;
  } else {
    const top = st.filter((c) => c.exposure > 0).sort((a, b) => b.exposure - a.exposure).slice(0, 6);
    const cb = E.clientBreakdown(rs, CLIENTS);
    html = `<div class="dh"><span class="type" style="color:${AMBER}">Desk overview</span><span class="name">Delta One book</span><span class="sub">${CLIENTS.length} clients · ${COUNTERPARTIES.length} legal counterparties · ${rs.length} positions</span></div>${scenNote}
      <p class="explain">Click any client, legal entity, product or underlying in the network (or any bar, cell or row) to open its positions and risk here.</p>
      <div class="sec">Largest stressed credit exposures</div>${top.length ? minibars(top.map((c) => ({ k: c.key, v: c.exposure, c: c.exposure > 15e6 ? BAD : AMBER, f: `counterparty|${c.key}` }))) : `<p class="explain">All swap counterparties are covered by collateral in this scenario.</p>`}
      <div class="sec">Client concentration</div>${kv([["Largest client", cb.top ? `${short(cb.top.key, 22)} · ${pct(cb.top.share, 0)}` : "—"], ["Client HHI", cb.hhi.toFixed(3)], ["Equivalent # of equal clients", cb.hhi ? (1 / cb.hhi).toFixed(1) : "—"]])}
      <div class="sec">Exposure by client type</div>${minibars(cb.byCategory.map((c) => ({ k: c.key, v: c.gross, c: CAT_COL[c.key], f: `category|${c.key}` })))}`;
  }
  el.innerHTML = html;
}

/* =====================================================================
   Tables
   ===================================================================== */
function renderClientTable() {
  const cb = E.clientBreakdown(ALL.filter((r) => pass(r, "client") && pass(r, "category")), CLIENTS);
  const head = `<tr><th>Client</th><th class="r">Clients</th><th class="r">Gross</th><th class="r">Net</th><th class="r">Delta</th><th class="r">β-adj delta</th><th class="r">P&amp;L</th><th class="r">Share</th><th>Concentration</th></tr>`;
  let body = "";
  for (const c of cb.byCategory) {
    body += `<tr class="grp ${S.f.category === c.key ? "sel" : ""}" ${act(`category|${c.key}`)}><td><span class="pdot" style="background:${CAT_COL[c.key]}"></span>${esc(c.key)}</td><td class="r">${c.clients}</td><td class="r">${esc(money(c.gross))}</td><td class="r ${cls(c.net)}">${esc(money(c.net, { sign: true }))}</td><td class="r">${esc(money(c.delta, { sign: true }))}</td><td class="r">${esc(money(c.betaDelta, { sign: true }))}</td><td class="r ${cls(c.pnl)}">${esc(money(c.pnl, { sign: true }))}</td><td class="r">${pct(c.share)}</td><td><div class="meter" style="width:90px" title="Share of all client gross"><i style="width:${(100 * c.share).toFixed(1)}%;background:${CAT_COL[c.key]}"></i></div></td></tr>`;
    for (const k of cb.byClient.filter((x) => x.category === c.key)) {
      body += `<tr class="sub ${S.f.client === k.key ? "sel" : ""}" ${act(`client|${k.key}`)}><td>${esc(k.key)}</td><td class="r"></td><td class="r">${esc(money(k.gross))}</td><td class="r ${cls(k.net)}">${esc(money(k.net, { sign: true }))}</td><td class="r">${esc(money(k.delta, { sign: true }))}</td><td class="r">${esc(money(k.betaDelta, { sign: true }))}</td><td class="r ${cls(k.pnl)}">${esc(money(k.pnl, { sign: true }))}</td><td class="r">${pct(k.share)}</td><td class="muted" style="font-size:11px">${k.share >= 0.1 ? '<span class="warn">≥10% of client book</span>' : ""}</td></tr>`;
    }
  }
  const t = E.sumUp(ALL.filter((r) => r.client && pass(r, "client") && pass(r, "category")));
  const foot = `<tr><td>All clients · HHI ${cb.hhi.toFixed(3)}</td><td class="r">${cb.byClient.length}</td><td class="r">${esc(money(t.gross))}</td><td class="r ${cls(t.net)}">${esc(money(t.net, { sign: true }))}</td><td class="r">${esc(money(t.delta, { sign: true }))}</td><td class="r">${esc(money(t.betaDelta, { sign: true }))}</td><td class="r ${cls(t.pnl)}">${esc(money(t.pnl, { sign: true }))}</td><td class="r">100%</td><td></td></tr>`;
  $("#t-clients").innerHTML = `<table class="dt"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table>`;
}

function renderCpTable() {
  const st = stress(rows("counterparty")).sort((a, b) => b.exposure - a.exposure || b.gross - a.gross);
  const head = `<tr><th>Legal entity</th><th>Client</th><th>Type</th><th>Relationship</th><th class="r">Gross</th><th class="r">Swap notional</th><th class="r">MTM owed</th><th class="r">Add-on</th><th class="r">Collateral</th><th class="r">After haircut</th><th class="r">Stressed exposure</th><th class="r">Expected loss</th><th class="r">Share</th></tr>`;
  const body = st.map((c) => {
    const bil = c.info.kind === "Bilateral";
    return `<tr class="${S.f.counterparty === c.key ? "sel" : ""}" ${act(`counterparty|${c.key}`)}><td><span class="pdot sq" style="background:${c.info.client ? CAT_COL[CAT_OF[c.info.client]] : MKT_COL};transform:rotate(45deg)"></span>${esc(c.key)}</td><td>${esc(c.info.client ?? "— (market)")}</td><td class="muted">${esc(c.info.type)}</td><td>${esc(c.info.kind)}</td>
      <td class="r">${esc(money(c.gross))}</td><td class="r">${bil ? esc(money(c.swapNotional)) : "—"}</td><td class="r ${bil ? cls(c.mtm) : ""}">${bil ? esc(money(c.mtm, { sign: true })) : "—"}</td><td class="r">${bil ? esc(money(c.addOn)) : "—"}</td>
      <td class="r">${bil ? esc(money(c.collateral)) : "—"}</td><td class="r">${bil ? esc(money(c.collAfter)) : "—"}</td><td class="r ${c.exposure > 0 ? (c.exposure > 15e6 ? "down" : "warn") : ""}"><b>${bil ? esc(money(c.exposure)) : c.info.kind === "Cleared" ? "cleared" : "settled"}</b></td><td class="r ${c.expectedLoss > 0 ? "down" : ""}">${bil ? esc(money(c.expectedLoss)) : "—"}</td><td class="r">${bil && c.exposure ? pct(c.exposureShare, 0) : ""}</td></tr>`;
  }).join("");
  const tot = st.reduce((a, c) => ({ g: a.g + c.gross, e: a.e + c.exposure, l: a.l + c.expectedLoss, k: a.k + c.collAfter }), { g: 0, e: 0, l: 0, k: 0 });
  $("#t-cps").innerHTML = `<table class="dt"><thead>${head}</thead><tbody>${body}</tbody><tfoot><tr><td colspan="4">Total</td><td class="r">${esc(money(tot.g))}</td><td></td><td></td><td></td><td></td><td class="r">${esc(money(tot.k))}</td><td class="r">${esc(money(tot.e))}</td><td class="r">${esc(money(tot.l))}</td><td></td></tr></tfoot></table>`;
  $("#t-cp-note").textContent = `Stressed exposure = max(MTM owed + 10-day 99% add-on − collateral × (1 − ${S.haircut}% haircut), 0) at ${S.vol}% vol; expected loss at ${S.lgd}% LGD. Bilateral swaps only.`;
}

const COLS = [
  ["name", "Position", false], ["client", "Client", false], ["counterparty", "Legal counterparty", false], ["product", "Product", false], ["underlying", "Underlying", false], ["side", "Side", false],
  ["gross", "Gross", true], ["mv", "Net", true], ["beta", "β", true], ["betaDelta", "β-adj delta", true], ["pricePnl", "Price P&L", true], ["carry", "Carry", true], ["pnl", "Total P&L", true],
];
function renderPositions() {
  const rs = rows(); const [k, dir] = S.sort;
  rs.sort((a, b) => (typeof a[k] === "number" ? (a[k] - b[k]) : String(a[k] ?? "").localeCompare(String(b[k] ?? ""))) * dir);
  $("#pos-count").textContent = `${rs.length} shown`;
  const t = E.sumUp(rs);
  const head = `<tr>${COLS.map(([key, label, r]) => `<th class="${r ? "r" : ""}" data-sort="${key}" aria-sort="${k === key ? (dir > 0 ? "ascending" : "descending") : "none"}">${esc(label)}${k === key ? (dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr>`;
  const body = rs.map((r) => {
    const p = BOOK.find((x) => x.id === r.id), sp = E.scenarioBook([p], S.move / 100)[0];
    const main = `<tr data-open="${r.id}" tabindex="0" aria-expanded="${S.open === r.id}">
      <td>${esc(r.name)}</td><td>${r.client ? `<span class="pdot" style="background:${CAT_COL[r.category]}"></span>${esc(r.client)}` : `<span class="muted">Desk hedge</span>`}</td><td>${esc(r.counterparty)}</td><td><span class="pdot sq" style="background:${PCOL[r.product]}"></span>${esc(PSHORT[r.product])}</td><td>${esc(r.underlying)}</td>
      <td class="${r.side === "Long" ? "side-l" : "side-s"}">${r.side}</td><td class="r">${esc(money(r.gross))}</td><td class="r ${cls(r.mv)}">${esc(money(r.mv, { sign: true }))}</td><td class="r">${r.beta.toFixed(2)}</td><td class="r">${esc(money(r.betaDelta, { sign: true }))}</td>
      <td class="r ${cls(r.pricePnl)}">${esc(money(r.pricePnl, { sign: true }))}</td><td class="r ${cls(r.carry)}">${r.carry ? esc(money(r.carry, { sign: true })) : "—"}</td><td class="r ${cls(r.pnl)}"><b>${esc(money(r.pnl, { sign: true }))}</b></td></tr>`;
    if (S.open !== r.id || !p) return main;
    let det;
    if (p.product === "TRS") {
      const L = E.trsLegs(sp);
      det = `<div class="legs"><div><span>Notional</span><span>${esc(money(p.notional))}</span></div><div><span>Reference</span><span>${p.entry} → ${sp.mark.toFixed(2)}</span></div><div><span>Equity leg</span><span class="${cls(L.equity)}">${esc(money(L.equity, { sign: true }))}</span></div><div><span>Dividends</span><span class="${cls(L.dividends)}">${esc(money(L.dividends, { sign: true }))}</span></div><div><span>Financing (SOFR ${p.rate}% ${p.spreadBps >= 0 ? "+" : "−"} ${Math.abs(p.spreadBps)}bp, ${p.days}d)</span><span class="${cls(L.financing)}">${esc(money(L.financing, { sign: true }))}</span></div></div>
        <p class="explain">Desk is ${p.side.toLowerCase()} the swap, so ${esc(p.client ?? "the client")} is ${p.side === "Long" ? "short" : "long"}. Client P&amp;L is the mirror image; the desk's profit comes from the spread and from hedging, not from this leg.</p>`;
    } else if (p.product === "Future") det = `<div class="legs"><div><span>Contracts × multiplier</span><span>${p.qty} × $${p.multiplier}</span></div><div><span>Entry → mark</span><span>${p.entry} → ${sp.mark.toFixed(2)}</span></div><div><span>Notional</span><span>${esc(money(r.gross))}</span></div><div><span>Clearing</span><span>${esc(p.counterparty)}</span></div></div>`;
    else if (p.product === "ETF") det = `<div class="legs"><div><span>Shares</span><span>${(p.qty ?? 0).toLocaleString("en-US")}</span></div><div><span>Entry → mark</span><span>$${p.entry} → $${sp.mark.toFixed(2)}</span></div><div><span>Underlying</span><span>${esc(p.underlying)}</span></div><div><span>Purpose</span><span>${esc(r.purpose)}</span></div></div>`;
    else det = `<div class="legs"><div><span>Notional at entry</span><span>${esc(money(p.notional))}</span></div><div><span>Basket level</span><span>${p.entry} → ${sp.mark.toFixed(2)}</span></div><div><span>Sector / region</span><span>${esc(p.sector)} · ${esc(p.region)}</span></div><div><span>Purpose</span><span>${esc(r.purpose)}</span></div></div>`;
    return main + `<tr class="detail"><td colspan="${COLS.length}">${det}</td></tr>`;
  }).join("");
  const foot = `<tr><td colspan="6">Total</td><td class="r">${esc(money(t.gross))}</td><td class="r ${cls(t.net)}">${esc(money(t.net, { sign: true }))}</td><td></td><td class="r">${esc(money(t.betaDelta, { sign: true }))}</td><td class="r ${cls(t.pricePnl)}">${esc(money(t.pricePnl, { sign: true }))}</td><td class="r ${cls(t.carry)}">${esc(money(t.carry, { sign: true }))}</td><td class="r ${cls(t.pnl)}">${esc(money(t.pnl, { sign: true }))}</td></tr>`;
  $("#t-pos").innerHTML = rs.length ? `<table class="dt"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table>` : `<p class="explain">No positions match this drill-down.</p>`;
}

/* =====================================================================
   Render orchestration and events
   ===================================================================== */
function syncSegs() {
  document.querySelectorAll("[data-seg]").forEach((g) => g.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(String(S[g.getAttribute("data-seg")]) === b.dataset.v))));
}
function renderCharts() { if (S.view !== "charts") return; renderCategoryChart(); renderProduct(); renderCredit(); renderDonuts(); renderPnl(); renderHeat2d(); }
function renderAll(animate3d = true) {
  TIPS.clear(); recompute(); syncSegs();
  $("#stagecard").hidden = S.view === "charts"; $("#charts").hidden = S.view !== "charts";
  renderFilters(); renderKpis();
  if (S.view !== "charts") render3d(animate3d); else renderCharts();
  renderDetail(); renderClientTable(); renderCpTable(); renderPositions();
}
function applyFilter(spec, fromCanvas = false) {
  const pairs = spec.split("&").map((s) => s.split("|"));
  const same = pairs.every(([d, v]) => S.f[d] === v);
  if (!same && pairs.some(([d]) => ["client", "counterparty"].includes(d)) && pairs.length === 1) { S.f.client = null; S.f.counterparty = null; }
  pairs.forEach(([d, v]) => { S.f[d] = same ? null : v; });
  S.open = null; S.hover = null; renderAll();
  if (fromCanvas) hideTip();
}

let pending = 0;
function schedule() { if (pending) return; pending = requestAnimationFrame(() => { pending = 0; renderAll(true); }); }
function setScenario([m, v, h, l]) {
  Object.assign(S, { move: m, vol: v, haircut: h, lgd: l });
  /** @type {HTMLInputElement} */ ($("#s-move")).value = String(m); /** @type {HTMLInputElement} */ ($("#s-vol")).value = String(v);
  /** @type {HTMLInputElement} */ ($("#s-hc")).value = String(h); /** @type {HTMLInputElement} */ ($("#s-lgd")).value = String(l);
  syncOutputs(); schedule();
}
function syncOutputs() {
  $("#o-move").textContent = `${S.move > 0 ? "+" : ""}${S.move}%`; $("#o-move").className = S.move > 0 ? "up" : S.move < 0 ? "down" : "";
  $("#o-vol").textContent = `${S.vol}%`; $("#o-hc").textContent = `${S.haircut}%`; $("#o-lgd").textContent = `${S.lgd}%`;
}
document.addEventListener("input", (e) => {
  const t = /** @type {HTMLInputElement} */ (e.target), map = { "s-move": "move", "s-vol": "vol", "s-hc": "haircut", "s-lgd": "lgd" };
  if (!map[t.id]) return;
  S[map[t.id]] = Number(t.value); syncOutputs(); schedule();
});
document.addEventListener("click", (e) => {
  const t = /** @type {HTMLElement} */ (e.target);
  const seg = t.closest("[data-seg] button");
  if (seg) {
    const key = seg.closest("[data-seg]").getAttribute("data-seg"), v = seg.dataset.v;
    if (S[key] === v) return;
    S[key] = v;
    if (key === "view") { S.hover = null; renderAll(true); if (v !== "charts") view.resetView(); }
    else if (key === "heatRows" || key === "heatMetric") { render3d(true); view.resetView(); }
    else if (["catMode", "prodMode", "pnlView", "pnlRange"].includes(key)) { TIPS.clear(); syncSegs(); renderCharts(); }
    return;
  }
  const tog = t.closest("[data-tog]");
  if (tog) { const k = tog.getAttribute("data-tog"); S[k] = !S[k]; if (k === "auto") view.setAuto(S.auto); else render3d(true); renderStageChrome(); return; }
  const z = t.closest("[data-zoom]");
  if (z) { const k = z.getAttribute("data-zoom"); if (k === "in") view.zoom(0.8); else if (k === "out") view.zoom(1.25); else view.resetView(); return; }
  const pr = t.closest("[data-preset]");
  if (pr) { setScenario(PRESETS[pr.getAttribute("data-preset")]); return; }
  const clr = t.closest("[data-clear]");
  if (clr) { const d = clr.getAttribute("data-clear"); if (d === "all") DIMS.forEach((k) => (S.f[k] = null)); else S.f[d] = null; renderAll(); return; }
  const srt = t.closest("[data-sort]");
  if (srt) { const k = srt.getAttribute("data-sort"); S.sort = [k, S.sort[0] === k ? -S.sort[1] : (["name", "client", "counterparty", "product", "underlying", "side"].includes(k) ? 1 : -1)]; renderPositions(); return; }
  const op = t.closest("[data-open]");
  if (op) { const id = op.getAttribute("data-open"); S.open = S.open === id ? null : id; renderPositions(); return; }
  const f = t.closest("[data-f]");
  if (f) applyFilter(f.getAttribute("data-f"));
});
document.addEventListener("keydown", (e) => {
  const t = /** @type {HTMLElement} */ (e.target);
  if ((e.key === "Enter" || e.key === " ") && t.matches("[data-f], [data-open]")) { e.preventDefault(); t.click(); }
  if (e.key === "Escape" && anyFilter()) { DIMS.forEach((k) => (S.f[k] = null)); renderAll(); view.resetView(); }
});
let rz = 0; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (S.view === "charts") { TIPS.clear(); renderCharts(); } }, 150); });

$("#asof").textContent = `Simulated book marked to ${fmtDate(AS_OF, true)}`;
view.setAuto(S.auto);
syncOutputs();
renderAll(true);
view.resetView();
