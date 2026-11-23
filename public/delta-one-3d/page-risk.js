// @ts-check
/* Risk: 3D exposure heatmap, risk metrics, stress comparison, concentration, counterparty credit and simulated P&L.
 * The scenario sliders (open on this page) re-price everything live. */
import {
  $, ALL, AMBER, BAD, BASE, CAT_COL, CAT_OF, CAT_SHORT, CLIENTS, COUNTERPARTIES, CP_INFO, E, GOOD, GROUPS, GROUP_COL, MKT_COL, PCOL, PSHORT, S,
  cls, esc, kv, makeView, money, pct, save, short, show, stageHtml, stress, tipHtml,
} from "/delta-one-3d/common.js";
import { concentrationChart, cpTable, creditChart, creditLegend, donut, pnlChart, regionColor, stressMatrix } from "/delta-one-3d/charts.js";

let view = null;

function heatScene() {
  const rs = ALL, st = stress(rs);
  let keys, colorOf, labelOf, rowField, selType;
  if (S.heatRows === "category") { rowField = "category"; selType = "category"; keys = E.CATEGORIES.filter((c) => rs.some((r) => r.category === c)); colorOf = (k) => CAT_COL[k]; labelOf = (k) => CAT_SHORT[k]; }
  else if (S.heatRows === "client") { rowField = "client"; selType = "client"; keys = CLIENTS.map((c) => c.name).filter((k) => rs.some((r) => r.client === k)).sort((a, b) => E.CATEGORIES.indexOf(CAT_OF[a]) - E.CATEGORIES.indexOf(CAT_OF[b])); colorOf = (k) => CAT_COL[CAT_OF[k]]; labelOf = (k) => short(k, 18); }
  else { rowField = "counterparty"; selType = "counterparty"; keys = COUNTERPARTIES.map((c) => c.name).filter((k) => rs.some((r) => r.counterparty === k)); colorOf = (k) => (CP_INFO[k]?.client ? CAT_COL[CAT_OF[CP_INFO[k].client]] : MKT_COL); labelOf = (k) => short(k, 18); }
  const cols = [...E.PRODUCTS]; if (S.heatRows === "counterparty") cols.push("Credit");
  const net = S.heatMetric === "net", cells = [];
  for (const k of keys) for (const c of cols) {
    if (c === "Credit") { const x = st.find((s) => s.key === k); if (x && x.info.kind === "Bilateral") cells.push({ k, c, v: x.exposure, credit: x, ids: rs.filter((r) => r.counterparty === k && r.product === "TRS").map((r) => r.id) }); continue; }
    const sub = rs.filter((r) => r[rowField] === k && r.product === c); if (!sub.length) continue;
    const t = E.sumUp(sub); cells.push({ k, c, v: net ? t.net : t.gross, t, ids: sub.map((r) => r.id) });
  }
  const max = Math.max(1, ...cells.map((c) => Math.abs(c.v))), dx = keys.length > 12 ? 5.2 : 7.5, dz = 8, H = 30;
  const x0 = -((keys.length - 1) * dx) / 2, z0 = -((cols.length - 1) * dz) / 2;
  const bars = cells.map((c) => {
    const i = keys.indexOf(c.k), j = cols.indexOf(c.c), h = Math.max(0.15, H * Math.abs(c.v) / max);
    const color = c.c === "Credit" ? (c.v > 15e6 ? BAD : AMBER) : net ? (c.v >= 0 ? GOOD : BAD) : colorOf(c.k);
    const pairs = c.credit
      ? [["MTM owed to desk", money(c.credit.mtm, { sign: true }), cls(c.credit.mtm)], ["10-day add-on", money(c.credit.addOn)], ["Collateral (after haircut)", money(c.credit.collAfter)], ["Stressed exposure", money(c.credit.exposure), c.credit.exposure > 0 ? "down" : ""], ["Expected loss", money(c.credit.expectedLoss)]]
      : [["Gross", money(c.t.gross)], ["Net", money(c.t.net, { sign: true }), cls(c.t.net)], ["β-adj delta", money(c.t.betaDelta, { sign: true })], ["Unrealised P&L", money(c.t.pnl, { sign: true }), cls(c.t.pnl)], ["Positions", String(c.t.count)]];
    return { id: `b:${c.k}|${c.c}`, x: x0 + i * dx, z: z0 + j * dz, w: dx * 0.62, d: dz * 0.6, h, color, ids: c.ids, label: money(c.v, { sign: net, dp: 0 }), sel: [selType, c.k],
      tip: tipHtml(`${c.k} · ${c.c === "Credit" ? "Credit exposure" : E.PRODUCT_LABEL[c.c]}`, pairs, "Click to inspect", S.heatRows === "counterparty" ? "Legal counterparty" : S.heatRows === "client" ? CAT_SHORT[CAT_OF[c.k]] : "Client type", colorOf(c.k)) };
  });
  const lines = [], texts = [];
  const xa = x0 - dx * 0.7, xb = x0 + (keys.length - 1) * dx + dx * 0.7, za = z0 - dz * 0.6, zb = z0 + (cols.length - 1) * dz + dz * 0.6;
  for (let j = 0; j <= cols.length; j++) { const z = za + j * (zb - za) / cols.length; lines.push([[xa, 0, z], [xb, 0, z]]); }
  for (let i = 0; i <= keys.length; i++) { const x = xa + i * (xb - xa) / keys.length; lines.push([[x, 0, za], [x, 0, zb]]); }
  keys.forEach((k, i) => texts.push({ pos: [x0 + i * dx, 0, zb + 1.5], text: labelOf(k), color: colorOf(k), size: 11, weight: 600, align: "right", rotate: -0.62 }));
  cols.forEach((c, j) => texts.push({ pos: [xb + 3, 0, z0 + j * dz], text: c === "Credit" ? "Credit exp." : PSHORT[c], align: "left", color: c === "Credit" ? AMBER : PCOL[c], size: 11.5, weight: 700 }));
  return { scene: { bars, nodes: [], edges: [], floor: { lines, texts } }, extent: Math.max(xb - xa, zb - za) };
}

