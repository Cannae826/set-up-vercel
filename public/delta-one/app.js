// @ts-check
/* Delta One dashboard: rendering and interaction only. All maths lives in engine.js; all data in sim-data.js. */
import * as E from "/delta-one/engine.js";
import { AS_OF, COUNTERPARTIES, loadBook, simulatedReturns } from "/delta-one/sim-data.js";

const BOOK = loadBook();
const RETURNS = simulatedReturns(BOOK, 126);
const ES_PRICE = BOOK.find((p) => p.id === "F1")?.mark ?? 0;

const PCOL = { ETF: "#2f6a4c", Future: "#3a7fc1", TRS: "#c9832a", Basket: "#7b5ea7" };
const CAT = ["#1f3b2d", "#3a7fc1", "#c9832a", "#7b5ea7", "#cf5a2e", "#5f9e7f", "#a7a394", "#2b5f8a"];
const LONG = "#2f6a4c", SHORT = "#cf5a2e", GOOD = "#1e8a4f", BAD = "#d23c3c", INK = "#1c2620";
const DIMS = ["product", "counterparty", "sector", "region"];
const DIM_LABEL = { product: "Product", counterparty: "Counterparty", sector: "Sector", region: "Region" };

/** @type {{f: Record<string, string|null>, prodMode: string, pnlView: string, pnlRange: string, heat: string, sort: [string, number], open: string|null, shock: number}} */
const S = { f: { product: null, counterparty: null, sector: null, region: null }, prodMode: "ls", pnlView: "total", pnlRange: "126", heat: "gross", sort: ["gross", -1], open: null, shock: -5 };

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

/* ---------- filtering (crossfilter: each chart ignores its own dimension and highlights the selection) ---------- */
function rows(except = null, book = BOOK) {
  return book.filter((p) => DIMS.every((d) => d === except || !S.f[d] || p[d] === S.f[d])).map(E.positionMetrics);
}
const book = (except = null) => BOOK.filter((p) => DIMS.every((d) => d === except || !S.f[d] || p[d] === S.f[d]));
const isDim = (dim, key) => S.f[dim] && S.f[dim] !== key;

/* ---------- tooltips ---------- */
const TIPS = new Map(); let tipN = 0;
function tip(title, pairs, hint = "Click to drill down") {
  const k = `t${++tipN}`;
  TIPS.set(k, `<b>${esc(title)}</b>${pairs.map(([l, v, c]) => `<div class="r"><span>${esc(l)}</span><span class="${c || ""}">${esc(v)}</span></div>`).join("")}${hint ? `<div class="hint">${esc(hint)}</div>` : ""}`);
  return `data-tip="${k}"`;
}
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
  const t = /** @type {Element} */ (e.target).closest?.("[data-tip]");
  if (t && TIPS.has(t.getAttribute("data-tip"))) showTip(TIPS.get(t.getAttribute("data-tip")), e.clientX, e.clientY);
  else if (!(/** @type {Element} */ (e.target).closest?.("#pnl-cap"))) hideTip();
});
document.addEventListener("focusin", (e) => {
  const t = /** @type {Element} */ (e.target).closest?.("[data-tip]");
  if (t && TIPS.has(t.getAttribute("data-tip"))) { const r = t.getBoundingClientRect(); showTip(TIPS.get(t.getAttribute("data-tip")), r.right, r.top); }
});
document.addEventListener("focusout", hideTip);
const act = (f) => `data-f="${esc(f)}" tabindex="0" role="button"`;

/* ---------- KPIs ---------- */
function renderKpis() {
  const s = E.bookSummary(book(), { esPrice: ES_PRICE });
  const t = s.total;
  const cards = [
    ["Gross exposure", money(t.gross), `${t.count} positions`],
    ["Net exposure", money(t.net, { sign: true }), `${pct(t.netToGross)} of gross`, cls(t.net)],
    ["Long / short", money(t.long), `short ${money(-t.short)}`],
    ["Beta-adj delta", money(t.betaDelta, { sign: true }), "vs S&P 500", cls(t.betaDelta)],
    ["P&L per 1% S&P", money(t.per1pct, { sign: true, dp: 2 }), "linear, β-adjusted", cls(t.per1pct)],
    ["E-mini equivalent", Number.isFinite(t.esEquivalent) ? `${t.esEquivalent >= 0 ? "+" : "−"}${Math.abs(t.esEquivalent).toFixed(0)} ES` : "—", "contracts to flatten β-Δ"],
    ["Unrealised P&L", money(t.pnl, { sign: true }), `price ${money(t.pricePnl, { sign: true })} · carry ${money(t.carry, { sign: true })}`, cls(t.pnl)],
    ["Top counterparty", t.topCounterparty ? pct(t.topCounterparty.share, 0) : "—", t.topCounterparty?.name ?? "", ""],
  ];
  $("#kpis").innerHTML = cards.map(([l, v, sub, c]) => `<div class="stat"><span class="l">${esc(l)}</span><span class="v ${c || ""}" title="${esc(v)}">${esc(v)}</span><span class="s">${esc(sub)}</span></div>`).join("");
}

/* ---------- filter bar ---------- */
function renderFilters() {
  const on = DIMS.filter((d) => S.f[d]);
  $("#filters").innerHTML = on.length
    ? `<span>Drill-down:</span>${on.map((d) => `<span class="chip">${esc(DIM_LABEL[d])}: <b>${esc(d === "product" ? E.PRODUCT_LABEL[S.f[d]] : S.f[d])}</b><button type="button" data-clear="${d}" aria-label="Remove ${esc(DIM_LABEL[d])} filter">×</button></span>`).join("")}<button type="button" class="linkbtn" data-clear="all">Clear all</button>`
    : `<span>Showing the whole book. Click any bar, slice, node or cell to drill down.</span>`;
}

/* ---------- nice axis ---------- */
function ticks(lo, hi, n = 5) {
  const span = hi - lo || Math.abs(hi) || 1, raw = span / n, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const out = []; for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}

