// @ts-check
/* Overview: client types → products → benchmark groups as a layered 3D flow, plus the major exposure categories. */
import {
  $, ALL, VIEWS, AMBER, BAD, CAT_COL, CAT_SHORT, CLIENTS, E, GROUPS, GROUP_COL, PCOL, PSHORT, S, cls, esc, makeView, minibars, money, pct, save, show, stageHtml, stress, tipHtml,
} from "/delta-one-3d/common.js";
import { productChart, productLegend } from "/delta-one-3d/charts.js";
import { GEO, ensureGeo, geoRows, mountMap, regionOf, resizeMap, updateMap } from "/delta-one-3d/page-map.js";

let view = null;
const COLX = { category: -54, product: 0, group: 54 };
const GAP = { category: 9.5, product: 15, group: 11 };

function flowScene(src = ALL) {
  const G = E.layerGraph(src, ["category", "product", "group"]);
  // hedges have no client type: they start at the product
  const order = { category: E.CATEGORIES, product: E.PRODUCTS, group: GROUPS };
  const pos = {};
  for (const type of ["category", "product", "group"]) {
    const list = G.nodes.filter((n) => n.type === type).sort((a, b) => order[type].indexOf(a.key) - order[type].indexOf(b.key));
    list.forEach((n, i) => {
      const y = ((list.length - 1) / 2 - i) * GAP[type];
      pos[n.id] = [COLX[type], y, (y * y) / 140 - 6];
    });
  }
  const max = (t) => Math.max(1, ...G.nodes.filter((n) => n.type === t).map((n) => n.gross));
  const total = src.reduce((a, r) => a + r.gross, 0) || 1;
  const nodes = G.nodes.map((n) => {
    const r = 1.8 + 3.6 * Math.sqrt(n.gross / max(n.type));
    const pairs = [["Gross", money(n.gross)], ["Share of book", pct(n.gross / total)], ["Net", money(n.net, { sign: true }), cls(n.net)], ["β-adj delta", money(n.betaDelta, { sign: true })], ["Unrealised P&L", money(n.pnl, { sign: true }), cls(n.pnl)]];
    if (n.type === "category") return { id: `n:category:${n.key}`, pos: pos[n.id], r, shape: "sphere", color: CAT_COL[n.key], label: CAT_SHORT[n.key], labelAlways: true, ids: n.ids, sel: ["category", n.key], tip: tipHtml(n.key, pairs, "Click to inspect", "Client type", CAT_COL[n.key]) };
    if (n.type === "product") return { id: `n:product:${n.key}`, pos: pos[n.id], r: r + 0.6, shape: "box", color: PCOL[n.key], label: PSHORT[n.key], labelAlways: true, labelPriority: 4, ids: n.ids, sel: ["product", n.key], tip: tipHtml(E.PRODUCT_LABEL[n.key], pairs, "Click to inspect", "Product", PCOL[n.key]) };
    return { id: `n:group:${n.key}`, pos: pos[n.id], r, shape: "sphere", color: GROUP_COL, label: n.key, labelAlways: true, ids: n.ids, sel: ["group", n.key], tip: tipHtml(n.key, pairs, "Click to inspect", "Benchmark group", GROUP_COL) };
  });
  const maxE = Math.max(1, ...G.edges.map((e) => e.gross));
  const byId = Object.fromEntries(G.nodes.map((n) => [n.id, n]));
  const edges = G.edges.map((e) => {
    const a = byId[e.a], b = byId[e.b], col = a.type === "category" ? CAT_COL[a.key] : PCOL[a.key];
    const nm = (n) => (n.type === "product" ? E.PRODUCT_LABEL[n.key] : n.type === "category" ? CAT_SHORT[n.key] : n.key);
    return { id: `e:${e.id}`, a: pos[e.a], b: pos[e.b], bend: 0, w: 0.8 + 13 * (e.gross / maxE), color: col, ids: e.ids,
      tip: tipHtml(`${nm(a)} → ${nm(b)}`, [["Gross", money(e.gross)], ["Net", money(e.net, { sign: true }), cls(e.net)], ["Positions", String(e.ids.length)]], "Line width = gross exposure", "Flow", col) };
  });
  const texts = [
    { pos: [COLX.category, 52, -6], text: "CLIENT TYPES", size: 11, weight: 700, color: "#7d8a9b" },
    { pos: [COLX.product, 52, -6], text: "PRODUCTS", size: 11, weight: 700, color: "#7d8a9b" },
    { pos: [COLX.group, 52, -6], text: "BENCHMARKS", size: 11, weight: 700, color: "#7d8a9b" },
  ];
  return { nodes, edges, floor: { lines: [], texts } };
}

