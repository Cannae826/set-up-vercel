// @ts-check
/* Products: ETFs, futures, TRS and baskets as separate islands. Each island shows its benchmarks; expanding a
 * product (or selecting it) opens the clients and market counterparties behind each benchmark. */
import {
  $, ALL, AMBER, CAT_COL, CAT_OF, CAT_SHORT, E, GROUP_OF, MKT_COL, PCOL, PSHORT, S, UND_COL,
  cls, esc, makeView, minibars, money, pct, save, select, short, show, stageHtml, tipHtml,
} from "/delta-one-3d/common.js";
import { productChart, productLegend } from "/delta-one-3d/charts.js";

let view = null;
const CORNER = { ETF: [-40, -40], Future: [40, -40], TRS: [-40, 40], Basket: [40, 40] };

/** Which product is expanded: the product tab, else the selected product, else the product of a selected benchmark. */
function expanded() {
  if (S.prod && S.prod !== "all") return S.prod;
  if (S.sel?.type === "product") return S.sel.key;
  return null;
}

function productScene() {
  const ex = expanded(), list = ex ? [ex] : E.PRODUCTS;
  const nodes = [], edges = [], texts = [];
  const total = ALL.reduce((a, r) => a + r.gross, 0);
  for (const p of list) {
    const rows = ALL.filter((r) => r.product === p), t = E.sumUp(rows);
    const [cx, cz] = ex ? [0, 0] : CORNER[p], big = !!ex;
    const cube = [cx, big ? 22 : 12, cz];
    nodes.push({ id: `n:product:${p}`, pos: cube, r: big ? 5 : 3.2 + 2 * Math.sqrt(t.gross / total), shape: "box", color: PCOL[p], label: `${E.PRODUCT_LABEL[p]} · ${money(t.gross, { dp: 0 })}`, labelAlways: true, labelPriority: 5,
      ids: rows.map((r) => r.id), sel: ["product", p],
      tip: tipHtml(E.PRODUCT_LABEL[p], [["Gross", money(t.gross)], ["Net", money(t.net, { sign: true }), cls(t.net)], ["Long / short", `${money(t.long)} / ${money(t.short)}`], ["β-adj delta", money(t.betaDelta, { sign: true })], ["Unrealised P&L", money(t.pnl, { sign: true }), cls(t.pnl)]], big ? "Click to collapse" : "Click to expand", "Product", PCOL[p]) });
    if (!big) texts.push({ pos: [cx, -6, cz], text: PSHORT[p].toUpperCase(), color: PCOL[p], size: 11, weight: 700 });
    const unds = E.groupBy(rows, "underlying"), uR = big ? 24 : 12, maxU = Math.max(1, ...unds.map((u) => u.gross));
    const uPos = {};
    unds.forEach((u, i) => {
      const a = (i / unds.length) * Math.PI * 2, pos = [cx + Math.cos(a) * uR, big ? 4 : 2, cz + Math.sin(a) * uR];
      uPos[u.key] = pos;
      const ids = rows.filter((r) => r.underlying === u.key).map((r) => r.id);
      nodes.push({ id: `n:underlying:${p}:${u.key}`, pos, r: 1 + 2.2 * Math.sqrt(u.gross / maxU), shape: "sphere", color: UND_COL, label: u.key, labelAlways: big, labelMinPx: 11, labelPriority: 2, ids, sel: ["underlying", u.key],
        tip: tipHtml(u.key, [["Product", E.PRODUCT_LABEL[p]], ["Gross", money(u.gross)], ["Net", money(u.net, { sign: true }), cls(u.net)], ["Benchmark group", GROUP_OF[u.key] ?? "—"]], "Click to inspect the benchmark", "Benchmark", UND_COL) });
      edges.push({ id: `e:${p}>${u.key}`, a: cube, b: pos, bend: 2, w: 0.8 + 7 * (u.gross / maxU), color: PCOL[p], ids, tip: tipHtml(`${E.PRODUCT_LABEL[p]} on ${u.key}`, [["Gross", money(u.gross)], ["Net", money(u.net, { sign: true }), cls(u.net)]], "", "Product exposure", PCOL[p]) });
    });
    if (!big) continue;
    // expanded: who is behind each benchmark — clients (by type colour) and market counterparties for hedges
    const holders = E.groupBy(rows, (r) => r.client ?? r.counterparty), maxH = Math.max(1, ...holders.map((h) => h.gross)), hR = 44;
    holders.forEach((h, i) => {
      const a = (i / holders.length) * Math.PI * 2 + 0.2, pos = [Math.cos(a) * hR, -14, Math.sin(a) * hR];
      const isClient = rows.some((r) => r.client === h.key), col = isClient ? CAT_COL[CAT_OF[h.key]] : MKT_COL, hr = rows.filter((r) => (r.client ?? r.counterparty) === h.key);
      nodes.push({ id: `n:${isClient ? "client" : "counterparty"}:${h.key}`, pos, r: 1.4 + 2.8 * Math.sqrt(h.gross / maxH), shape: isClient ? "sphere" : "octa", color: col, label: short(h.key, 24), labelAlways: true, labelPriority: 3,
        ids: hr.map((r) => r.id), sel: [isClient ? "client" : "counterparty", h.key],
        tip: tipHtml(h.key, [["Gross in " + PSHORT[p], money(h.gross)], ["Net (desk side)", money(h.net, { sign: true }), cls(h.net)], ["Share of product", pct(h.gross / t.gross)]], "Click to inspect", isClient ? CAT_SHORT[CAT_OF[h.key]] : "Desk hedge · market counterparty", col) });
      for (const u of E.groupBy(hr, "underlying")) {
        edges.push({ id: `e:${p}:${u.key}>${h.key}`, a: uPos[u.key], b: pos, bend: -3, w: 0.8 + 6 * (u.gross / maxU), color: col, ids: hr.filter((r) => r.underlying === u.key).map((r) => r.id),
          tip: tipHtml(`${h.key} · ${u.key}`, [["Gross", money(u.gross)], ["Net (desk side)", money(u.net, { sign: true }), cls(u.net)]], "", isClient ? "Client trades" : "Desk hedge", col) });
      }
    });
  }
  return { nodes, edges, floor: { lines: [], texts } };
}

