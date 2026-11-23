// @ts-check
/* Overview: client types → products → benchmark groups as a layered 3D flow, plus the major exposure categories. */
import {
  $, ALL, AMBER, BAD, CAT_COL, CAT_SHORT, CLIENTS, E, GROUPS, GROUP_COL, PCOL, PSHORT, S, cls, esc, makeView, minibars, money, pct, show, stageHtml, stress, tipHtml,
} from "/delta-one-3d/common.js";
import { productChart, productLegend } from "/delta-one-3d/charts.js";

let view = null;
const COLX = { category: -54, product: 0, group: 54 };
const GAP = { category: 9.5, product: 15, group: 11 };

function flowScene() {
  const G = E.layerGraph(ALL, ["category", "product", "group"]);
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
  const total = ALL.reduce((a, r) => a + r.gross, 0);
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
  const rs = ALL, cb = E.clientBreakdown(rs, CLIENTS), st = stress(rs);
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

export default {
  accepts: ["category", "product", "group"],
  mount(root) {
    root.innerHTML = stageHtml("ov", "Business network<small>client types → products → benchmarks</small>") + `
      <div class="grid3">
        <section class="card"><header><h2>Client types<small>gross</small></h2></header><div id="ov-cat"></div></section>
        <section class="card"><header><h2>Products<small>long / short</small></h2></header><div class="chart" id="ov-prod"></div><div class="legend" id="ov-prod-l"></div></section>
        <section class="card"><header><h2>Benchmarks<small>gross</small></h2></header><div id="ov-grp"></div></section>
        <section class="card"><header><h2>Largest clients</h2><button type="button" class="tbtn" data-go="clients">All clients →</button></header><div id="ov-clients"></div></section>
        <section class="card"><header><h2>Credit exposure<small>stressed</small></h2><button type="button" class="tbtn" data-go="risk">Risk →</button></header><div id="ov-credit"></div></section>
        <section class="card"><header><h2>Client flow vs hedges</h2></header><div id="ov-hedge"></div></section>
      </div>`;
    view = makeView("ov");
    view.v.setAuto(false);
    const fit = Math.max(1, 1.5 / Math.max(0.3, view.v.W / view.v.H));
    view.v.setHome({ yaw: 0.22, pitch: 0.1, dist: 118 * fit, target: [0, 2, 0] }); view.v.resetView();
    $("#ov-tools").innerHTML = `<span class="crumb">Hedges have no client type, so they start at the product.</span>`;
    $("#ov-legend").innerHTML = `${E.CATEGORIES.map((c) => `<span><i style="background:${CAT_COL[c]}"></i>${esc(CAT_SHORT[c])}</span>`).join("")}<span style="width:100%"></span>${E.PRODUCTS.map((p) => `<span><i class="sq" style="background:${PCOL[p]}"></i>${esc(E.PRODUCT_LABEL[p])}</span>`).join("")}<span><i style="background:${GROUP_COL}"></i>Benchmark group</span><span>Size = gross within each column · line width = gross on that flow</span>`;
    show(view, flowScene(), true); cards();
  },
  update() { show(view, flowScene(), true); cards(); },
  destroy() { view = null; },
};
void S;
