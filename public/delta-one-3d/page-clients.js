// @ts-check
/* Clients: each institution type is its own cluster; clients link only to products until one is selected,
 * then its legal entities and benchmarks open around it (progressive disclosure). */
import {
  $, ALL, AMBER, BAD, CAT_COL, CAT_OF, CAT_SHORT, CLIENTS, COUNTERPARTIES, CP_COL, E, PCOL, PSHORT, S, UND_COL,
  cls, esc, makeView, money, pct, save, selIds, short, show, stageHtml, stress, tipHtml,
} from "/delta-one-3d/common.js";
import { categoryChart, clientTable } from "/delta-one-3d/charts.js";

let view = null;
const visibleCats = () => (S.cats?.length ? E.CATEGORIES.filter((c) => S.cats.includes(c)) : E.CATEGORIES);

function clientScene() {
  const cats = visibleCats().filter((c) => CLIENTS.some((k) => k.category === c));
  const st = stress(ALL), total = ALL.filter((r) => r.client).reduce((a, r) => a + r.gross, 0);
  const R = cats.length > 1 ? 34 + cats.length * 4.5 : 0, pos = {}, nodes = [], edges = [], texts = [];
  const byClient = Object.fromEntries(E.groupBy(ALL.filter((r) => r.client), "client").map((g) => [g.key, g]));
  const maxC = Math.max(1, ...Object.values(byClient).map((g) => g.gross));
  // products float above the middle
  E.PRODUCTS.forEach((p, i) => {
    const a = Math.PI / 4 + i * Math.PI / 2, rows = ALL.filter((r) => r.client && r.product === p), t = E.sumUp(rows);
    pos[p] = [Math.cos(a) * 9, 18, Math.sin(a) * 9];
    nodes.push({ id: `n:product:${p}`, pos: pos[p], r: 3.4, shape: "box", color: PCOL[p], label: PSHORT[p], labelAlways: true, labelPriority: 4, ids: rows.map((r) => r.id), sel: ["product", p],
      tip: tipHtml(E.PRODUCT_LABEL[p], [["Client gross", money(t.gross)], ["Net (desk side)", money(t.net, { sign: true }), cls(t.net)], ["Client positions", String(t.count)]], "Click to inspect", "Product", PCOL[p]) });
  });
  const ids = S.focus ? selIds() : null;
  cats.forEach((cat, ci) => {
    const a = (ci / cats.length) * Math.PI * 2 - Math.PI / 2, cx = Math.cos(a) * R, cz = Math.sin(a) * R;
    const members = CLIENTS.filter((c) => c.category === cat && byClient[c.name]).sort((x, y) => byClient[y.name].gross - byClient[x.name].gross);
    const r = members.length > 1 ? 4 + members.length * 2.2 : 0, lr = (cats.length > 1 ? R : 0) + r + 10;
    texts.push({ pos: [Math.cos(a) * lr, 0, Math.sin(a) * lr], text: CAT_SHORT[cat].toUpperCase(), color: CAT_COL[cat], size: 11, weight: 700 });
    members.forEach((m, i) => {
      const g = byClient[m.name], b = (i / members.length) * Math.PI * 2 + a;
      const p = [cx + Math.cos(b) * r, 0, cz + Math.sin(b) * r];
      pos[m.name] = p;
      if (ids && !ALL.some((row) => row.client === m.name && ids.has(row.id))) return;
      const ents = COUNTERPARTIES.filter((c) => c.client === m.name), cs = st.filter((c) => ents.some((e) => e.name === c.key)), credit = cs.reduce((s, c) => s + c.exposure, 0);
      nodes.push({ id: `n:client:${m.name}`, pos: p, r: 1.6 + 3.4 * Math.sqrt(g.gross / maxC), shape: "sphere", color: CAT_COL[cat], label: short(m.name, 26), labelMinPx: 9, labelPriority: 2,
        ring: credit > 15e6 ? BAD : credit > 0 ? AMBER : null, ids: ALL.filter((row) => row.client === m.name).map((row) => row.id), sel: ["client", m.name],
        tip: tipHtml(m.name, [["Gross", money(g.gross)], ["Share of client gross", pct(g.gross / total)], ["Net (desk side)", money(g.net, { sign: true }), cls(g.net)], ["Unrealised P&L (desk)", money(g.pnl, { sign: true }), cls(g.pnl)], ["Stressed credit exposure", money(credit), credit > 0 ? "down" : ""]], "Click to open its legal entities and benchmarks", CAT_SHORT[cat], CAT_COL[cat]) });
    });
  });
  // client → product links (aggregated)
  const sel = S.sel?.type === "client" ? S.sel.key : null;
  const links = E.layerGraph(ALL.filter((r) => r.client && cats.includes(r.category)), ["client", "product"]).edges;
  const maxE = Math.max(1, ...links.map((e) => e.gross));
  for (const e of links) {
    const c = e.a.slice(7), p = e.b.slice(8);
    if (c === sel || !nodes.some((n) => n.id === `n:client:${c}`)) continue; // the selected client is drawn through its legal entities below
    edges.push({ id: `e:${e.id}`, a: pos[c], b: pos[p], bend: 6, w: 0.6 + 8 * (e.gross / maxE), color: CAT_COL[CAT_OF[c]], ids: e.ids,
      tip: tipHtml(`${c} → ${E.PRODUCT_LABEL[p]}`, [["Gross", money(e.gross)], ["Net (desk side)", money(e.net, { sign: true }), cls(e.net)], ["Positions", String(e.ids.length)]], "Line width = gross exposure", "Client trades", CAT_COL[CAT_OF[c]]) });
  }
  // progressive disclosure for the selected client: legal entities (diamonds) and benchmarks (small spheres)
  if (sel && pos[sel]) {
    const cp = pos[sel], out = Math.atan2(cp[2], cp[0]), rows = ALL.filter((r) => r.client === sel);
    const ents = E.groupBy(rows, "counterparty"), unds = E.groupBy(rows, "underlying");
    ents.forEach((g, i) => {
      const a = out + (i - (ents.length - 1) / 2) * 0.5, p = [cp[0] + Math.cos(a) * 11, 9, cp[2] + Math.sin(a) * 11], c = st.find((x) => x.key === g.key);
      nodes.push({ id: `n:counterparty:${g.key}`, pos: p, r: 2.1, shape: "octa", color: CP_COL, label: short(g.key, 28), labelAlways: true, labelPriority: 3, ring: c && c.exposure > 0 ? (c.exposure > 15e6 ? BAD : AMBER) : null,
        ids: rows.filter((r) => r.counterparty === g.key).map((r) => r.id), sel: ["counterparty", g.key],
        tip: tipHtml(g.key, [["Gross", money(g.gross)], ["Collateral after haircut", c ? money(c.collAfter) : "—"], ["Stressed exposure", c ? money(c.exposure) : "—", c?.exposure > 0 ? "down" : ""]], "Click to inspect the legal entity", "Legal entity", CP_COL) });
      edges.push({ id: `e:cl-ent:${g.key}`, a: cp, b: p, bend: 1, w: 3, color: CP_COL, ids: rows.filter((r) => r.counterparty === g.key).map((r) => r.id), tip: tipHtml(`${sel} → ${g.key}`, [["Gross", money(g.gross)]], "", "Legal entity", CP_COL) });
      for (const pg of E.groupBy(rows.filter((r) => r.counterparty === g.key), "product")) {
        edges.push({ id: `e:ent-prod:${g.key}:${pg.key}`, a: p, b: pos[pg.key], bend: 4, w: 1.5 + 6 * pg.gross / maxE, color: PCOL[pg.key], ids: rows.filter((r) => r.counterparty === g.key && r.product === pg.key).map((r) => r.id),
          tip: tipHtml(`${g.key} → ${E.PRODUCT_LABEL[pg.key]}`, [["Gross", money(pg.gross)], ["Net (desk side)", money(pg.net, { sign: true }), cls(pg.net)]], "", "Trades", PCOL[pg.key]) });
      }
    });
    unds.forEach((g, i) => {
      const a = out + (i - (unds.length - 1) / 2) * 0.42, p = [cp[0] + Math.cos(a) * 15, -8, cp[2] + Math.sin(a) * 15];
      nodes.push({ id: `n:underlying:${g.key}`, pos: p, r: 1.5, shape: "sphere", color: UND_COL, label: g.key, labelAlways: true, labelPriority: 2, ids: rows.filter((r) => r.underlying === g.key).map((r) => r.id), sel: ["underlying", g.key],
        tip: tipHtml(g.key, [["Gross", money(g.gross)], ["Net (desk side)", money(g.net, { sign: true }), cls(g.net)]], "Click to inspect the benchmark", "Benchmark", UND_COL) });
      edges.push({ id: `e:cl-und:${g.key}`, a: cp, b: p, bend: -2, w: 1.2, color: UND_COL, ids: rows.filter((r) => r.underlying === g.key).map((r) => r.id), tip: tipHtml(`${sel} references ${g.key}`, [["Gross", money(g.gross)]], "", "Benchmark", UND_COL) });
    });
  }
  return { nodes, edges, floor: { lines: [], texts } };
}