function seg() {
  $("#pr-seg").innerHTML = ["all", ...E.PRODUCTS].map((p) => `<button type="button" data-prod="${p}" aria-pressed="${(S.prod || "all") === p}">${p === "all" ? "All products" : esc(E.PRODUCT_LABEL[p])}</button>`).join("");
}
function tools() {
  $("#pr-tools").innerHTML = `<button type="button" class="tbtn" data-prtog="auto" aria-pressed="${!!S.autoProducts}">Auto-rotate</button>`;
  const ex = expanded();
  $("#pr-legend").innerHTML = `${E.PRODUCTS.map((p) => `<span><i class="sq" style="background:${PCOL[p]}"></i>${esc(E.PRODUCT_LABEL[p])}</span>`).join("")}<span><i style="background:${UND_COL}"></i>Benchmark</span>${ex ? `${E.CATEGORIES.map((c) => `<span><i style="background:${CAT_COL[c]}"></i>${esc(CAT_SHORT[c])}</span>`).join("")}<span><i class="dia" style="background:${MKT_COL}"></i>Desk hedge counterparty</span>` : `<span>Click a product (or a tab above) to expand its clients</span>`}`;
}
function cardsHtml() {
  const ex = expanded();
  return E.PRODUCTS.map((p) => {
    const rows = ALL.filter((r) => r.product === p), t = E.sumUp(rows), cl = rows.filter((r) => r.client), h = rows.filter((r) => !r.client);
    const cg = cl.reduce((a, r) => a + r.gross, 0), hg = h.reduce((a, r) => a + r.gross, 0);
    return `<section class="card pcard ${ex === p ? "on" : ""}">
      <div class="ph"><b ${`data-prod="${p}" role="button" tabindex="0" style="cursor:pointer"`}><span class="sw" style="background:${PCOL[p]}"></span>${esc(E.PRODUCT_LABEL[p])}</b><span class="num">${esc(money(t.gross))}</span></div>
      <dl class="kv"><dt>Net</dt><dd class="${cls(t.net)}">${esc(money(t.net, { sign: true }))}</dd><dt>Long / short</dt><dd>${esc(money(t.long))} / ${esc(money(t.short))}</dd><dt>β-adj delta</dt><dd>${esc(money(t.betaDelta, { sign: true }))}</dd><dt>Unrealised P&amp;L</dt><dd class="${cls(t.pnl)}">${esc(money(t.pnl, { sign: true }))}</dd></dl>
      <div class="split" title="Client trades vs desk hedges"><i style="width:${(100 * cg / (t.gross || 1)).toFixed(1)}%;background:${AMBER}"></i><i style="width:${(100 * hg / (t.gross || 1)).toFixed(1)}%;background:#5d6a7a"></i></div>
      <span class="crumb">Client trades ${esc(money(cg, { dp: 0 }))} · desk hedges ${esc(money(hg, { dp: 0 }))}</span>
      <div class="sec">Benchmarks</div>${minibars(E.groupBy(rows, "underlying").slice(0, 5).map((u) => ({ k: u.key, v: u.gross, c: PCOL[p], sel: ["underlying", u.key] })))}
      ${cl.length ? `<div class="sec">Top clients</div>${minibars(E.groupBy(cl, "client").slice(0, 4).map((c) => ({ k: c.key, v: c.gross, c: CAT_COL[CAT_OF[c.key]], dot: CAT_COL[CAT_OF[c.key]], sel: ["client", c.key] })))}` : `<p class="explain">No client trades: desk hedges only (${esc([...new Set(h.map((r) => r.counterparty))].join(", "))}).</p>`}
    </section>`;
  }).join("");
}
function draw(animate = true) { show(view, productScene(), animate); }
function refreshBelow() { $("#pr-cards").innerHTML = cardsHtml(); productChart($("#pr-ls"), ALL); $("#pr-ls-l").innerHTML = productLegend(); }
function setProd(p) {
  // a selection from another product would dim the whole island: keep it only if it belongs to this product
  const clear = (S.sel && p !== "all" && !(S.sel.type === "product" && S.sel.key === p) && !ALL.some((r) => r.product === p && r[S.sel.type] === S.sel.key)) || (S.sel?.type === "product" && p === "all");
  S.prod = p; save();
  if (clear) { select(null); setTimeout(() => view?.v.resetView(), 0); return; } seg(); tools(); draw(); refreshBelow();
  setTimeout(() => view.v.resetView(), 0);
}