function tools() {
  const segBtn = (key, v, label) => `<button type="button" data-v="${v}" aria-pressed="${S[key] === v}">${label}</button>`;
  $("#rk-tools").innerHTML = `<div class="seg" role="group" aria-label="Heatmap rows" data-rseg="heatRows">${segBtn("heatRows", "category", "Client types")}${segBtn("heatRows", "client", "Clients")}${segBtn("heatRows", "counterparty", "Legal entities")}</div>
    <div class="seg" role="group" aria-label="Heatmap measure" data-rseg="heatMetric">${segBtn("heatMetric", "gross", "Gross")}${segBtn("heatMetric", "net", "Net")}</div>`;
  const cats = E.CATEGORIES.map((c) => `<span><i style="background:${CAT_COL[c]}"></i>${esc(CAT_SHORT[c])}</span>`).join("");
  $("#rk-legend").innerHTML = S.heatRows === "counterparty" ? `<span>Bars coloured by the client behind each legal entity; market counterparties in white.</span><span><i class="sq" style="background:${AMBER}"></i>Credit exposure (stressed)</span><span><i class="sq" style="background:${BAD}"></i>&gt; $15M</span>`
    : S.heatMetric === "net" ? `<span><i class="sq" style="background:${GOOD}"></i>Net long (desk)</span><span><i class="sq" style="background:${BAD}"></i>Net short (desk)</span><span>Bar height = |net|</span>` : `${cats}<span>Bar height = gross</span>`;
}
function draw(animate = true, refit = false) {
  const { scene, extent } = heatScene();
  show(view, scene, animate);
  const fit = Math.max(1, 1.5 / Math.max(0.3, view.v.W / view.v.H));
  view.v.setHome({ yaw: 0, pitch: 0.6, dist: Math.max(70, extent * 1.05) * fit, target: [0, 4, 4] });
  if (refit) view.v.resetView();
}
function metrics() {
  const rs = ALL, t = E.sumUp(rs), base = E.sumUp(BASE), st = stress(rs), cb = E.clientBreakdown(rs, CLIENTS);
  const exp = st.reduce((a, c) => a + c.exposure, 0), el = st.reduce((a, c) => a + c.expectedLoss, 0);
  const topE = st.slice().sort((a, b) => b.exposure - a.exposure)[0], topCp = E.groupBy(rs, "counterparty")[0];
  const top5 = cb.byClient.slice(0, 5).reduce((a, c) => a + c.share, 0);
  $("#rk-metrics").innerHTML = kv([
    ["Gross / net exposure", `${money(t.gross)} / ${money(t.net, { sign: true })}`],
    ["β-adj delta (after hedges)", money(t.betaDelta, { sign: true }), cls(t.betaDelta)],
    ["P&L per 1% S&P move", money(t.per1pct, { sign: true, dp: 2 }), cls(t.per1pct)],
    ["1-day VaR 99% (β only)", money(E.betaVaR(rs, S.vol / 100))],
    ["Scenario P&L vs base", S.move ? money(t.pnl - base.pnl, { sign: true }) : "—", cls(t.pnl - base.pnl)],
    ["Stressed credit exposure", money(exp), exp > 0 ? "warn" : ""],
    ["Expected loss (× LGD)", money(el), el > 0 ? "down" : ""],
    ["Largest credit exposure", topE && topE.exposure > 0 ? `${short(topE.key, 20)} · ${money(topE.exposure)}` : "—"],
    ["Largest counterparty (gross)", topCp ? `${short(topCp.key, 20)} · ${pct(topCp.gross / t.gross, 0)}` : "—"],
    ["Top-5 clients share", pct(top5, 0)],
    ["Client HHI (equiv. # clients)", `${cb.hhi.toFixed(3)} (${cb.hhi ? (1 / cb.hhi).toFixed(1) : "—"})`],
  ]);
}
function concentration() {
  const mode = S.concMode || "client";
  const groups = mode === "client" ? E.groupBy(ALL.filter((r) => r.client), "client") : mode === "counterparty" ? E.groupBy(ALL, "counterparty") : E.groupBy(ALL, "underlying");
  const colorFn = mode === "client" ? (k) => CAT_COL[CAT_OF[k]] : mode === "counterparty" ? (k) => (CP_INFO[k]?.client ? CAT_COL[CAT_OF[CP_INFO[k].client]] : MKT_COL) : () => GROUP_COL;
  concentrationChart($("#rk-conc"), groups, { label: mode === "client" ? "clients" : mode === "counterparty" ? "legal counterparties" : "benchmarks", colorFn, selType: mode === "benchmark" ? "underlying" : mode });
  document.querySelectorAll("[data-concmode] button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === mode)));
}
function pnl() {
  pnlChart($("#rk-pnl"), $("#rk-pnl-l"), ALL);
  document.querySelectorAll("[data-pnl] button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.v === S.pnlView || b.dataset.v === S.pnlRange)));
}
function below() {
  metrics(); stressMatrix($("#rk-stress")); concentration();
  creditChart($("#rk-credit"), ALL); $("#rk-credit-l").innerHTML = creditLegend();
  pnl(); cpTable($("#rk-cps"), ALL);
  $("#rk-donuts").innerHTML = donut(ALL, "category", "Client type", (k) => CAT_COL[k], (k) => CAT_SHORT[k]) + donut(ALL, "product", "Product", (k) => PCOL[k], (k) => E.PRODUCT_LABEL[k]) + donut(ALL, "region", "Region", regionColor, (k) => k, null) + donut(ALL, "group", "Benchmark group", regionColor, (k) => k);
}

export default {
  accepts: ["client", "counterparty", "category"],
  mount(root) {
    root.innerHTML = stageHtml("rk", "Exposure heatmap<small>3D</small>") + `
      <div class="grid2">
        <section class="card span2"><header><h2>Stress tests<small>presets side by side</small></h2><span class="foot">Click a preset to apply it</span></header><div class="tbl-wrap" id="rk-stress"></div></section>
        <section class="card"><header><h2>Risk metrics<small>current scenario</small></h2></header><div id="rk-metrics"></div></section>

        <section class="card"><header><h2>Concentration<small>largest first</small></h2><div class="seg" role="group" aria-label="Concentration of" data-concmode><button type="button" data-v="client">Clients</button><button type="button" data-v="counterparty">Legal entities</button><button type="button" data-v="benchmark">Benchmarks</button></div></header><div class="chart" id="rk-conc"></div><span class="foot">Bars = share of gross; line = cumulative share; dashed = perfectly even.</span></section>
        <section class="card"><header><h2>Counterparty credit<small>stressed</small></h2></header><div class="chart" id="rk-credit"></div><div class="legend" id="rk-credit-l"></div></section>
        <section class="card span2"><header><h2>Simulated P&amp;L<small>daily and cumulative</small></h2>
          <div class="tools" data-pnl><div class="seg" role="group" aria-label="P&L breakdown"><button type="button" data-k="pnlView" data-v="total">Book</button><button type="button" data-k="pnlView" data-v="product">By product</button></div>
          <div class="seg" role="group" aria-label="P&L period"><button type="button" data-k="pnlRange" data-v="21">1M</button><button type="button" data-k="pnlRange" data-v="63">3M</button><button type="button" data-k="pnlRange" data-v="126">6M</button></div></div></header>
          <div class="chart" id="rk-pnl"></div><div class="legend" id="rk-pnl-l"></div><div class="foot">Simulated history of the current book held constant; not moved by the scenario sliders.</div></section>
        <section class="card span2"><header><h2>Exposure composition<small>share of gross</small></h2></header><div class="donuts" id="rk-donuts"></div></section>
        <section class="card span2"><header><h2>Counterparty risk map<small>legal entities</small></h2><span class="foot">Stressed exposure = max(MTM owed + 10-day 99% add-on − collateral × (1 − haircut), 0). Bilateral swaps only.</span></header><div class="tbl-wrap" id="rk-cps"></div></section>
      </div>`;
    view = makeView("rk");
    view.v.setAuto(false);
    root.addEventListener("click", (e) => {
      const t = /** @type {HTMLElement} */ (e.target);
      const s = t.closest("[data-rseg] button"); if (s) { S[s.closest("[data-rseg]").getAttribute("data-rseg")] = s.dataset.v; save(); tools(); draw(true, true); return; }
      const c = t.closest("[data-concmode] button"); if (c) { S.concMode = c.dataset.v; save(); concentration(); return; }
      const p = t.closest("[data-pnl] button"); if (p) { S[p.dataset.k] = p.dataset.v; save(); pnl(); }
    });
    tools(); draw(true, true); below();
  },
  update() { tools(); draw(true); below(); },
  destroy() { view = null; },
};
void GROUPS;