function chips() {
  const on = new Set(S.cats || []);
  $("#cl-chips").innerHTML = `<button type="button" data-cat="" aria-pressed="${!on.size}">All types</button>` + E.CATEGORIES.map((c) => `<button type="button" data-cat="${esc(c)}" aria-pressed="${on.has(c)}"><i style="background:${CAT_COL[c]}"></i>${esc(CAT_SHORT[c])}</button>`).join("");
}
function tools() {
  $("#cl-tools").innerHTML = `<button type="button" class="tbtn" data-focus aria-pressed="${S.focus}" ${S.sel ? "" : "disabled"}>Focus mode</button><button type="button" class="tbtn" data-cltog="auto" aria-pressed="${!!S.autoClients}">Auto-rotate</button>`;
  $("#cl-legend").innerHTML = `<span><i style="background:${AMBER}"></i>Client (colour = type, size = gross)</span>${E.PRODUCTS.map((p) => `<span><i class="sq" style="background:${PCOL[p]}"></i>${esc(E.PRODUCT_LABEL[p])}</span>`).join("")}<span><i class="dia" style="background:${CP_COL}"></i>Legal entity (on selection)</span><span><i style="background:${UND_COL}"></i>Benchmark (on selection)</span><span><i style="background:transparent;border:2px solid ${AMBER}"></i>Credit exposure</span><span>Labels appear as you zoom in, on hover or on selection</span>`;
}
function tables() {
  const rs = ALL.filter((r) => r.client && visibleCats().includes(r.category));
  categoryChart($("#cl-cat"), ALL.filter((r) => r.client)); clientTable($("#cl-table"), rs);
}
function draw(animate = true) { show(view, clientScene(), animate); }