export default {
  accepts: ["product", "underlying", "group"],
  mount(root) {
    root.innerHTML = `<div class="seg big" role="group" aria-label="Product" id="pr-seg"></div>` + stageHtml("pr", "Product map<small>product → benchmarks → clients</small>", { tall: true }) + `
      <div class="grid2"><section class="card span2"><header><h2>Long / short by product</h2></header><div class="chart" id="pr-ls"></div><div class="legend" id="pr-ls-l"></div></section></div>
      <div class="grid2" id="pr-cards"></div>`;
    view = makeView("pr");
    view.v.setAuto(!!S.autoProducts);
    const fit = Math.max(1, 1.2 / Math.max(0.3, view.v.W / view.v.H));
    view.v.setHome({ yaw: 0.35, pitch: 0.6, dist: 128 * fit, target: [0, 4, 0] }); view.v.resetView();
    // clicking a product cube toggles the expanded view
    const click = view.v.o.onClick;
    view.v.o.onClick = (it) => { if (it?.sel?.[0] === "product") { const p = it.sel[1]; setProd(expanded() === p ? "all" : p); if (S.sel?.type === "product" && S.sel.key !== p) S.sel = null; return; } click(it); };
    root.addEventListener("click", (e) => {
      const t = /** @type {HTMLElement} */ (e.target);
      const b = t.closest("[data-prod]"); if (b) { const p = b.getAttribute("data-prod"); setProd(p === expanded() && p !== "all" ? "all" : p); return; }
      if (t.closest("[data-prtog]")) { S.autoProducts = !S.autoProducts; save(); view.v.setAuto(S.autoProducts); tools(); }
    });
    root.addEventListener("keydown", (e) => { const b = /** @type {HTMLElement} */ (e.target).closest?.("[data-prod]"); if (b && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); b.click(); } });
    seg(); tools(); draw(true); refreshBelow();
  },
  update(reason) { if (reason?.selection && S.sel?.type === "product" && S.prod !== S.sel.key) { S.prod = S.sel.key; save(); } seg(); tools(); draw(true); refreshBelow(); },
  destroy() { view = null; },
};
