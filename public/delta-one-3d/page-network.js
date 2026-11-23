// @ts-check
/* Full Network: the complete client → legal counterparty → product → benchmark network (advanced mode). */
import {
  $, ALL, AMBER, BAD, CAT_COL, CAT_SHORT, CLIENTS, COUNTERPARTIES, CP_COL, CP_INFO, E, MKT_COL, PCOL, PSHORT, S, UND_COL,
  cls, esc, makeView, money, save, selIds, short, show, stageHtml, stress, tipHtml,
} from "/delta-one-3d/common.js";

let view = null;
const LAYOUT = { client: { R: 60, y: 27 }, counterparty: { R: 43, y: 11 }, market: { R: 20, y: 11 }, product: { R: 10, y: -5 }, underlying: { R: 46, y: -22 } };

function nodeTip(n, st) {
  const pairs = [["Gross", money(n.gross)], ["Net", money(n.net, { sign: true }), cls(n.net)], ["Unrealised P&L", money(n.pnl, { sign: true }), cls(n.pnl)], ["Positions", String(n.ids.length)]];
  if (n.type === "client") return tipHtml(n.key, pairs, "Click to inspect its relationships", CAT_SHORT[n.category], CAT_COL[n.category]);
  if (n.type === "counterparty") {
    const c = st.find((x) => x.key === n.key), info = CP_INFO[n.key];
    const extra = info?.kind === "Bilateral" && c ? [["Collateral (after haircut)", money(c.collAfter)], ["Stressed credit exposure", money(c.exposure), c.exposure > 0 ? "down" : ""]] : [["Credit", info?.kind === "Cleared" ? "Cleared, margined daily" : "Cash securities, settled"]];
    return tipHtml(n.key, pairs.concat(extra), "Click to inspect", info?.client ? `Legal entity · ${info.client}` : info?.type ?? "Counterparty", info?.client ? CP_COL : MKT_COL);
  }
  if (n.type === "product") return tipHtml(E.PRODUCT_LABEL[n.key], pairs, "Click to inspect", "Product", PCOL[n.key]);
  return tipHtml(n.key, pairs, "Click to inspect", `Benchmark · ${n.region}`, UND_COL);
}

export function networkScene() {
  const G = E.buildGraph(ALL, CLIENTS, COUNTERPARTIES, { entities: S.entities, underlyings: S.underlyings });
  const st = stress(ALL), N = G.nodes;
  const tierMax = (t) => Math.max(1, ...N.filter((n) => n.type === t).map((n) => n.gross));
  const size = (n, lo, hi) => lo + (hi - lo) * Math.sqrt(n.gross / tierMax(n.type));
  const clients = N.filter((n) => n.type === "client").sort((a, b) => E.CATEGORIES.indexOf(a.category) - E.CATEGORIES.indexOf(b.category) || b.gross - a.gross);
  const ang = {}; clients.forEach((n, i) => { ang[n.key] = (i / clients.length) * Math.PI * 2; });
  const ring = (a, R, y) => [Math.cos(a) * R, y, Math.sin(a) * R], pos = {};
  clients.forEach((n) => { pos[n.id] = ring(ang[n.key], LAYOUT.client.R, LAYOUT.client.y); });
  const cps = N.filter((n) => n.type === "counterparty"), byClient = {};
  for (const n of cps) if (n.client) (byClient[n.client] ||= []).push(n);
  for (const [cl, list] of Object.entries(byClient)) list.forEach((n, i) => { pos[n.id] = ring((ang[cl] ?? 0) + (i - (list.length - 1) / 2) * 0.16, LAYOUT.counterparty.R, LAYOUT.counterparty.y); });
  const mk = cps.filter((n) => !n.client); mk.forEach((n, i) => { pos[n.id] = ring(Math.PI / 6 + (i / mk.length) * Math.PI * 2, LAYOUT.market.R, LAYOUT.market.y); });
  E.PRODUCTS.forEach((p, i) => { pos[`product:${p}`] = ring(Math.PI / 4 + i * Math.PI / 2, LAYOUT.product.R, LAYOUT.product.y); });
  const unds = N.filter((n) => n.type === "underlying");
  const uAng = (n) => { const cl = ALL.filter((r) => r.underlying === n.key && r.client).map((r) => ang[r.client]); if (!cl.length) return 10; return (Math.atan2(cl.reduce((a, v) => a + Math.sin(v), 0), cl.reduce((a, v) => a + Math.cos(v), 0)) + Math.PI * 2) % (Math.PI * 2); };
  unds.sort((a, b) => uAng(a) - uAng(b)).forEach((n, i) => { pos[n.id] = ring((i / unds.length) * Math.PI * 2, LAYOUT.underlying.R, LAYOUT.underlying.y); });

  // focus mode: keep only what the selection touches
  const ids = S.focus ? selIds() : null;
  const keep = (x) => !ids || x.ids.some((i) => ids.has(i));
  const nodes = N.filter(keep).map((n) => {
    const base = { id: `n:${n.type}:${n.key}`, pos: pos[n.id], label: n.type === "product" ? PSHORT[n.key] : short(n.key, 26), tip: nodeTip(n, st), ids: n.ids, sel: [n.type, n.key] };
    if (n.type === "client") return { ...base, shape: "sphere", r: size(n, 1.5, 4.8), color: CAT_COL[n.category], labelAlways: S.labels === "all", labelMinPx: S.labels === "off" ? 0 : 13, labelPriority: 2 };
    if (n.type === "counterparty") {
      const c = st.find((x) => x.key === n.key), ringCol = c && c.exposure > 0 ? (c.exposure > 15e6 ? BAD : AMBER) : null;
      return { ...base, shape: "octa", r: size(n, 1.2, 3.6), color: n.client ? CP_COL : MKT_COL, ring: ringCol, labelAlways: S.labels === "all", labelMinPx: S.labels === "off" ? 0 : 14, labelPriority: 1 };
    }
    if (n.type === "product") return { ...base, shape: "box", r: size(n, 2.4, 4.6), color: PCOL[n.key], labelAlways: true, labelPriority: 4 };
    return { ...base, shape: "sphere", r: size(n, 1.1, 3.2), color: UND_COL, labelAlways: S.labels === "all", labelMinPx: S.labels === "off" ? 0 : 11, labelPriority: 1 };
  });
  const nodeOf = Object.fromEntries(N.map((n) => [n.id, n])), maxE = Math.max(1, ...G.edges.map((e) => e.gross));
  const edges = G.edges.filter(keep).map((e) => {
    const a = nodeOf[e.a], b = nodeOf[e.b];
    const col = a.type === "client" ? CAT_COL[a.category] : b.type === "product" ? PCOL[b.key] : a.type === "product" ? PCOL[a.key] : UND_COL;
    const nm = (n) => (n.type === "product" ? E.PRODUCT_LABEL[n.key] : n.key);
    return { id: `e:${e.id}`, a: pos[e.a], b: pos[e.b], bend: 2.5, w: 0.8 + 11 * (e.gross / maxE), color: col, ids: e.ids,
      tip: tipHtml(`${nm(a)} → ${nm(b)}`, [["Gross", money(e.gross)], ["Net", money(e.net, { sign: true }), cls(e.net)], ["Positions", String(e.ids.length)]], "Line width = gross exposure", "Trading relationship", col) };
  });
  return { nodes, edges, floor: { lines: [], texts: [] } };
}