function cards() {
  const rs = networkRows(), cb = E.clientBreakdown(rs, CLIENTS), st = stress(rs);
  const top = st.filter((c) => c.exposure > 0).sort((a, b) => b.exposure - a.exposure).slice(0, 5);
  $("#ov-cat").innerHTML = minibars(cb.byCategory.map((c) => ({ k: c.key, v: c.gross, c: CAT_COL[c.key], dot: CAT_COL[c.key], sel: ["category", c.key] })));
  productChart($("#ov-prod"), rs); $("#ov-prod-l").innerHTML = productLegend();
  $("#ov-grp").innerHTML = minibars(E.groupBy(rs, "group", GROUPS).map((g) => ({ k: g.key, v: g.gross, c: GROUP_COL, sel: ["group", g.key] })));
  $("#ov-clients").innerHTML = minibars(cb.byClient.slice(0, 6).map((c) => ({ k: c.key, v: c.gross, c: CAT_COL[c.category], dot: CAT_COL[c.category], sel: ["client", c.key] })));
  $("#ov-credit").innerHTML = top.length ? minibars(top.map((c) => ({ k: c.key, v: c.exposure, c: c.exposure > 15e6 ? BAD : AMBER, sel: ["counterparty", c.key] }))) : `<p class="explain">All swap counterparties are covered by collateral in this scenario.</p>`;
  const t = E.sumUp(rs), hedge = rs.filter((r) => !r.client), h = E.sumUp(hedge), c = E.sumUp(rs.filter((r) => r.client));
  $("#ov-hedge").innerHTML = `<div class="split" title="Client trades vs desk hedges (gross)"><i style="width:${(100 * c.gross / t.gross).toFixed(1)}%;background:${AMBER}"></i><i style="width:${(100 * h.gross / t.gross).toFixed(1)}%;background:#5d6a7a"></i></div>
    <dl class="kv"><dt><span class="pdot" style="background:${AMBER}"></span>Client trades</dt><dd>${esc(money(c.gross))} · β-Δ ${esc(money(c.betaDelta, { sign: true }))}</dd><dt><span class="pdot" style="background:#5d6a7a"></span>Desk hedges</dt><dd>${esc(money(h.gross))} · β-Δ ${esc(money(h.betaDelta, { sign: true }))}</dd><dt>Net after hedges</dt><dd class="${cls(t.betaDelta)}">${esc(money(t.betaDelta, { sign: true }))}</dd></dl>
    <p class="explain">Clients take large one-way positions; the desk offsets them with futures, baskets and ETFs, so the book's net market risk stays small.</p>`;
}