/* ---------- product exposure (bars) ---------- */
function renderProduct() {
  const el = $("#c-product"), W = width(el), H = 280, L = 62, R = 12, T = 14, B = 46;
  const groups = E.groupBy(rows("product"), "product", E.PRODUCTS);
  const mode = S.prodMode;
  const val = (g) => mode === "gross" ? [g.gross] : mode === "net" ? [g.net] : mode === "beta" ? [g.betaDelta] : [g.long, g.short];
  const all = groups.flatMap(val).concat(0);
  let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.08 || 1; lo = lo < 0 ? lo - pad : 0; hi += pad;
  const y = (v) => T + (hi - v) / (hi - lo) * (H - T - B);
  const bw = (W - L - R) / Math.max(groups.length, 1);
  let g = ticks(lo, hi).map((v) => `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${esc(money(v, { dp: 0 }))}</text>`).join("");
  g += `<line class="zero" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/>`;
  groups.forEach((d, i) => {
    const x0 = L + i * bw, cx = x0 + bw / 2, w = Math.min(64, bw * 0.46);
    const t = tip(E.PRODUCT_LABEL[d.key], [["Gross", money(d.gross)], ["Net", money(d.net, { sign: true }), cls(d.net)], ["Long", money(d.long)], ["Short", money(d.short)], ["β-adj delta", money(d.betaDelta, { sign: true })], ["Unrealised P&L", money(d.pnl, { sign: true }), cls(d.pnl)], ["Positions", String(d.count)]]);
    const dim = isDim("product", d.key) ? "dim" : "";
    let bars = "";
    if (mode === "ls") {
      bars += `<rect x="${cx - w / 2}" y="${y(d.long)}" width="${w}" height="${Math.max(0, y(0) - y(d.long))}" fill="${LONG}" rx="2"/>`;
      bars += `<rect x="${cx - w / 2}" y="${y(0)}" width="${w}" height="${Math.max(0, y(d.short) - y(0))}" fill="${SHORT}" rx="2"/>`;
      bars += `<path d="M${cx} ${y(d.net) - 6} l6 6 l-6 6 l-6 -6z" fill="${INK}" stroke="#fff" stroke-width="1.5"/>`;
      if (bw >= 110) bars += `<text class="v" x="${cx + w / 2 + 4}" y="${y(d.net) + 4}" style="font-size:10.5px">${esc(money(d.net, { sign: true }))}</text>`;
    } else {
      const v = val(d)[0], c = mode === "gross" ? PCOL[d.key] : v >= 0 ? LONG : SHORT;
      bars += `<rect x="${cx - w / 2}" y="${Math.min(y(v), y(0))}" width="${w}" height="${Math.abs(y(0) - y(v))}" fill="${c}" rx="2"/>`;
      bars += `<text class="v" x="${cx}" y="${v >= 0 ? y(v) - 5 : y(v) + 13}" text-anchor="middle" style="font-size:10.5px">${esc(money(v, { sign: mode !== "gross" }))}</text>`;
    }
    g += `<g class="${dim}" ${act(`product|${d.key}`)} ${t} aria-label="${esc(E.PRODUCT_LABEL[d.key])}"><rect x="${x0}" y="${T}" width="${bw}" height="${H - T - B + 30}" fill="transparent"/>${bars}
      <text x="${cx}" y="${H - B + 18}" text-anchor="middle" style="fill:${INK};font-weight:600">${esc(d.key === "Future" ? "Futures" : d.key === "ETF" ? "ETFs" : d.key === "Basket" ? "Baskets" : "TRS")}</text>
      <text x="${cx}" y="${H - B + 32}" text-anchor="middle">${esc(money(d.gross, { dp: 0 }))}${bw >= 110 ? " gross" : ""}</text></g>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Exposure by product">${g}</svg>`;
  $("#l-product").innerHTML = mode === "ls"
    ? `<span><i style="background:${LONG}"></i>Long</span><span><i style="background:${SHORT}"></i>Short</span><span><i style="background:${INK};transform:rotate(45deg) scale(.8)"></i>Net</span>`
    : mode === "gross" ? E.PRODUCTS.map((p) => `<span><i style="background:${PCOL[p]}"></i>${esc(E.PRODUCT_LABEL[p])}</span>`).join("")
    : `<span><i style="background:${LONG}"></i>Net long</span><span><i style="background:${SHORT}"></i>Net short</span>${mode === "beta" ? "<span>β-adjusted to the S&amp;P 500</span>" : ""}`;
}

/* ---------- donuts ---------- */
function donut(dim, title) {
  const comp = E.composition(rows(dim), dim);
  const size = 170, r = 74, ir = 50, cx = size / 2, cy = size / 2;
  const colors = dim === "product" ? comp.map((c) => PCOL[c.key]) : comp.map((_, i) => CAT[i % CAT.length]);
  let a0 = -Math.PI / 2, arcs = "";
  const tot = comp.reduce((a, c) => a + c.gross, 0);
  comp.forEach((c, i) => {
    const a1 = a0 + c.share * Math.PI * 2 - (comp.length > 1 ? 0.012 : 0);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (rad, ang) => `${cx + rad * Math.cos(ang)},${cy + rad * Math.sin(ang)}`;
    const d = c.share >= 0.9999 ? `M${p(r, 0)} A${r} ${r} 0 1 1 ${p(r, Math.PI)} A${r} ${r} 0 1 1 ${p(r, 0)} M${p(ir, 0)} A${ir} ${ir} 0 1 0 ${p(ir, Math.PI)} A${ir} ${ir} 0 1 0 ${p(ir, 0)}z`
      : `M${p(r, a0)} A${r} ${r} 0 ${large} 1 ${p(r, a1)} L${p(ir, a1)} A${ir} ${ir} 0 ${large} 0 ${p(ir, a0)}z`;
    const label = dim === "product" ? E.PRODUCT_LABEL[c.key] : c.key;
    arcs += `<path d="${d}" fill="${colors[i]}" fill-rule="evenodd" class="${isDim(dim, c.key) ? "dim" : ""}" ${act(`${dim}|${c.key}`)} ${tip(label, [["Share of gross", pct(c.share)], ["Gross", money(c.gross)], ["Net", money(c.net, { sign: true }), cls(c.net)]])} aria-label="${esc(label)} ${esc(pct(c.share))}"/>`;
    a0 = a1 + (comp.length > 1 ? 0.012 : 0);
  });
  const sel = S.f[dim] ? comp.find((c) => c.key === S.f[dim]) : null;
  const centre = sel ? [pct(sel.share, 0), dim === "product" ? sel.key : sel.key] : [money(tot, { dp: 0 }), "gross"];
  const list = comp.map((c, i) => `<li ${act(`${dim}|${c.key}`)} class="${isDim(dim, c.key) ? "dim" : ""}"><span><i style="background:${colors[i]}"></i>${esc(dim === "product" ? E.PRODUCT_LABEL[c.key] : c.key)}</span><span class="num">${pct(c.share, 0)}</span></li>`).join("");
  return `<div class="donut"><h3>${esc(title)}</h3><div class="chart"><svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(title)} composition">${arcs}
    <text x="${cx}" y="${cy - 1}" text-anchor="middle" class="v" style="font-size:15px;font-weight:600">${esc(centre[0])}</text><text x="${cx}" y="${cy + 15}" text-anchor="middle" style="font-size:10px">${esc(String(centre[1]).slice(0, 18))}</text></svg></div><ul>${list}</ul></div>`;
}
function renderDonuts() { $("#c-donuts").innerHTML = donut("product", "Product") + donut("sector", "Sector") + donut("region", "Region"); }

/* ---------- P&L (cumulative line + daily bars) ---------- */
let PNL = null;
function renderPnl() {
  const el = $("#c-pnl"), W = width(el), H = 340, L = 66, R = 14, T = 12, mid = 210, B = 26;
  const hist = E.pnlHistory(book(), RETURNS).slice(-Number(S.pnlRange));
  // cumulative restarts at the start of the chosen period
  let c = 0; const byP = Object.fromEntries(E.PRODUCTS.map((p) => [p, 0]));
  const pts = hist.map((h) => { c += h.daily; E.PRODUCTS.forEach((p) => (byP[p] += h.byProduct[p])); return { ...h, cum: c, cumP: { ...byP } }; });
  const n = pts.length, x = (i) => L + (n === 1 ? 0 : i * (W - L - R) / (n - 1));
  const lines = S.pnlView === "product" ? E.PRODUCTS.filter((p) => pts.some((q) => q.byProduct[p] !== 0)).map((p) => ({ key: p, color: PCOL[p], vals: pts.map((q) => q.cumP[p]) })) : [{ key: "Book", color: INK, vals: pts.map((q) => q.cum) }];
  const allC = lines.flatMap((l) => l.vals).concat(0);
  let lo = Math.min(...allC), hi = Math.max(...allC); const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad;
  const y = (v) => T + (hi - v) / (hi - lo) * (mid - T - 10);
  const dMax = Math.max(...pts.map((p) => Math.abs(p.daily)), 1);
  const yd0 = mid + 8 + (H - B - mid - 8) / 2, yd = (v) => yd0 - v / dMax * (H - B - mid - 8) / 2;
  let g = ticks(lo, hi, 4).map((v) => `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${esc(money(v, { dp: 0 }))}</text>`).join("");
  g += `<line class="zero" x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}"/><text x="${L}" y="${T + 2}" style="font-size:10px;font-weight:600;letter-spacing:.1em">CUMULATIVE</text>`;
  const bwid = Math.max(1, (W - L - R) / n * 0.7);
  g += `<line class="zero" x1="${L}" x2="${W - R}" y1="${yd0}" y2="${yd0}"/><text x="${W - R}" y="${mid + 18}" text-anchor="end" style="font-size:10px;font-weight:600;letter-spacing:.1em">DAILY</text>`;
  g += `<text x="${L - 8}" y="${yd(dMax) + 8}" text-anchor="end">${esc(money(dMax, { dp: 1 }))}</text><text x="${L - 8}" y="${yd(-dMax)}" text-anchor="end">${esc(money(-dMax, { dp: 1 }))}</text>`;
  g += pts.map((p, i) => `<rect x="${x(i) - bwid / 2}" y="${Math.min(yd(p.daily), yd0)}" width="${bwid}" height="${Math.max(0.5, Math.abs(yd(p.daily) - yd0))}" fill="${p.daily >= 0 ? GOOD : BAD}" opacity=".85"/>`).join("");
  g += lines.map((l) => `<polyline fill="none" stroke="${l.color}" stroke-width="${l.key === "Book" ? 2.2 : 1.8}" stroke-linejoin="round" points="${l.vals.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ")}"/>`).join("");
  g += lines.map((l) => `<circle cx="${x(n - 1)}" cy="${y(l.vals[n - 1])}" r="3.5" fill="${l.color}"/>`).join("");
  const tk = n <= 6 ? [...Array(n).keys()] : [0, Math.round(n * .25), Math.round(n * .5), Math.round(n * .75), n - 1];
  g += tk.map((i) => `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === n - 1 ? "end" : "middle"}">${esc(fmtDate(pts[i].date))}</text>`).join("");
  g += `<g id="pnl-hover" visibility="hidden"><line x1="0" x2="0" y1="${T}" y2="${H - B}" stroke="${INK}" stroke-dasharray="3 3" stroke-width="1"/></g>`;
  g += `<rect id="pnl-cap" x="${L}" y="${T}" width="${W - L - R}" height="${H - B - T}" fill="transparent" style="cursor:crosshair"/>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Daily and cumulative P&L, simulated">${g}</svg>`;
  PNL = { pts, x, L, R, W, n, lines };
  const last = pts[n - 1], best = pts.reduce((m, p) => (p.daily > m.daily ? p : m), pts[0]), worst = pts.reduce((m, p) => (p.daily < m.daily ? p : m), pts[0]);
  const vol = Math.sqrt(pts.reduce((a, p) => a + p.daily ** 2, 0) / n);
  $("#l-pnl").innerHTML = (S.pnlView === "product" ? lines.map((l) => `<span><i style="background:${l.color}"></i>${esc(E.PRODUCT_LABEL[l.key])}</span>`).join("") : `<span><i style="background:${INK}"></i>Cumulative</span>`)
    + `<span><i style="background:${GOOD}"></i>Up day</span><span><i style="background:${BAD}"></i>Down day</span>`
    + `<span>Period: <b class="num ${cls(last.cum)}">${esc(money(last.cum, { sign: true }))}</b></span><span>Daily σ: <b class="num">${esc(money(vol))}</b></span><span>Best: <b class="num up">${esc(money(best.daily, { sign: true }))}</b> ${esc(fmtDate(best.date))}</span><span>Worst: <b class="num down">${esc(money(worst.daily, { sign: true }))}</b> ${esc(fmtDate(worst.date))}</span>`;
}
document.addEventListener("pointermove", (e) => {
  const cap = /** @type {Element} */ (e.target).closest?.("#pnl-cap"); const hov = document.getElementById("pnl-hover");
  if (!cap || !PNL) { hov?.setAttribute("visibility", "hidden"); return; }
  const svg = cap.ownerSVGElement, r = svg.getBoundingClientRect(), sx = (e.clientX - r.left) * PNL.W / r.width;
  const i = Math.max(0, Math.min(PNL.n - 1, Math.round((sx - PNL.L) / (PNL.W - PNL.L - PNL.R) * (PNL.n - 1))));
  const p = PNL.pts[i]; const X = PNL.x(i);
  hov.setAttribute("visibility", "visible"); hov.firstElementChild.setAttribute("x1", X); hov.firstElementChild.setAttribute("x2", X);
  const rowsH = [["Daily P&L", money(p.daily, { sign: true }), cls(p.daily)], ["Cumulative", money(p.cum, { sign: true }), cls(p.cum)]]
    .concat(E.PRODUCTS.filter((k) => p.byProduct[k] !== 0).map((k) => [`  ${E.PRODUCT_LABEL[k]} (day)`, money(p.byProduct[k], { sign: true }), cls(p.byProduct[k])]));
  showTip(`<b>${esc(fmtDate(p.date, true))}</b>${rowsH.map(([l, v, c]) => `<div class="r"><span>${esc(l)}</span><span class="${c}">${esc(v)}</span></div>`).join("")}<div class="hint">Simulated</div>`, e.clientX, e.clientY);
});

/* ---------- counterparty ranking (gross stacked by product, net bar beneath) ---------- */
function renderCp() {
  const el = $("#c-cp"), W = width(el), rs = rows("counterparty"), cps = E.groupBy(rs, "counterparty");
  const labW = Math.min(170, W * 0.34), R = 74, rowH = 38, T = 8, H = T + cps.length * rowH + 22;
  const max = Math.max(...cps.map((c) => c.gross), 1), sx = (v) => (W - labW - R) * v / max;
  let g = ticks(0, max, 4).map((v) => `<line class="grid-l" x1="${labW + sx(v)}" x2="${labW + sx(v)}" y1="${T}" y2="${H - 18}"/><text x="${labW + sx(v)}" y="${H - 4}" text-anchor="middle">${esc(money(v, { dp: 0 }))}</text>`).join("");
  cps.forEach((c, i) => {
    const y0 = T + i * rowH, dim = isDim("counterparty", c.key) ? "dim" : "";
    let x0 = labW, segs = "";
    E.PRODUCTS.forEach((p) => {
      const sub = rs.filter((r) => r.counterparty === c.key && r.product === p); if (!sub.length) return;
      const t = E.sumUp(sub), w = sx(t.gross);
      segs += `<rect x="${x0}" y="${y0 + 4}" width="${Math.max(0, w - 1)}" height="16" fill="${PCOL[p]}" ${tip(`${c.key} · ${E.PRODUCT_LABEL[p]}`, [["Gross", money(t.gross)], ["Net", money(t.net, { sign: true }), cls(t.net)], ["Share of counterparty", pct(t.gross / c.gross)], ["Positions", String(t.count)]])}/>`;
      x0 += w;
    });
    const nw = sx(Math.abs(c.net));
    g += `<g class="${dim}" ${act(`counterparty|${c.key}`)} aria-label="${esc(c.key)}">
      <rect x="0" y="${y0}" width="${W}" height="${rowH}" fill="transparent" ${tip(c.key, [["Gross", money(c.gross)], ["Net", money(c.net, { sign: true }), cls(c.net)], ["Long", money(c.long)], ["Short", money(c.short)], ["β-adj delta", money(c.betaDelta, { sign: true })], ["Unrealised P&L", money(c.pnl, { sign: true }), cls(c.pnl)]])}/>
      <text x="${labW - 8}" y="${y0 + 16}" text-anchor="end" style="fill:${INK};font-weight:500">${esc(c.key.length > 24 ? c.key.slice(0, 23) + "…" : c.key)}</text>
      <text x="${labW - 8}" y="${y0 + 29}" text-anchor="end" style="font-size:10px">${esc(COUNTERPARTIES.find((k) => k.name === c.key)?.type ?? "")}</text>
      ${segs}
      <rect x="${labW}" y="${y0 + 23}" width="${nw}" height="5" fill="${c.net >= 0 ? LONG : SHORT}" rx="1"/>
      <text class="v" x="${labW + sx(c.gross) + 6}" y="${y0 + 16}" style="font-size:10.5px">${esc(money(c.gross))}</text>
      <text class="v" x="${labW + Math.max(sx(c.gross), nw) + 6}" y="${y0 + 29}" style="font-size:10px;fill:${c.net >= 0 ? LONG : SHORT}">net ${esc(money(c.net, { sign: true }))}</text></g>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Counterparties ranked by gross exposure">${g}</svg>`;
  $("#l-cp").innerHTML = E.PRODUCTS.map((p) => `<span><i style="background:${PCOL[p]}"></i>${esc(E.PRODUCT_LABEL[p])}</span>`).join("") + `<span><i style="background:${LONG};height:4px"></i>Net long</span><span><i style="background:${SHORT};height:4px"></i>Net short</span>`;
}

/* ---------- network (counterparties ⟷ products) ---------- */
function renderNetwork() {
  const el = $("#c-net"), W = width(el), rs = rows(null);
  // keep every node visible: nodes come from the dimension-free book, edges from the filtered rows
  const allCp = E.groupBy(BOOK.map(E.positionMetrics), "counterparty").map((g) => g.key);
  const M = E.exposureMatrix(rs);
  const rowH = 46, T = 20, H = Math.max(300, T + allCp.length * rowH);
  const lx = Math.min(150, W * 0.3), rx = W - Math.min(120, W * 0.26);
  const cpY = Object.fromEntries(allCp.map((c, i) => [c, T + i * rowH + rowH / 2]));
  const pY = Object.fromEntries(E.PRODUCTS.map((p, i) => [p, T + (i + 0.5) * (H - T) / E.PRODUCTS.length]));
  const maxE = Math.max(...M.cells.map((c) => c.gross), 1);
  const cpTot = Object.fromEntries(allCp.map((c) => [c, M.cells.filter((x) => x.counterparty === c).reduce((a, x) => a + x.gross, 0)]));
  const pTot = Object.fromEntries(E.PRODUCTS.map((p) => [p, M.cells.filter((x) => x.product === p).reduce((a, x) => a + x.gross, 0)]));
  const maxN = Math.max(...Object.values(cpTot), ...Object.values(pTot), 1);
  const rad = (v) => 5 + 13 * Math.sqrt(v / maxN);
  let edges = "", nodes = "";
  M.cells.forEach((c) => {
    const y1 = cpY[c.counterparty], y2 = pY[c.product], mx = (lx + rx) / 2, w = 1.5 + 20 * (c.gross / maxE);
    edges += `<path class="edge" data-cp="${esc(c.counterparty)}" data-p="${c.product}" d="M${lx} ${y1} C${mx} ${y1} ${mx} ${y2} ${rx} ${y2}" fill="none" stroke="${PCOL[c.product]}" stroke-width="${w.toFixed(1)}" stroke-opacity=".42" stroke-linecap="round"
      ${act(`counterparty|${c.counterparty}&product|${c.product}`)} ${tip(`${c.counterparty} → ${E.PRODUCT_LABEL[c.product]}`, [["Gross", money(c.gross)], ["Net", money(c.net, { sign: true }), cls(c.net)], ["Share of book gross", pct(c.share)], ["Positions", String(c.count)]], "Click to see these positions")}/>`;
  });
  allCp.forEach((c) => {
    const v = cpTot[c], dim = (isDim("counterparty", c) || !v) ? "dim" : "";
    const info = COUNTERPARTIES.find((k) => k.name === c);
    nodes += `<g class="node ${dim}" data-node-cp="${esc(c)}" ${act(`counterparty|${c}`)} ${tip(c, [["Type", info?.type ?? "—"], ["Gross (shown)", money(v)], ["Products", String(M.cells.filter((x) => x.counterparty === c).length)]])}>
      <circle cx="${lx}" cy="${cpY[c]}" r="${rad(v || 0)}" fill="#fff" stroke="${INK}" stroke-width="1.6"/>
      <text x="${lx - rad(v || 0) - 6}" y="${cpY[c] + 4}" text-anchor="end" style="fill:${INK};font-weight:500">${esc(c.length > 20 ? c.slice(0, 19) + "…" : c)}</text></g>`;
  });
  E.PRODUCTS.forEach((p) => {
    const v = pTot[p], dim = (isDim("product", p) || !v) ? "dim" : "";
    nodes += `<g class="node ${dim}" data-node-p="${p}" ${act(`product|${p}`)} ${tip(E.PRODUCT_LABEL[p], [["Gross (shown)", money(v)], ["Counterparties", String(M.cells.filter((x) => x.product === p).length)]])}>
      <circle cx="${rx}" cy="${pY[p]}" r="${rad(v || 0)}" fill="${PCOL[p]}" stroke="#fff" stroke-width="2"/>
      <text x="${rx + rad(v || 0) + 6}" y="${pY[p] + 4}" style="fill:${INK};font-weight:600">${esc(p === "Future" ? "Futures" : p === "ETF" ? "ETFs" : p === "Basket" ? "Baskets" : "TRS")}</text></g>`;
  });
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Network of counterparties and products">
    <text x="${lx}" y="11" text-anchor="middle" style="font-size:10px;font-weight:600;letter-spacing:.1em">COUNTERPARTIES</text><text x="${rx}" y="11" text-anchor="middle" style="font-size:10px;font-weight:600;letter-spacing:.1em">PRODUCTS</text>
    <g id="edges">${edges}</g>${nodes}</svg>`;
}
// highlight a node's edges on hover
document.addEventListener("pointerover", (e) => {
  const n = /** @type {Element} */ (e.target).closest?.(".node, .edge"); const svg = document.querySelector("#c-net svg"); if (!svg) return;
  const edges = svg.querySelectorAll(".edge");
  if (!n) { edges.forEach((x) => x.setAttribute("stroke-opacity", ".42")); return; }
  const cp = n.getAttribute("data-node-cp") ?? (n.classList.contains("edge") ? n.getAttribute("data-cp") : null);
  const p = n.getAttribute("data-node-p") ?? (n.classList.contains("edge") ? n.getAttribute("data-p") : null);
  edges.forEach((x) => {
    const hit = n.classList.contains("edge") ? x === n : (cp && x.getAttribute("data-cp") === cp) || (p && x.getAttribute("data-p") === p);
    x.setAttribute("stroke-opacity", hit ? ".9" : ".1");
  });
});

/* ---------- heatmap ---------- */
function mix(a, b, t) {
  const h = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), A = h(a), B = h(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(",")})`;
}
function renderHeat() {
  const el = $("#c-heat"), rs = rows(null), M = E.exposureMatrix(rs);
  const allCp = E.groupBy(BOOK.map(E.positionMetrics), "counterparty").map((g) => g.key);
  const net = S.heat === "net";
  const maxN = Math.max(...M.cells.map((c) => Math.abs(c.net)), 1);
  const cell = (cp, p) => M.cells.find((c) => c.counterparty === cp && c.product === p);
  const head = `<thead><tr><th style="width:30%"></th>${E.PRODUCTS.map((p) => `<th ${act(`product|${p}`)} class="${isDim("product", p) ? "dim" : ""}" title="${esc(E.PRODUCT_LABEL[p])}"><span class="pdot" style="background:${PCOL[p]}"></span>${esc(p === "Future" ? "Futures" : p === "ETF" ? "ETFs" : p === "Basket" ? "Baskets" : "TRS")}</th>`).join("")}<th>Total</th></tr></thead>`;
  const body = allCp.map((cp) => {
    const tr = E.PRODUCTS.map((p) => {
      const c = cell(cp, p);
      if (!c) return `<td class="empty">·</td>`;
      const t = net ? Math.abs(c.net) / maxN : c.gross / M.max;
      const bg = net ? mix("#f3f2ec", c.net >= 0 ? LONG : SHORT, 0.15 + 0.85 * t) : mix("#f1efe6", "#1f3b2d", 0.12 + 0.88 * t);
      const dark = (net ? 0.15 + 0.85 * t : 0.12 + 0.88 * t) > 0.55;
      const sel = S.f.counterparty === cp && S.f.product === p ? " sel" : "";
      const conc = !net && c.share >= 0.1 ? " conc" : "";
      return `<td class="${conc}${sel}" style="background:${bg};color:${dark ? "#fff" : INK}" ${act(`counterparty|${cp}&product|${p}`)} ${tip(`${cp} · ${E.PRODUCT_LABEL[p]}`, [["Gross", money(c.gross)], ["Net", money(c.net, { sign: true }), cls(c.net)], ["Share of book gross", pct(c.share)], ["Positions", String(c.count)]].concat(c.share >= 0.1 ? [["Concentration", "≥10% of book", "down"]] : []))}>${esc(money(net ? c.net : c.gross, { sign: net, dp: 0 }))}<small>${pct(c.share, 0)}</small></td>`;
    }).join("");
    const tot = M.cells.filter((c) => c.counterparty === cp);
    const tg = tot.reduce((a, c) => a + (net ? c.net : c.gross), 0);
    return `<tr><th ${act(`counterparty|${cp}`)} class="${isDim("counterparty", cp) ? "dim" : ""}" title="${esc(cp)}">${esc(cp)}</th>${tr}<td class="tot">${tot.length ? esc(money(tg, { sign: net, dp: 0 })) : "—"}</td></tr>`;
  }).join("");
  el.innerHTML = `<table class="heat" aria-label="Exposure by counterparty and product">${head}<tbody>${body}</tbody></table>`;
  $("#l-heat").innerHTML = net
    ? `<span>Net short</span><span class="bar" style="background:linear-gradient(90deg,${SHORT},#f3f2ec,${LONG})"></span><span>Net long</span>`
    : `<span>Low</span><span class="bar" style="background:linear-gradient(90deg,#e6e3d6,#1f3b2d)"></span><span>High gross</span><span><span style="display:inline-block;width:12px;height:12px;border:1.5px solid var(--accent);border-radius:3px;vertical-align:-2px"></span> cell ≥ 10% of book gross (concentration)</span><span>Small figure = share of book gross</span>`;
}

/* ---------- drill-down detail ---------- */
const PRODUCT_NOTE = {
  ETF: "Cash ETF inventory, mostly from facilitating client flow and hedging. Risk: market delta, ETF premium/discount to NAV and creation/redemption costs.",
  Future: "Exchange-traded index futures cleared at CME. Margined daily, so counterparty risk is with the clearing house. Risk: delta, basis to fair value and roll.",
  TRS: "Bilateral total return swaps: the desk pays or receives the index return against a financing leg (SOFR + spread). Risk: delta (hedged elsewhere), financing spread, dividends and counterparty credit.",
  Basket: "Cash equity baskets used to hedge swaps and run client program trades. Risk: delta, tracking versus the index or swap it hedges, liquidity and borrow on shorts.",
};
function renderDetail() {
  const el = $("#c-detail"), rs = rows(null), t = E.sumUp(rs);
  const cpRisk = E.counterpartyRisk(BOOK.map(E.positionMetrics), COUNTERPARTIES);
  let head = "Book risk", body = "";
  if (S.f.counterparty) {
    const r = cpRisk.find((c) => c.key === S.f.counterparty), info = r?.info;
    head = S.f.counterparty;
    const credit = info?.kind === "Bilateral"
      ? [["Swap MTM (desk view)", money(r.mtm, { sign: true }), cls(r.mtm)], ["Collateral held", money(r.collateral)], ["Current credit exposure", money(r.credit), r.credit > 0 ? "down" : ""]]
      : [["Credit exposure", info?.kind === "Cleared" ? "Cleared · margined daily" : "Cash securities · settled"]];
    body = `<dl class="kv">${[["Type", info?.type ?? "—"], ["Relationship", info?.kind ?? "—"], ["Rating", info?.rating ?? "—"], ["Gross (all products)", money(r?.gross ?? 0)], ["Net", money(r?.net ?? 0, { sign: true }), cls(r?.net ?? 0)], ["β-adj delta", money(r?.betaDelta ?? 0, { sign: true })], ["Unrealised P&L", money(r?.pnl ?? 0, { sign: true }), cls(r?.pnl ?? 0)], ...credit].map(([k, v, c]) => `<dt>${esc(k)}</dt><dd class="${c || ""}">${esc(v)}</dd>`).join("")}</dl>
      <p class="explain">Credit exposure = max(swap MTM owed to the desk − collateral held, 0). It counts bilateral swaps only: futures clear through CME and ETFs/baskets are settled securities.</p>`;
  } else if (S.f.product) {
    head = E.PRODUCT_LABEL[S.f.product];
    body = `<p class="explain">${esc(PRODUCT_NOTE[S.f.product])}</p><dl class="kv">${[["Gross", money(t.gross)], ["Net", money(t.net, { sign: true }), cls(t.net)], ["Long / short", `${money(t.long)} / ${money(t.short)}`], ["β-adj delta", money(t.betaDelta, { sign: true })], ["Price P&L", money(t.pricePnl, { sign: true }), cls(t.pricePnl)], ["Carry (financing + dividends)", money(t.carry, { sign: true }), cls(t.carry)], ["Positions", String(t.count)]].map(([k, v, c]) => `<dt>${esc(k)}</dt><dd class="${c || ""}">${esc(v)}</dd>`).join("")}</dl>`;
  } else {
    const bil = cpRisk.filter((c) => c.info.kind === "Bilateral");
    body = `<p class="explain">Click a product, counterparty, sector, region, network line or heatmap cell to drill into its positions and risk.</p>
      <dl class="kv"><dt>Bilateral swap counterparties</dt><dd>${bil.length}</dd><dt>Total credit exposure (after collateral)</dt><dd class="${bil.some((c) => c.credit > 0) ? "down" : ""}">${esc(money(bil.reduce((a, c) => a + c.credit, 0)))}</dd><dt>Collateral held</dt><dd>${esc(money(bil.reduce((a, c) => a + c.collateral, 0)))}</dd></dl>`;
  }
  const sh = S.shock / 100, shockV = E.shockPnl(rs, sh);
  el.innerHTML = `<header><h2>${esc(head)}<small>${S.f.counterparty || S.f.product ? "drill-down" : "summary"}</small></h2></header>${body}
    <div class="shock"><div class="row"><label for="shock" class="muted" style="font-size:var(--t-sm)">S&amp;P 500 shock</label><b class="num" id="shock-v">${sh >= 0 ? "+" : ""}${S.shock}%</b></div>
    <input type="range" id="shock" min="-20" max="20" step="1" value="${S.shock}" aria-describedby="shock-out">
    <div class="row"><span class="muted" style="font-size:var(--t-sm)">Estimated P&amp;L (${rs.length} positions shown)</span><b class="num ${cls(shockV)}" id="shock-out">${esc(money(shockV, { sign: true }))}</b></div>
    <span class="muted" style="font-size:var(--t-xs)">Linear β × move. Ignores basis, financing and correlation breaks.</span></div>`;
}
document.addEventListener("input", (e) => {
  const t = /** @type {HTMLInputElement} */ (e.target);
  if (t.id !== "shock") return;
  S.shock = Number(t.value); const v = E.shockPnl(rows(null), S.shock / 100);
  $("#shock-v").textContent = `${S.shock >= 0 ? "+" : ""}${S.shock}%`;
  const o = $("#shock-out"); o.textContent = money(v, { sign: true }); o.className = `num ${cls(v)}`;
});

/* ---------- positions table ---------- */
const COLS = [
  ["name", "Position", false], ["product", "Product", false], ["counterparty", "Counterparty", false], ["side", "Side", false],
  ["gross", "Gross", true], ["mv", "Net exposure", true], ["beta", "β", true], ["betaDelta", "β-adj delta", true], ["pricePnl", "Price P&L", true], ["carry", "Carry", true], ["pnl", "Total P&L", true],
];
function renderPositions() {
  const rs = rows(null); const [k, dir] = S.sort;
  rs.sort((a, b) => (typeof a[k] === "number" ? (a[k] - b[k]) : String(a[k]).localeCompare(String(b[k]))) * dir);
  $("#pos-count").textContent = `${rs.length} shown`;
  const t = E.sumUp(rs);
  const head = `<tr>${COLS.map(([key, label, r]) => `<th class="${r ? "r" : ""}" data-sort="${key}" aria-sort="${k === key ? (dir > 0 ? "ascending" : "descending") : "none"}">${esc(label)}${k === key ? (dir > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr>`;
  const body = rs.map((r) => {
    const p = BOOK.find((x) => x.id === r.id);
    const main = `<tr class="row" data-open="${r.id}" tabindex="0" aria-expanded="${S.open === r.id}">
      <td>${esc(r.name)}</td><td><span class="pdot" style="background:${PCOL[r.product]}"></span>${esc(r.product === "Future" ? "Future" : r.product)}</td><td>${esc(r.counterparty)}</td>
      <td class="${r.side === "Long" ? "side-l" : "side-s"}">${r.side}</td><td class="r">${esc(money(r.gross))}</td><td class="r ${cls(r.mv)}">${esc(money(r.mv, { sign: true }))}</td>
      <td class="r">${r.beta.toFixed(2)}</td><td class="r">${esc(money(r.betaDelta, { sign: true }))}</td><td class="r ${cls(r.pricePnl)}">${esc(money(r.pricePnl, { sign: true }))}</td>
      <td class="r ${cls(r.carry)}">${r.carry ? esc(money(r.carry, { sign: true })) : "—"}</td><td class="r ${cls(r.pnl)}"><b>${esc(money(r.pnl, { sign: true }))}</b></td></tr>`;
    if (S.open !== r.id || !p) return main;
    let det;
    if (p.product === "TRS") {
      const L = E.trsLegs(p);
      det = `<div class="legs"><div><span>Notional</span><span>${esc(money(p.notional))}</span></div><div><span>Reference</span><span>${p.entry} → ${p.mark}</span></div>
        <div><span>Equity leg</span><span class="${cls(L.equity)}">${esc(money(L.equity, { sign: true }))}</span></div><div><span>Dividends</span><span class="${cls(L.dividends)}">${esc(money(L.dividends, { sign: true }))}</span></div>
        <div><span>Financing (${p.rate}% ${p.spreadBps >= 0 ? "+" : "−"} ${Math.abs(p.spreadBps)}bp, ${p.days}d)</span><span class="${cls(L.financing)}">${esc(money(L.financing, { sign: true }))}</span></div>
        <div><span>Hedge: ES contracts for β-Δ</span><span>${E.hedgeContracts(-r.betaDelta, 1, ES_PRICE, 50).toFixed(0)}</span></div></div>
        <p class="explain">Desk is ${p.side.toLowerCase()} the swap, so the client is ${p.side === "Long" ? "short" : "long"}. Long side receives the equity leg and dividends and pays the financing leg; ACT/360 financing on fixed notional.</p>`;
    } else if (p.product === "Future") {
      det = `<div class="legs"><div><span>Contracts × multiplier</span><span>${p.qty} × $${p.multiplier}</span></div><div><span>Entry → mark</span><span>${p.entry} → ${p.mark}</span></div><div><span>Notional</span><span>${esc(money(r.gross))}</span></div><div><span>$ per index point</span><span>${esc(money((p.qty ?? 0) * (p.multiplier ?? 0), { dp: 1 }))}</span></div></div>`;
    } else if (p.product === "ETF") {
      det = `<div class="legs"><div><span>Shares</span><span>${(p.qty ?? 0).toLocaleString("en-US")}</span></div><div><span>Entry → mark</span><span>$${p.entry} → $${p.mark}</span></div><div><span>Underlying</span><span>${esc(p.underlying)}</span></div><div><span>ES contracts for β-Δ</span><span>${E.hedgeContracts(-r.betaDelta, 1, ES_PRICE, 50).toFixed(1)}</span></div></div>`;
    } else {
      det = `<div class="legs"><div><span>Notional at entry</span><span>${esc(money(p.notional))}</span></div><div><span>Basket level</span><span>${p.entry} → ${p.mark}</span></div><div><span>Sector / region</span><span>${esc(p.sector)} · ${esc(p.region)}</span></div><div><span>ES contracts for β-Δ</span><span>${E.hedgeContracts(-r.betaDelta, 1, ES_PRICE, 50).toFixed(1)}</span></div></div>`;
    }
    return main + `<tr class="detail"><td colspan="${COLS.length}">${det}</td></tr>`;
  }).join("");
  const foot = `<tr><td colspan="4">Total</td><td class="r">${esc(money(t.gross))}</td><td class="r ${cls(t.net)}">${esc(money(t.net, { sign: true }))}</td><td></td><td class="r">${esc(money(t.betaDelta, { sign: true }))}</td><td class="r ${cls(t.pricePnl)}">${esc(money(t.pricePnl, { sign: true }))}</td><td class="r ${cls(t.carry)}">${esc(money(t.carry, { sign: true }))}</td><td class="r ${cls(t.pnl)}">${esc(money(t.pnl, { sign: true }))}</td></tr>`;
  $("#c-pos").innerHTML = rs.length ? `<table class="pos"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table>` : `<p class="explain">No positions match this drill-down.</p>`;
}

/* ---------- render + events ---------- */
function syncSegs() {
  document.querySelectorAll("[data-seg]").forEach((g) => g.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(S[g.getAttribute("data-seg")] === b.dataset.v))));
}
function renderAll() {
  TIPS.clear(); hideTip(); syncSegs();
  renderFilters(); renderKpis(); renderProduct(); renderDonuts(); renderPnl(); renderCp(); renderNetwork(); renderHeat(); renderDetail(); renderPositions();
}
function applyFilter(spec) {
  const pairs = spec.split("&").map((s) => s.split("|"));
  const same = pairs.every(([d, v]) => S.f[d] === v);
  pairs.forEach(([d, v]) => { S.f[d] = same ? null : v; });
  S.open = null; renderAll();
}
document.addEventListener("click", (e) => {
  const t = /** @type {HTMLElement} */ (e.target);
  const seg = t.closest("[data-seg] button");
  if (seg) { S[seg.closest("[data-seg]").getAttribute("data-seg")] = seg.dataset.v; renderAll(); return; }
  const clr = t.closest("[data-clear]");
  if (clr) { const d = clr.getAttribute("data-clear"); if (d === "all") DIMS.forEach((k) => (S.f[k] = null)); else S.f[d] = null; renderAll(); return; }
  const srt = t.closest("[data-sort]");
  if (srt) { const k = srt.getAttribute("data-sort"); S.sort = [k, S.sort[0] === k ? -S.sort[1] : (["name", "product", "counterparty", "side"].includes(k) ? 1 : -1)]; renderPositions(); return; }
  const op = t.closest("[data-open]");
  if (op) { const id = op.getAttribute("data-open"); S.open = S.open === id ? null : id; renderPositions(); return; }
  const f = t.closest("[data-f]");
  if (f) applyFilter(f.getAttribute("data-f"));
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Enter" && e.key !== " ") return;
  const t = /** @type {HTMLElement} */ (e.target);
  if (t.matches("[data-f], [data-open]")) { e.preventDefault(); t.dispatchEvent(new MouseEvent("click", { bubbles: true })); }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && DIMS.some((d) => S.f[d])) { DIMS.forEach((k) => (S.f[k] = null)); renderAll(); } });
let rz = 0; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(renderAll, 120); });

$("#asof").textContent = `Simulated book marked to ${fmtDate(AS_OF, true)}`;
renderAll();