function tools() {
  const lbl = { auto: "By zoom", all: "All", off: "Hover only" };
  $("#net-tools").innerHTML = `<button type="button" class="tbtn" data-ntog="entities" aria-pressed="${S.entities}">Legal entities</button><button type="button" class="tbtn" data-ntog="underlyings" aria-pressed="${S.underlyings}">Benchmarks</button>
    <button type="button" class="tbtn" data-ntog="labels" title="Label mode">Labels: ${lbl[S.labels === true ? "auto" : S.labels] ?? "By zoom"}</button><button type="button" class="tbtn" data-focus aria-pressed="${S.focus}" ${S.sel ? "" : "disabled"}>Focus mode</button><button type="button" class="tbtn" data-ntog="auto" aria-pressed="${S.auto}">Auto-rotate</button>`;
  const cats = E.CATEGORIES.map((c) => `<span><i style="background:${CAT_COL[c]}"></i>${esc(CAT_SHORT[c])}</span>`).join("");
  $("#net-legend").innerHTML = `${cats}<span style="width:100%"></span><span><i class="dia" style="background:${CP_COL}"></i>Client legal entity</span><span><i class="dia" style="background:${MKT_COL}"></i>Market counterparty</span>${E.PRODUCTS.map((p) => `<span><i class="sq" style="background:${PCOL[p]}"></i>${esc(E.PRODUCT_LABEL[p])}</span>`).join("")}<span><i style="background:${UND_COL}"></i>Benchmark</span><span><i style="background:transparent;border:2px solid ${AMBER}"></i>Credit exposure</span><span><i style="background:transparent;border:2px solid ${BAD}"></i>&gt; $15M</span><span>Size = gross within each tier · line width = gross on that link</span>`;
}
function onTools(e) {
  const b = /** @type {HTMLElement} */ (e.target).closest("[data-ntog]"); if (!b) return;
  const k = b.getAttribute("data-ntog");
  if (k === "labels") S.labels = S.labels === "all" ? "off" : S.labels === "off" ? "auto" : "all";
  else S[k] = !S[k];
  save();
  if (k === "auto") view.v.setAuto(S.auto); else draw();
  tools();
}
function draw(animate = true) { show(view, networkScene(), animate); }

export default {
  accepts: ["client", "counterparty", "product", "underlying"],
  focusable: true,
  mount(root) {
    if (S.labels === true) S.labels = "auto";
    root.innerHTML = stageHtml("net", "Full network<small>clients → legal counterparties → products → benchmarks</small>", { tall: true });
    view = makeView("net");
    view.v.setHome({ yaw: 0.6, pitch: 0.34, dist: 175 * Math.max(1, 1.25 / Math.max(0.3, view.v.W / view.v.H)), target: [0, 0, 0] });
    view.v.resetView();
    $("#net-tools").addEventListener("click", onTools);
    tools(); draw(true);
  },
  update() { tools(); draw(true); },
  destroy() { view = null; },
};