export default {
  accepts: ["client", "category", "counterparty"],
  focusable: true,
  mount(root) {
    root.innerHTML = `<div class="chips" id="cl-chips" role="group" aria-label="Filter client types"></div>` + stageHtml("cl", "Client network<small>clusters by institution type</small>", { tall: true }) + `
      <div class="grid2">
        <section class="card span2"><header><h2>Exposure by client type</h2><div class="seg" role="group" aria-label="Measure" data-catmode><button type="button" data-v="gross">Gross</button><button type="button" data-v="net">Net</button><button type="button" data-v="beta">β-adj delta</button><button type="button" data-v="pnl">P&amp;L</button></div></header><div class="chart" id="cl-cat"></div></section>
        <section class="card span2"><header><h2>Client exposure breakdown<small>client trades only</small></h2><span class="foot">Click a row to inspect</span></header><div class="tbl-wrap" id="cl-table"></div></section>
      </div>`;
    view = makeView("cl");
    view.v.setAuto(!!S.autoClients);
    const fit = Math.max(1, 1.2 / Math.max(0.3, view.v.W / view.v.H));
    view.v.setHome({ yaw: 0.0, pitch: 1.0, dist: 185 * fit, target: [0, 0, 6] }); view.v.resetView();
    root.addEventListener("click", (e) => {
      const t = /** @type {HTMLElement} */ (e.target);
      const c = t.closest("[data-cat]");
      if (c) { const k = c.getAttribute("data-cat"); const set = new Set(S.cats || []); if (!k) set.clear(); else if (set.has(k)) set.delete(k); else set.add(k); S.cats = [...set]; save(); chips(); draw(); tables(); setTimeout(() => view.v.resetView(), 0); return; }
      const m = t.closest("[data-catmode] button"); if (m) { S.catMode = m.dataset.v; save(); syncSeg(); tables(); return; }
      const tg = t.closest("[data-cltog]"); if (tg) { S.autoClients = !S.autoClients; save(); view.v.setAuto(S.autoClients); tools(); }
    });
    chips(); tools(); syncSeg(); draw(true); tables();
  },
  update() { chips(); tools(); draw(true); tables(); },
  destroy() { view = null; },
};
function syncSeg() { document.querySelectorAll("[data-catmode] button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === S.catMode))); }