/* ---------- tabs: Global Map (default) · Relationship Network · Risk Breakdown ---------- */
const TABS = { map: "Global Map", network: "Relationship Network", risk: "Risk Breakdown" };
const geoName = (code) => (code ? (document.querySelector(`[data-code="${code}"]`) ? code : code) : "");
function networkRows() { return geoRows() || ALL; }
function networkHtml() {
  return stageHtml("ov", "Business network<small>client types → products → benchmarks</small>") + `
      <div class="grid3">
        <section class="card"><header><h2>Client types<small>gross</small></h2></header><div id="ov-cat"></div></section>
        <section class="card"><header><h2>Products<small>long / short</small></h2></header><div class="chart" id="ov-prod"></div><div class="legend" id="ov-prod-l"></div></section>
        <section class="card"><header><h2>Benchmarks<small>gross</small></h2></header><div id="ov-grp"></div></section>
        <section class="card"><header><h2>Largest clients</h2><button type="button" class="tbtn" data-go="clients">All clients →</button></header><div id="ov-clients"></div></section>
        <section class="card"><header><h2>Credit exposure<small>stressed</small></h2><button type="button" class="tbtn" data-go="risk">Risk →</button></header><div id="ov-credit"></div></section>
        <section class="card"><header><h2>Client flow vs hedges</h2></header><div id="ov-hedge"></div></section>
      </div>`;
}
function mountNetwork(el) {
  el.innerHTML = networkHtml();
  view = makeView("ov");
  view.v.setAuto(false);
  const fit = Math.max(1, 1.5 / Math.max(0.3, view.v.W / view.v.H));
  view.v.setHome({ yaw: 0.22, pitch: 0.1, dist: 118 * fit, target: [0, 2, 0] }); view.v.resetView();
  $("#ov-legend").innerHTML = `${E.CATEGORIES.map((c) => `<span><i style="background:${CAT_COL[c]}"></i>${esc(CAT_SHORT[c])}</span>`).join("")}<span style="width:100%"></span>${E.PRODUCTS.map((p) => `<span><i class="sq" style="background:${PCOL[p]}"></i>${esc(E.PRODUCT_LABEL[p])}</span>`).join("")}<span><i style="background:${GROUP_COL}"></i>Benchmark group</span><span>Size = gross within each column · line width = gross on that flow</span>`;
  drawNetwork();
}
function drawNetwork() {
  if (!view) return;
  const rs = networkRows();
  $("#ov-tools").innerHTML = S.geoSel ? `<span class="crumb warn">Filtered by map selection: ${esc(S.geoSel)} (${esc(E.GEO_DIMS[S.geoDim].toLowerCase())}) · ${rs.length} positions</span> <button type="button" class="tbtn" data-geoclear2>Clear</button>` : `<span class="crumb">Hedges have no client type, so they start at the product.</span>`;
  show(view, flowScene(rs), true); cards();
}
const REGION_ORDER = ["Americas", "Europe", "Asia", "Middle East & Africa", "Oceania", "Multi-region", "Other"];
function rollupHtml(rs) {
  const head = `<thead><tr><th></th><th class="r">Gross</th><th class="r">Net</th><th class="r">β-adj delta</th><th class="r">1-day VaR 99% (β)</th><th class="r">Share</th></tr></thead>`;
  const tot = rs.reduce((a, r) => a + r.gross, 0);
  const row = (k, sub) => { const t = E.sumUp(sub); return `<tr><td>${esc(k)}</td><td class="r">${esc(money(t.gross))}</td><td class="r ${cls(t.net)}">${esc(money(t.net, { sign: true }))}</td><td class="r">${esc(money(t.betaDelta, { sign: true }))}</td><td class="r">${esc(money(E.betaVaR(sub, S.vol / 100)))}</td><td class="r">${pct(tot ? t.gross / tot : 0)}</td></tr>`; };
  const regions = REGION_ORDER.map((k) => [k, rs.filter((r) => { const c = E.geoOf(r, "market", GEO); return c && regionOf(c) === k; })]).filter(([, l]) => l.length);
  const prods = E.PRODUCTS.map((p) => [E.PRODUCT_LABEL[p], rs.filter((r) => r.product === p)]).filter(([, l]) => l.length);
  return `<section class="card"><header><h2>By region<small>underlying market · simulated</small></h2></header><div class="tbl-wrap"><table class="dt">${head}<tbody>${regions.map(([k, l]) => row(k, l)).join("")}</tbody></table></div></section>
    <section class="card"><header><h2>By product<small>simulated</small></h2></header><div class="tbl-wrap"><table class="dt">${head}<tbody>${prods.map(([k, l]) => row(k, l)).join("")}</tbody></table></div></section>`;
}
function riskHtml() {
  const dims = Object.keys(E.GEO_DIMS), rs = ALL;
  return rollupHtml(rs) + dims.map((d) => {
    const agg = E.geoAggregate(rs, d, GEO), st = stress(rs);
    const credit = (code) => st.filter((c) => c.info.kind === "Bilateral" && GEO.counterparty[c.key] === code).reduce((a, c) => a + c.exposure, 0);
    const rows = agg.map((a) => {
      const sub = rs.filter((r) => a.ids.includes(r.id));
      return `<tr data-geopick="${a.code}" data-geopickdim="${d}" style="cursor:pointer"><td>${esc(a.code)}</td><td class="r">${esc(money(a.gross))}</td><td class="r ${cls(a.net)}">${esc(money(a.net, { sign: true }))}</td><td class="r">${esc(money(a.betaDelta, { sign: true }))}</td><td class="r">${esc(money(E.betaVaR(sub, S.vol / 100)))}</td><td class="r ${cls(a.pnl)}">${esc(money(a.pnl, { sign: true }))}</td><td class="r">${pct(a.share)}</td><td class="r">${a.clients}</td>${d === "counterparty" ? `<td class="r ${credit(a.code) > 0 ? "down" : ""}">${esc(money(credit(a.code)))}</td>` : ""}</tr>`;
    }).join("");
    return `<section class="card"><header><h2>${esc(E.GEO_DIMS[d])}<small>simulated · click a row to open it on the map</small></h2></header><div class="tbl-wrap"><table class="dt"><thead><tr><th>Geography</th><th class="r">Gross</th><th class="r">Net</th><th class="r">β-adj delta</th><th class="r">1-day VaR 99% (β)</th><th class="r">P&amp;L</th><th class="r">Share</th><th class="r">Clients</th>${d === "counterparty" ? `<th class="r">Stressed credit exp.</th>` : ""}</tr></thead><tbody>${rows}</tbody></table></div></section>`;
  }).join("") + `<p class="explain">Codes are ISO country codes; X-EZ Eurozone, X-EU Europe, X-EM emerging markets and X-GL global are multi-country benchmarks and are not split into countries. Regions: Asia follows UN M49 (Turkey and the Gulf under West Asia); Russia is counted in Europe. Geography is a simulation assumption. VaR uses the same β-only formula as the rest of the dashboard at the current scenario volatility.</p>`;
}
let tabRoot = null;
function showTab(key) {
  S.geoTab = key; save();
  document.querySelectorAll("#ov-tabs button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === key)));
  for (const { v } of [...VIEWS.values()]) v.destroy(); VIEWS.clear(); view = null;
  const el = $("#ov-body");
  if (key === "map") mountMap(el);
  else if (key === "network") mountNetwork(el);
  else ensureGeo().catch(() => {}).then(() => { if (S.geoTab === "risk") el.innerHTML = riskHtml(); });
}

export default {
  accepts: ["category", "product", "group"],
  mount(root) {
    tabRoot = root;
    root.innerHTML = `<div class="seg big" role="tablist" aria-label="Overview views" id="ov-tabs">${Object.entries(TABS).map(([k, l]) => `<button type="button" role="tab" data-tab="${k}">${esc(l)}</button>`).join("")}</div><div id="ov-body" class="page"></div>`;
    root.addEventListener("click", (e) => {
      const t = /** @type {HTMLElement} */ (e.target);
      const b = t.closest("[data-tab]"); if (b) { showTab(b.dataset.tab); return; }
      const gt = t.closest("[data-geotab]"); if (gt) { showTab(gt.getAttribute("data-geotab")); return; }
      if (t.closest("[data-geoclear2]")) { S.geoSel = null; save(); drawNetwork(); return; }
      const gp = t.closest("[data-geopick]"); if (gp) { S.geoSel = gp.getAttribute("data-geopick"); S.geoDim = gp.getAttribute("data-geopickdim"); if (S.geoDim !== "counterparty" && S.geoMetric === "credit") S.geoMetric = "gross"; save(); showTab("map"); }
    });
    addEventListener("resize", onResize);
    showTab(S.geoTab || "map");
  },
  update() { if (S.geoTab === "map") updateMap(); else if (S.geoTab === "network") drawNetwork(); else $("#ov-body").innerHTML = riskHtml(); },
  destroy() { view = null; removeEventListener("resize", onResize); tabRoot = null; },
};
function onResize() { if (S.geoTab === "map") resizeMap(); }
void S; void geoName; void tabRoot;
