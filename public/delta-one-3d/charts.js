// @ts-check
/* 2D charts and tables shared by the Delta One subpages. Clicking an element selects that entity. */
import {
  ALL, AMBER, BAD, BASE, BOOK, CAT2, CAT_COL, CAT_OF, CAT_SHORT, CLIENTS, CP_COL, CP_INFO, E, GOOD, INK, MKT_COL, MUTED, PCOL, PRESETS, PSHORT, RETURNS,
  S, cls, esc, fmtDate, hideTip, mix, money, pct, save, selAttr, short, showTip, stress, tip, tipHtml, ticks, width, COUNTERPARTIES,
} from "/delta-one-3d/common.js";

/** Dim an element when another entity of the same type (or another client type) is selected. */
export function isDim(type, key) {
  const s = S.sel; if (!s) return false;
  if (s.type === type) return s.key !== key;
  if (type === "category" && s.type === "client") return CAT_OF[s.key] !== key;
  return false;
}

/* ---------- client types ---------- */
export function categoryChart(el, rs) {
  const W = width(el), cb = E.clientBreakdown(rs, CLIENTS), mode = S.catMode;
  const val = (g) => mode === "gross" ? g.gross : mode === "net" ? g.net : mode === "beta" ? g.betaDelta : g.pnl;
  const cats = cb.byCategory, labW = Math.min(170, W * 0.32), R = 96, rowH = 28, T = 4, H = T + Math.max(1, cats.length) * rowH + 20;
  const vals = cats.map(val).concat(0), lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const sx = (v) => labW + (v - lo) / span * (W - labW - R);
  let g = ticks(lo, hi, 4).map((v) => `<line class="grid-l" x1="${sx(v)}" x2="${sx(v)}" y1="${T}" y2="${H - 16}"/><text x="${sx(v)}" y="${H - 3}" text-anchor="middle">${esc(money(v, { dp: 0 }))}</text>`).join("");
  g += `<line class="zero" x1="${sx(0)}" x2="${sx(0)}" y1="${T}" y2="${H - 16}"/>`;
  cats.forEach((c, i) => {
    const y0 = T + i * rowH, v = val(c), col = mode === "gross" ? CAT_COL[c.key] : v >= 0 ? GOOD : BAD;
    const t = tip(c.key, [["Gross", money(c.gross)], ["Net", money(c.net, { sign: true }), cls(c.net)], ["β-adj delta", money(c.betaDelta, { sign: true })], ["Unrealised P&L", money(c.pnl, { sign: true }), cls(c.pnl)], ["Share of client gross", pct(c.share)], ["Clients", String(c.clients)], ["Largest client", c.top ?? "—"], ["Concentration (HHI)", c.hhi.toFixed(2)]], "Click to inspect", "Client type", CAT_COL[c.key]);
    g += `<g class="${isDim("category", c.key) ? "dim" : ""}" ${selAttr("category", c.key)} ${t}><rect x="0" y="${y0}" width="${W}" height="${rowH}" fill="transparent"/>
      <circle cx="8" cy="${y0 + 13}" r="4.5" fill="${CAT_COL[c.key]}"/><text x="18" y="${y0 + 17}" style="fill:${INK};font-weight:500">${esc(short(CAT_SHORT[c.key], Math.floor(labW / 6.6)))}</text>
      <rect x="${Math.min(sx(0), sx(v))}" y="${y0 + 5}" width="${Math.max(1, Math.abs(sx(v) - sx(0)))}" height="15" fill="${col}" rx="2"/>
      <text class="v" x="${Math.max(sx(0), sx(v)) + 6}" y="${y0 + 17}" style="font-size:10.5px">${esc(money(v, { sign: mode !== "gross" }))}${mode === "gross" ? ` <tspan style="fill:${MUTED}">${pct(c.share, 0)}</tspan>` : ""}</text></g>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Client exposure by institution type">${g}</svg>`;
}

/* ---------- products long/short ---------- */
export function productChart(el, rs, { mode = "ls" } = {}) {
  const W = width(el), H = 240, L = 58, R = 10, T = 12, B = 40;
  const groups = E.groupBy(rs, "product", E.PRODUCTS);
  const val = (g) => mode === "gross" ? [g.gross] : mode === "net" ? [g.net] : [g.long, g.short];
  const all = groups.flatMap(val).concat(0);
  let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.08 || 1; lo = lo < 0 ? lo - pad : 0; hi += pad;
  const y = (v) => T + (hi - v) / (hi - lo) * (H - T - B), bw = (W - L - R) / Math.max(groups.length, 1);
  let g = ticks(lo, hi).map((v) => `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${esc(money(v, { dp: 0 }))}</text>`).join("");
  g += `<line class="zero" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>`;
  groups.forEach((d, i) => {
    const cx = L + i * bw + bw / 2, w = Math.min(54, bw * 0.5);
    let bars = `<rect x="${cx - w / 2}" y="${y(d.long)}" width="${w}" height="${Math.max(0, y(0) - y(d.long))}" fill="${GOOD}" opacity=".85" rx="2"/><rect x="${cx - w / 2}" y="${y(0)}" width="${w}" height="${Math.max(0, y(d.short) - y(0))}" fill="${BAD}" opacity=".85" rx="2"/>`;
    bars += `<path d="M${cx} ${y(d.net) - 6} l6 6 l-6 6 l-6 -6z" fill="${INK}" stroke="#0a0d12" stroke-width="1.5"/>`;
    g += `<g class="${isDim("product", d.key) ? "dim" : ""}" ${selAttr("product", d.key)} ${tip(E.PRODUCT_LABEL[d.key], [["Gross", money(d.gross)], ["Net", money(d.net, { sign: true }), cls(d.net)], ["Long", money(d.long)], ["Short", money(d.short)], ["β-adj delta", money(d.betaDelta, { sign: true })], ["Unrealised P&L", money(d.pnl, { sign: true }), cls(d.pnl)]], "Click to inspect", "Product", PCOL[d.key])}>
      <rect x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B + 28}" fill="transparent"/>${bars}
      <text x="${cx}" y="${H - B + 16}" text-anchor="middle" style="fill:${PCOL[d.key]};font-weight:600">${esc(PSHORT[d.key])}</text><text x="${cx}" y="${H - B + 30}" text-anchor="middle">${esc(money(d.gross, { dp: 0 }))}</text></g>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Long and short exposure by product">${g}</svg>`;
}
export const productLegend = () => `<span><i class="sq" style="background:${GOOD}"></i>Long</span><span><i class="sq" style="background:${BAD}"></i>Short</span><span><i class="dia" style="background:${INK}"></i>Net</span>`;

/* ---------- counterparty credit bullet chart ---------- */
export function creditChart(el, rs) {
  const W = width(el), st = stress(rs).filter((c) => c.info.kind === "Bilateral").sort((a, b) => b.exposure - a.exposure || b.addOn - a.addOn);
  const labW = Math.min(160, W * 0.38), R = 62, rowH = 24, T = 4, H = T + Math.max(1, st.length) * rowH + 20;
  const max = Math.max(1, ...st.map((c) => Math.max(c.mtm + c.addOn, c.collAfter)));
  const sx = (v) => labW + Math.max(0, v) / max * (W - labW - R);
  let g = ticks(0, max, 3).map((v) => `<line class="grid-l" x1="${sx(v)}" x2="${sx(v)}" y1="${T}" y2="${H - 16}"/><text x="${sx(v)}" y="${H - 3}" text-anchor="middle">${esc(money(v, { dp: 0 }))}</text>`).join("");
  st.forEach((c, i) => {
    const y0 = T + i * rowH, need = Math.max(0, c.mtm + c.addOn), col = c.exposure > 15e6 ? BAD : AMBER;
    const t = tip(c.key, [["Client", c.info.client ?? "—"], ["MTM owed to desk", money(c.mtm, { sign: true }), cls(c.mtm)], ["10-day add-on", money(c.addOn)], ["Collateral (after haircut)", money(c.collAfter)], ["Stressed exposure", money(c.exposure), c.exposure > 0 ? "down" : ""], ["Expected loss", money(c.expectedLoss)]], "Click to inspect", "Legal counterparty", CP_COL);
    g += `<g class="${isDim("counterparty", c.key) ? "dim" : ""}" ${selAttr("counterparty", c.key)} ${t}><rect x="0" y="${y0}" width="${W}" height="${rowH}" fill="transparent"/>
      <text x="${labW - 6}" y="${y0 + 15}" text-anchor="end" style="fill:${INK}">${esc(short(c.key, Math.floor(labW / 6.4)))}</text>
      <rect x="${labW}" y="${y0 + 5}" width="${sx(need) - labW}" height="13" fill="#2a3542" rx="2"/>
      ${c.exposure > 0 ? `<rect x="${sx(c.collAfter)}" y="${y0 + 5}" width="${Math.max(1, sx(need) - sx(c.collAfter))}" height="13" fill="${col}" rx="2"/>` : ""}
      <line x1="${sx(c.collAfter)}" x2="${sx(c.collAfter)}" y1="${y0 + 2}" y2="${y0 + 21}" stroke="${INK}" stroke-width="2"/>
      <text class="v" x="${Math.max(sx(need), sx(c.collAfter)) + 5}" y="${y0 + 15}" style="font-size:10px;fill:${c.exposure > 0 ? col : MUTED}">${esc(c.exposure > 0 ? money(c.exposure, { dp: 1 }) : "covered")}</text></g>`;
  });
  el.innerHTML = st.length ? `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Stressed counterparty credit exposure">${g}</svg>` : `<p class="explain">No bilateral swap counterparties in this selection.</p>`;
}
export const creditLegend = () => `<span><i class="sq" style="background:#2a3542"></i>MTM + 10-day add-on</span><span><i class="sq" style="background:${INK};width:2px"></i>Collateral after haircut</span><span><i class="sq" style="background:${AMBER}"></i>Uncovered exposure</span><span><i class="sq" style="background:${BAD}"></i>&gt; $15M</span>`;

/* ---------- donuts ---------- */
export function donut(rs, dim, title, colorFn, labelFn = (k) => k, selType = dim) {
  const comp = E.composition(rs.filter((r) => r[dim] != null), dim);
  const size = 150, r = 66, ir = 44, cx = size / 2, cy = size / 2, tot = comp.reduce((a, c) => a + c.gross, 0);
  let a0 = -Math.PI / 2, arcs = "";
  const p = (rad, ang) => `${cx + rad * Math.cos(ang)},${cy + rad * Math.sin(ang)}`;
  comp.forEach((c, i) => {
    const gap = comp.length > 1 ? 0.014 : 0, a1 = a0 + c.share * Math.PI * 2 - gap, large = a1 - a0 > Math.PI ? 1 : 0;
    const d = c.share >= 0.9999 ? `M${p(r, 0)} A${r} ${r} 0 1 1 ${p(r, Math.PI)} A${r} ${r} 0 1 1 ${p(r, 0)} M${p(ir, 0)} A${ir} ${ir} 0 1 0 ${p(ir, Math.PI)} A${ir} ${ir} 0 1 0 ${p(ir, 0)}z` : `M${p(r, a0)} A${r} ${r} 0 ${large} 1 ${p(r, a1)} L${p(ir, a1)} A${ir} ${ir} 0 ${large} 0 ${p(ir, a0)}z`;
    arcs += `<path d="${d}" fill="${colorFn(c.key, i)}" fill-rule="evenodd" class="${isDim(selType, c.key) ? "dim" : ""}" ${selType ? selAttr(selType, c.key) : ""} ${tip(labelFn(c.key), [["Share of gross", pct(c.share)], ["Gross", money(c.gross)], ["Net", money(c.net, { sign: true }), cls(c.net)]], selType ? "Click to inspect" : "", title)}/>`;
    a0 = a1 + gap;
  });
  const list = comp.map((c, i) => `<li ${selType ? selAttr(selType, c.key) : ""} class="${isDim(selType, c.key) ? "dim" : ""}"><span><i style="background:${colorFn(c.key, i)}"></i>${esc(labelFn(c.key))}</span><span class="num">${pct(c.share, 0)}</span></li>`).join("");
  return `<div class="donut"><h3>${esc(title)}</h3><div class="chart"><svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(title)} composition">${arcs}<text x="${cx}" y="${cy}" text-anchor="middle" class="v" style="font-size:13px;font-weight:600">${esc(money(tot, { dp: tot >= 1e9 ? 2 : 0 }))}</text><text x="${cx}" y="${cy + 14}" text-anchor="middle" style="font-size:10px">gross</text></svg></div><ul>${list}</ul></div>`;
}
export const regionColor = (_, i) => CAT2[i % CAT2.length];

/* ---------- P&L ---------- */
let PNL = null;
export function pnlChart(el, legendEl, rs) {
  const W = width(el), H = 300, L = 62, R = 12, T = 12, mid = 184, B = 24;
  const ids = new Set(rs.map((r) => r.id));
  const hist = E.pnlHistory(BOOK.filter((p) => ids.has(p.id)), RETURNS).slice(-Number(S.pnlRange));
  if (!hist.length) { el.innerHTML = `<p class="explain">No positions in this selection.</p>`; legendEl.innerHTML = ""; return; }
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
  const worst = pts.reduce((m, p) => (p.daily < m.daily ? p : m), pts[0]);
  let peak = -Infinity, dd = 0; for (const p of pts) { peak = Math.max(peak, p.cum); dd = Math.min(dd, p.cum - peak); }
  legendEl.innerHTML = (S.pnlView === "product" ? lines.map((l) => `<span><i class="sq" style="background:${l.color}"></i>${esc(E.PRODUCT_LABEL[l.key])}</span>`).join("") : `<span><i class="sq" style="background:${AMBER}"></i>Cumulative</span>`)
    + `<span><i class="sq" style="background:${GOOD}"></i>Up day</span><span><i class="sq" style="background:${BAD}"></i>Down day</span><span>Period <b class="num ${cls(last.cum)}">${esc(money(last.cum, { sign: true }))}</b></span><span>Daily σ <b class="num">${esc(money(vol))}</b></span><span>Worst day <b class="num down">${esc(money(worst.daily, { sign: true }))}</b></span><span>Max drawdown <b class="num down">${esc(money(dd))}</b></span>`;
}
document.addEventListener("pointermove", (e) => {
  const cap = /** @type {Element} */ (e.target).closest?.("#pnl-cap"), hov = document.getElementById("pnl-hover");
  if (!cap || !PNL) { hov?.setAttribute("visibility", "hidden"); return; }
  const svg = /** @type {SVGGraphicsElement} */ (cap).ownerSVGElement, r = svg.getBoundingClientRect(), sx = (e.clientX - r.left) * PNL.W / r.width;
  const i = Math.max(0, Math.min(PNL.n - 1, Math.round((sx - PNL.L) / (PNL.W - PNL.L - PNL.R) * (PNL.n - 1)))), p = PNL.pts[i], X = PNL.x(i);
  hov.setAttribute("visibility", "visible"); hov.firstElementChild.setAttribute("x1", X); hov.firstElementChild.setAttribute("x2", X);
  showTip(tipHtml(fmtDate(p.date, true), [["Daily P&L", money(p.daily, { sign: true }), cls(p.daily)], ["Cumulative", money(p.cum, { sign: true }), cls(p.cum)], ...E.PRODUCTS.filter((k) => p.byProduct[k] !== 0).map((k) => [`${E.PRODUCT_LABEL[k]} (day)`, money(p.byProduct[k], { sign: true }), cls(p.byProduct[k])])], "Simulated"), e.clientX, e.clientY);
});

/* ---------- concentration curve ---------- */
export function concentrationChart(el, groups, { label = "clients", colorFn = () => AMBER, selType = "client" } = {}) {
  const W = width(el), H = 220, L = 40, R = 12, T = 10, B = 30;
  const curve = E.concentrationCurve(groups), n = curve.length;
  if (!n) { el.innerHTML = `<p class="explain">Nothing to show.</p>`; return; }
  const bw = (W - L - R) / n, y = (v) => T + (1 - v) * (H - T - B);
  let g = [0, 0.25, 0.5, 0.75, 1].map((v) => `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join("");
  g += `<line x1="${L}" y1="${y(0)}" x2="${W - R}" y2="${y(1)}" stroke="${MUTED}" stroke-dasharray="3 4" stroke-width="1"/>`;
  curve.forEach((c, i) => {
    g += `<rect x="${L + i * bw + 1}" y="${y(c.share)}" width="${Math.max(1, bw - 2)}" height="${y(0) - y(c.share)}" fill="${colorFn(c.key)}" opacity=".85" class="${isDim(selType, c.key) ? "dim" : ""}" ${selAttr(selType, c.key)} ${tip(c.key, [["Share", pct(c.share)], ["Cumulative (largest first)", pct(c.cum)], ["Rank", `#${i + 1} of ${n}`]], "Click to inspect", `Concentration · ${label}`)}/>`;
  });
  g += `<polyline fill="none" stroke="${AMBER}" stroke-width="2" points="${[[L, y(0)], ...curve.map((c, i) => [L + (i + 1) * bw, y(c.cum)])].map((p) => p.join(",")).join(" ")}"/>`;
  g += `<text x="${L}" y="${H - 8}">Largest</text><text x="${W - R}" y="${H - 8}" text-anchor="end">Smallest · ${n} ${esc(label)}</text>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Concentration of exposure across ${esc(label)}">${g}</svg>`;
}

/* ---------- stress comparison across presets ---------- */
export function stressMatrix(el) {
  const cols = Object.entries(PRESETS);
  const run = ([m, v, h, l]) => {
    const rs = E.scenarioBook(BOOK, m / 100).map(E.positionMetrics), st = E.counterpartyStress(rs, COUNTERPARTIES, { vol: v / 100, haircut: h / 100, lgd: l / 100 });
    const base = BASE.reduce((a, r) => a + r.pnl, 0);
    return { pnl: rs.reduce((a, r) => a + r.pnl, 0) - base, var: E.betaVaR(rs, v / 100), exp: st.reduce((a, c) => a + c.exposure, 0), el: st.reduce((a, c) => a + c.expectedLoss, 0), top: st.slice().sort((a, b) => b.exposure - a.exposure)[0] };
  };
  const res = cols.map(([, p]) => run(p.v)), cur = run([S.move, S.vol, S.haircut, S.lgd]);
  const all = [...res, cur], names = [...cols.map(([, p]) => p.name), "Current settings"];
  const row = (label, f, c) => `<tr><td>${esc(label)}</td>${all.map((r, i) => `<td class="r ${c ? c(r) : ""} ${i === all.length - 1 ? "cur" : ""}">${esc(f(r))}</td>`).join("")}</tr>`;
  el.innerHTML = `<table class="dt"><thead><tr><th></th>${names.map((n, i) => `<th class="r">${i < cols.length ? `<button type="button" class="linkbtn" data-preset="${cols[i][0]}">${esc(n)}</button>` : esc(n)}</th>`).join("")}</tr></thead><tbody>
    <tr class="params"></tr>
    ${row("Desk P&L vs base", (r) => money(r.pnl, { sign: true }), (r) => cls(r.pnl))}
    ${row("1-day VaR 99% (β)", (r) => money(r.var))}
    ${row("Stressed credit exposure", (r) => money(r.exp), (r) => (r.exp > 0 ? "warn" : ""))}
    ${row("Expected loss", (r) => money(r.el), (r) => (r.el > 0 ? "down" : ""))}
    ${row("Largest exposure", (r) => (r.top && r.top.exposure > 0 ? short(r.top.key, 20) : "—"))}
  </tbody></table>`;
  // fill the settings row with the real parameters
  const params = [...cols.map(([, p]) => p.v), [S.move, S.vol, S.haircut, S.lgd]];
  const tr = el.querySelector("tbody tr.params");
  if (tr) tr.innerHTML = `<td>S&amp;P move · vol · haircut · LGD</td>${params.map((p, i) => `<td class="r muted ${i === params.length - 1 ? "cur" : ""}">${p[0] > 0 ? "+" : ""}${p[0]}% · ${p[1]}% · ${p[2]}% · ${p[3]}%</td>`).join("")}`;
}

/* ---------- tables ---------- */
export function clientTable(el, rs) {
  const cb = E.clientBreakdown(rs, CLIENTS);
  const head = `<tr><th>Client</th><th class="r">Clients</th><th class="r">Gross</th><th class="r">Net</th><th class="r">Delta</th><th class="r">β-adj delta</th><th class="r">P&amp;L</th><th class="r">Share</th><th>Concentration</th></tr>`;
  let body = "";
  for (const c of cb.byCategory) {
    body += `<tr class="grp ${S.sel?.type === "category" && S.sel.key === c.key ? "sel" : ""}" ${selAttr("category", c.key)}><td><span class="pdot" style="background:${CAT_COL[c.key]}"></span>${esc(c.key)}</td><td class="r">${c.clients}</td><td class="r">${esc(money(c.gross))}</td><td class="r ${cls(c.net)}">${esc(money(c.net, { sign: true }))}</td><td class="r">${esc(money(c.delta, { sign: true }))}</td><td class="r">${esc(money(c.betaDelta, { sign: true }))}</td><td class="r ${cls(c.pnl)}">${esc(money(c.pnl, { sign: true }))}</td><td class="r">${pct(c.share)}</td><td><div class="meter" style="width:90px"><i style="width:${(100 * c.share).toFixed(1)}%;background:${CAT_COL[c.key]}"></i></div></td></tr>`;
    for (const k of cb.byClient.filter((x) => x.category === c.key)) {
      body += `<tr class="sub ${S.sel?.type === "client" && S.sel.key === k.key ? "sel" : ""}" ${selAttr("client", k.key)}><td>${esc(k.key)}</td><td class="r"></td><td class="r">${esc(money(k.gross))}</td><td class="r ${cls(k.net)}">${esc(money(k.net, { sign: true }))}</td><td class="r">${esc(money(k.delta, { sign: true }))}</td><td class="r">${esc(money(k.betaDelta, { sign: true }))}</td><td class="r ${cls(k.pnl)}">${esc(money(k.pnl, { sign: true }))}</td><td class="r">${pct(k.share)}</td><td>${k.share >= 0.1 ? '<span class="warn" style="font-size:11px">≥10% of client book</span>' : ""}</td></tr>`;
    }
  }
  const t = E.sumUp(rs.filter((r) => r.client));
  el.innerHTML = `<table class="dt"><thead>${head}</thead><tbody>${body}</tbody><tfoot><tr><td>All clients · HHI ${cb.hhi.toFixed(3)}</td><td class="r">${cb.byClient.length}</td><td class="r">${esc(money(t.gross))}</td><td class="r ${cls(t.net)}">${esc(money(t.net, { sign: true }))}</td><td class="r">${esc(money(t.delta, { sign: true }))}</td><td class="r">${esc(money(t.betaDelta, { sign: true }))}</td><td class="r ${cls(t.pnl)}">${esc(money(t.pnl, { sign: true }))}</td><td class="r">100%</td><td></td></tr></tfoot></table>`;
}

export function cpTable(el, rs) {
  const st = stress(rs).sort((a, b) => b.exposure - a.exposure || b.gross - a.gross);
  const head = `<tr><th>Legal counterparty</th><th>Client</th><th>Relationship</th><th class="r">Gross</th><th class="r">MTM owed</th><th class="r">Add-on</th><th class="r">Collateral</th><th class="r">After haircut</th><th class="r">Stressed exposure</th><th class="r">Expected loss</th></tr>`;
  const body = st.map((c) => {
    const bil = c.info.kind === "Bilateral";
    return `<tr class="${S.sel?.type === "counterparty" && S.sel.key === c.key ? "sel" : ""}" ${selAttr("counterparty", c.key)}><td><span class="pdot sq" style="background:${c.info.client ? CAT_COL[CAT_OF[c.info.client]] : MKT_COL};transform:rotate(45deg)"></span>${esc(c.key)}</td><td>${esc(c.info.client ?? "— (market)")}</td><td>${esc(c.info.kind)}</td>
      <td class="r">${esc(money(c.gross))}</td><td class="r ${bil ? cls(c.mtm) : ""}">${bil ? esc(money(c.mtm, { sign: true })) : "—"}</td><td class="r">${bil ? esc(money(c.addOn)) : "—"}</td><td class="r">${bil ? esc(money(c.collateral)) : "—"}</td><td class="r">${bil ? esc(money(c.collAfter)) : "—"}</td>
      <td class="r ${c.exposure > 0 ? (c.exposure > 15e6 ? "down" : "warn") : ""}"><b>${bil ? esc(money(c.exposure)) : c.info.kind === "Cleared" ? "cleared" : "settled"}</b></td><td class="r ${c.expectedLoss > 0 ? "down" : ""}">${bil ? esc(money(c.expectedLoss)) : "—"}</td></tr>`;
  }).join("");
  const tot = st.reduce((a, c) => ({ g: a.g + c.gross, e: a.e + c.exposure, l: a.l + c.expectedLoss, k: a.k + c.collAfter }), { g: 0, e: 0, l: 0, k: 0 });
  el.innerHTML = `<table class="dt"><thead>${head}</thead><tbody>${body}</tbody><tfoot><tr><td colspan="3">Total</td><td class="r">${esc(money(tot.g))}</td><td></td><td></td><td></td><td class="r">${esc(money(tot.k))}</td><td class="r">${esc(money(tot.e))}</td><td class="r">${esc(money(tot.l))}</td></tr></tfoot></table>`;
}

const COLS = [
  ["name", "Position", false], ["client", "Client", false], ["counterparty", "Legal counterparty", false], ["product", "Product", false], ["underlying", "Benchmark", false], ["side", "Side", false],
  ["gross", "Gross", true], ["mv", "Net", true], ["betaDelta", "β-adj delta", true], ["pnl", "Total P&L", true],
];
let OPEN = null, SHOW_ALL = false;
const LIMIT = 12;
export function positionsTable(el, rs) {
  rs = rs.slice(); const [k, dir] = S.sort;
  rs.sort((a, b) => (typeof a[k] === "number" ? (a[k] - b[k]) : String(a[k] ?? "").localeCompare(String(b[k] ?? ""))) * dir);
  const t = E.sumUp(rs);
  const head = `<tr>${COLS.map(([key, label, r]) => `<th class="${r ? "r" : ""}" data-sort="${key}" aria-sort="${k === key ? (dir > 0 ? "ascending" : "descending") : "none"}">${esc(label)}${k === key ? (dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr>`;
  const shown = SHOW_ALL || rs.length <= LIMIT + 2 ? rs : rs.slice(0, LIMIT);
  const body = shown.map((r) => {
    const p = BOOK.find((x) => x.id === r.id), sp = E.scenarioBook([p], S.move / 100)[0];
    let row = `<tr data-open="${r.id}" tabindex="0" aria-expanded="${OPEN === r.id}"><td>${esc(r.name)}</td><td>${r.client ? `<span class="pdot" style="background:${CAT_COL[r.category]}"></span>${esc(r.client)}` : `<span class="muted">Desk hedge</span>`}</td><td>${esc(r.counterparty)}</td><td><span class="pdot sq" style="background:${PCOL[r.product]}"></span>${esc(PSHORT[r.product])}</td><td>${esc(r.underlying)}</td>
      <td class="${r.side === "Long" ? "side-l" : "side-s"}">${r.side}</td><td class="r">${esc(money(r.gross))}</td><td class="r ${cls(r.mv)}">${esc(money(r.mv, { sign: true }))}</td><td class="r">${esc(money(r.betaDelta, { sign: true }))}</td><td class="r ${cls(r.pnl)}"><b>${esc(money(r.pnl, { sign: true }))}</b></td></tr>`;
    if (OPEN === r.id) {
      let det;
      if (p.product === "TRS") { const L = E.trsLegs(sp); det = `<div class="legs"><div><span>Notional</span><span>${esc(money(p.notional))}</span></div><div><span>Reference</span><span>${p.entry} → ${sp.mark.toFixed(2)}</span></div><div><span>Equity leg</span><span class="${cls(L.equity)}">${esc(money(L.equity, { sign: true }))}</span></div><div><span>Dividends</span><span class="${cls(L.dividends)}">${esc(money(L.dividends, { sign: true }))}</span></div><div><span>Financing (SOFR ${p.rate}% ${p.spreadBps >= 0 ? "+" : "−"} ${Math.abs(p.spreadBps)}bp, ${p.days}d)</span><span class="${cls(L.financing)}">${esc(money(L.financing, { sign: true }))}</span></div></div><p class="explain">Desk is ${p.side.toLowerCase()} the swap, so the client is ${p.side === "Long" ? "short" : "long"}; client P&amp;L is the mirror image.</p>`; }
      else if (p.product === "Future") det = `<div class="legs"><div><span>Contracts × multiplier</span><span>${p.qty} × $${p.multiplier}</span></div><div><span>Entry → mark</span><span>${p.entry} → ${sp.mark.toFixed(2)}</span></div><div><span>Clearing</span><span>${esc(p.counterparty)}</span></div></div>`;
      else if (p.product === "ETF") det = `<div class="legs"><div><span>Shares</span><span>${(p.qty ?? 0).toLocaleString("en-US")}</span></div><div><span>Entry → mark</span><span>$${p.entry} → $${sp.mark.toFixed(2)}</span></div><div><span>Purpose</span><span>${esc(r.purpose)}</span></div></div>`;
      else det = `<div class="legs"><div><span>Notional at entry</span><span>${esc(money(p.notional))}</span></div><div><span>Basket level</span><span>${p.entry} → ${sp.mark.toFixed(2)}</span></div><div><span>Purpose</span><span>${esc(r.purpose)}</span></div></div>`;
      row += `<tr class="detail"><td colspan="${COLS.length}">${det}</td></tr>`;
    }
    return row;
  }).join("");
  el.innerHTML = rs.length ? `<table class="dt"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${shown.length < rs.length || SHOW_ALL && rs.length > LIMIT + 2 ? `<tr><td colspan="${COLS.length}"><button type="button" class="linkbtn" data-showall>${shown.length < rs.length ? `Show all ${rs.length} positions` : `Show the first ${LIMIT}`}</button></td></tr>` : ""}<tr><td colspan="6">Total · ${rs.length} positions</td><td class="r">${esc(money(t.gross))}</td><td class="r ${cls(t.net)}">${esc(money(t.net, { sign: true }))}</td><td class="r">${esc(money(t.betaDelta, { sign: true }))}</td><td class="r ${cls(t.pnl)}">${esc(money(t.pnl, { sign: true }))}</td></tr></tfoot></table>` : `<p class="explain">No positions.</p>`;
  el.dataset.rows = "1";
}
/** Wire sorting and row expansion for a positions table container (call once per mount). */
export function bindPositions(el, getRows) {
  el.addEventListener("click", (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    const s = t.closest("[data-sort]");
    if (s) { const k = s.getAttribute("data-sort"); S.sort = [k, S.sort[0] === k ? -S.sort[1] : (["name", "client", "counterparty", "product", "underlying", "side"].includes(k) ? 1 : -1)]; save(); positionsTable(el, getRows()); return; }
    if (t.closest("[data-showall]")) { SHOW_ALL = !SHOW_ALL; positionsTable(el, getRows()); return; }
    const o = t.closest("[data-open]");
    if (o) { const id = o.getAttribute("data-open"); OPEN = OPEN === id ? null : id; positionsTable(el, getRows()); }
  });
  el.addEventListener("keydown", (e) => { const o = /** @type {HTMLElement} */ (e.target).closest?.("[data-open]"); if (o && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); o.click(); } });
}
void ALL; void hideTip; void CP_INFO;
