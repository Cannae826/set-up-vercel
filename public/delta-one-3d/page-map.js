// @ts-check
/* Global Exposure Map: simulated Delta One exposure by geography (D3 SVG map, no paid services, no AI calls).
 * Uses the existing scenario rows and calculations; geography comes from the simulation assumptions in sim-data.js. */
import { $, ALL, CAT_COL, CAT_OF, E, PCOL, S, UND_COL, cls, esc, minibars, money, pct, save, short, showTip, hideTip, stress } from "/delta-one-3d/common.js";
import { CLIENT_DOMICILE, COUNTERPARTY_DOMICILE, GEO_PLACES, MARKET_GEO } from "/delta-one-3d/sim-data.js";

export const GEO = { client: CLIENT_DOMICILE, counterparty: COUNTERPARTY_DOMICILE, market: MARKET_GEO };
const C = { bg: "#0b1118", land: "#1c3033", border: "#30434a", text: "#dce5e8", teal: "#2fb5a5", amber: "#ffa028", red: "#d0605a", blue: "#7f97ad" };
const METRICS = {
  gross: { label: "Gross notional", color: C.teal, unit: "USD" },
  net: { label: "Net exposure (desk side)", color: C.teal, unit: "USD", diverging: true },
  clients: { label: "Client count", color: C.blue, unit: "clients" },
  concentration: { label: "Concentration (share of gross)", color: C.amber, unit: "%" },
  credit: { label: "Stressed credit exposure", color: C.red, unit: "USD", only: "counterparty" },
};
const REGIONS = {
  global: { label: "Global", box: [[-170, -58], [180, 83]] },
  na: { label: "North America", box: [[-168, 12], [-50, 72]] },
  eu: { label: "Europe", box: [[-25, 34], [45, 71]] },
  apac: { label: "Asia Pacific", box: [[65, -47], [180, 55]] },
  latam: { label: "Latin America", box: [[-118, -56], [-32, 30]] },
  mea: { label: "Middle East & Africa", box: [[-20, -36], [65, 42]] },
};

let d3 = null, WORLD = null;
async function loadLibs() {
  if (!d3) {
    // @ts-ignore
    if (!window.d3) await new Promise((ok, fail) => { const s = document.createElement("script"); s.src = "/delta-one-3d/vendor/d3.min.js"; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
    // @ts-ignore
    d3 = window.d3;
  }
  if (!WORLD) {
    WORLD = await (await fetch("/delta-one-3d/world.geo.json")).json();
    // D3 expects clockwise outer rings; this dataset uses the opposite convention for some countries, which would
    // make them cover the whole globe. Reverse any feature whose area is more than a hemisphere.
    for (const f of WORLD.features) {
      if (d3.geoArea(f) > 2 * Math.PI) {
        const g = f.geometry;
        if (g.type === "Polygon") g.coordinates.forEach((r) => r.reverse());
        else if (g.type === "MultiPolygon") g.coordinates.forEach((poly) => poly.forEach((r) => r.reverse()));
      }
    }
  }
}

const NAMES = {};
const nameOf = (code) => GEO_PLACES[code]?.name ?? NAMES[code] ?? code;
function regionOf(code) {
  if (GEO_PLACES[code]) return GEO_PLACES[code].region;
  const f = WORLD?.features.find((x) => x.id === code); if (!f || !d3) return "—";
  const [lon, lat] = d3.geoCentroid(f);
  for (const k of ["na", "latam", "eu", "mea", "apac"]) { const [[a, b], [c, d]] = REGIONS[k].box; if (lon >= a && lon <= c && lat >= b && lat <= d) return REGIONS[k].label; }
  return "Other";
}

/** Rows in the current product filter. */
const rowsNow = () => (S.geoProd && S.geoProd !== "all" ? ALL.filter((r) => r.product === S.geoProd) : ALL);
/** Values per geographic code for the selected dimension and metric. */
function values() {
  const dim = S.geoDim, metric = S.geoMetric, rs = rowsNow();
  const agg = E.geoAggregate(rs, dim, GEO), out = new Map();
  if (metric === "credit") {
    for (const c of stress(rs)) { const g = GEO.counterparty[c.key]; if (g && c.info.kind === "Bilateral") out.set(g, (out.get(g) || 0) + c.exposure); }
    return { out, agg };
  }
  for (const a of agg) out.set(a.code, metric === "gross" ? a.gross : metric === "net" ? a.net : metric === "clients" ? a.clients : a.share);
  return { out, agg };
}
function fmt(v, metric) { return metric === "clients" ? `${v} client${v === 1 ? "" : "s"}` : metric === "concentration" ? pct(v) : money(v, { sign: metric === "net" }); }
function colorFor(v, max, metric) {
  if (v == null || !max) return C.land;
  const m = METRICS[metric], t = Math.min(1, Math.sqrt(Math.abs(v) / max));
  if (m.diverging) return d3.interpolateRgb(C.land, v >= 0 ? C.teal : C.red)(0.18 + 0.82 * t);
  return d3.interpolateRgb(C.land, m.color)(0.18 + 0.82 * t);
}

let svg = null, gMap = null, zoom = null, path = null, W = 0, H = 0;
export async function mountMap(root) {
  root.innerHTML = `
    <div class="mapbar">
      <div class="seg" role="group" aria-label="Geography" data-geo="geoDim">${Object.entries(E.GEO_DIMS).map(([k, l]) => `<button type="button" data-v="${k}">${esc(l)}</button>`).join("")}</div>
      <div class="seg" role="group" aria-label="Layer" data-geo="geoMetric">${Object.entries(METRICS).map(([k, m]) => `<button type="button" data-v="${k}">${esc(m.label.split(" (")[0])}</button>`).join("")}</div>
      <div class="seg" role="group" aria-label="Product" data-geo="geoProd"><button type="button" data-v="all">All products</button>${E.PRODUCTS.map((p) => `<button type="button" data-v="${p}">${esc(p === "Future" ? "Futures" : p === "Basket" ? "Baskets" : p)}</button>`).join("")}</div>
    </div>
    <div class="mapwrap">
      <section class="card mapcard">
        <div class="maptools"><div class="seg" role="group" aria-label="Region" id="geo-regions">${Object.entries(REGIONS).map(([k, r]) => `<button type="button" data-region="${k}">${esc(r.label)}</button>`).join("")}</div></div>
        <div class="mapstage" id="geo-stage"><p class="explain" style="padding:16px">Loading map…</p>
          <div class="zoom"><button type="button" data-gz="in" aria-label="Zoom in">+</button><button type="button" data-gz="out" aria-label="Zoom out">−</button><button type="button" data-gz="reset" aria-label="Reset to world" title="Reset to world" style="font-size:12px">⟲</button></div></div>
        <div class="stagefoot"><div class="legend" id="geo-legend"></div></div>
      </section>
      <aside class="card geopanel" id="geo-panel" aria-live="polite"></aside>
    </div>`;
  root.addEventListener("click", onClick);
  syncSegs();
  try { await loadLibs(); } catch { $("#geo-stage").innerHTML = `<p class="explain" style="padding:16px">The map could not be loaded.</p>`; return; }
  for (const f of WORLD.features) NAMES[f.id] = f.properties.name;
  draw(); panel();
}

function draw() {
  const stage = $("#geo-stage"); if (!stage) return;
  const zoomBtns = stage.querySelector(".zoom");
  W = Math.max(300, stage.clientWidth); H = Math.max(260, Math.round(W * 0.52));
  stage.querySelectorAll("svg, p").forEach((n) => n.remove());
  const proj = d3.geoNaturalEarth1().fitExtent([[6, 6], [W - 6, H - 6]], { type: "Sphere" });
  path = d3.geoPath(proj);
  svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", "World map of simulated Delta One exposure").style("display", "block").style("width", "100%").style("height", "auto").style("background", C.bg);
  gMap = svg.append("g");
  gMap.append("path").attr("d", path({ type: "Sphere" })).attr("fill", "#0e1820");
  gMap.append("g").attr("class", "countries").selectAll("path").data(WORLD.features).join("path").attr("d", path).attr("data-code", (d) => d.id)
    .attr("stroke", C.border).attr("stroke-width", 0.5).attr("vector-effect", "non-scaling-stroke").style("cursor", "pointer");
  gMap.append("g").attr("class", "markers");
  stage.insertBefore(svg.node(), zoomBtns);
  zoom = d3.zoom().scaleExtent([1, 14]).translateExtent([[-W * 0.5, -H * 0.5], [W * 1.5, H * 1.5]]).on("zoom", (e) => { gMap.attr("transform", e.transform); gMap.selectAll(".markers circle").attr("r", (d) => d.r / Math.sqrt(e.transform.k)); });
  svg.call(zoom);
  svg.on("pointermove", (e) => { const code = e.target.getAttribute?.("data-code"); if (code) hover(code, e); else hideTip(); });
  svg.on("pointerleave", hideTip);
  svg.on("click", (e) => { const code = e.target.getAttribute?.("data-code"); S.geoSel = code && code !== S.geoSel ? code : code ? null : S.geoSel; save(); paint(); panel(); });
  paint();
  if (S.geoRegion && S.geoRegion !== "global") goRegion(S.geoRegion, false);
}

/** Recolour countries and redraw markers for the current layer (no relayout). */
function paint() {
  if (!gMap) return;
  const metric = METRICS[S.geoMetric]?.only && METRICS[S.geoMetric].only !== S.geoDim ? "gross" : S.geoMetric;
  const { out } = values(), max = Math.max(0, ...[...out.values()].map(Math.abs));
  gMap.selectAll(".countries path").attr("fill", (d) => colorFor(out.get(d.id), max, metric))
    .attr("stroke", (d) => (d.id === S.geoSel ? "#ffffff" : C.border)).attr("stroke-width", (d) => (d.id === S.geoSel ? 1.6 : 0.5))
    .each(function (d) { if (d.id === S.geoSel) this.parentNode.appendChild(this); });
  const proj = path.projection(), k = d3.zoomTransform(svg.node()).k;
  const marks = [...out].filter(([code]) => GEO_PLACES[code]).map(([code, v]) => {
    const [x, y] = proj(GEO_PLACES[code].at); return { code, v, x, y, r: 5 + 16 * Math.sqrt(Math.abs(v) / (max || 1)), multi: GEO_PLACES[code].multi };
  });
  gMap.select(".markers").selectAll("circle").data(marks, (d) => d.code).join("circle")
    .attr("cx", (d) => d.x).attr("cy", (d) => d.y).attr("r", (d) => d.r / Math.sqrt(k)).attr("data-code", (d) => d.code)
    .attr("fill", (d) => colorFor(d.v, max, metric)).attr("fill-opacity", 0.85)
    .attr("stroke", (d) => (d.code === S.geoSel ? "#fff" : d.multi ? C.text : C.border)).attr("stroke-dasharray", (d) => (d.multi ? "3 2" : null))
    .attr("stroke-width", 1.2).attr("vector-effect", "non-scaling-stroke").style("cursor", "pointer");
  const m = METRICS[metric];
  $("#geo-legend").innerHTML = `<span><b>${esc(m.label)}</b> · ${esc(E.GEO_DIMS[S.geoDim])}${S.geoProd !== "all" ? ` · ${esc(E.PRODUCT_LABEL[S.geoProd])}` : ""}</span>
    <span class="ramp"><span>${m.diverging ? "Short" : "Low"}</span><span class="bar" style="background:linear-gradient(90deg,${m.diverging ? `${C.red},${C.land},${C.teal}` : `${C.land},${m.color}`})"></span><span>${m.diverging ? "Long" : `High (max ${esc(fmt(max, metric))})`}</span></span>
    <span><i style="background:transparent;border:1.5px dashed ${C.text}"></i>Multi-country benchmark (not split by country)</span><span>Grey = no simulated exposure</span>
    ${METRICS[S.geoMetric]?.only && METRICS[S.geoMetric].only !== S.geoDim ? `<span class="warn">Credit exposure applies to counterparty domicile only — showing gross.</span>` : ""}`;
}

function hover(code, e) {
  const metric = METRICS[S.geoMetric]?.only && METRICS[S.geoMetric].only !== S.geoDim ? "gross" : S.geoMetric;
  const { out } = values(), v = out.get(code);
  showTip(`<span class="k" style="color:${C.teal}">${esc(E.GEO_DIMS[S.geoDim])}</span><b>${esc(nameOf(code))}</b>${v == null ? `<div class="r"><span>No simulated exposure data</span></div>` : `<div class="r"><span>${esc(METRICS[metric].label)}</span><span>${esc(fmt(v, metric))}</span></div>`}<div class="hint">Click for details</div>`, e.clientX, e.clientY);
}

function goRegion(key, animate = true) {
  S.geoRegion = key; save(); syncSegs();
  if (!svg) return;
  if (key === "global") { svg.transition().duration(animate ? 600 : 0).call(zoom.transform, d3.zoomIdentity); return; }
  const [[a, b], [c, d]] = REGIONS[key].box, proj = path.projection();
  const pts = [[a, b], [c, b], [a, d], [c, d], [(a + c) / 2, b], [(a + c) / 2, d]].map((p) => proj(p));
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = Math.min(14, 0.92 / Math.max((x1 - x0) / W, (y1 - y0) / H));
  const t = d3.zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  svg.transition().duration(animate ? 700 : 0).call(zoom.transform, t);
}

function panel() {
  const el = $("#geo-panel"); if (!el) return;
  const code = S.geoSel;
  if (!code) {
    const { agg } = values();
    el.innerHTML = `<div class="dh"><span class="type" style="color:${C.teal}">Global exposure</span><span class="name">${esc(E.GEO_DIMS[S.geoDim])}</span><span class="sub">Simulated data · geography is a simulation assumption</span></div>
      <p class="explain">Click a country or a dashed marker to see its exposure. Use the region buttons or drag and scroll to explore.</p>
      <div class="sec">Largest by gross</div>${minibars(agg.slice(0, 8).map((a) => ({ k: nameOf(a.code), v: a.gross, c: GEO_PLACES[a.code]?.multi ? C.text : C.teal, tip: `data-geocode="${a.code}"` })))}
      <p class="explain">Underlying market, client domicile and counterparty domicile are separate views: a US client trading Japanese futures counts as Japan under underlying market and as the US under client domicile.</p>`;
    return;
  }
  const rs = rowsNow(), dims = Object.keys(E.GEO_DIMS);
  const by = Object.fromEntries(dims.map((d) => [d, rs.filter((r) => E.geoOf(r, d, GEO) === code)]));
  const cur = by[S.geoDim], t = E.sumUp(cur), dimTotal = rs.filter((r) => E.geoOf(r, S.geoDim, GEO)).reduce((a, r) => a + r.gross, 0);
  const head = `<div class="dh"><span class="type" style="color:${C.teal}">${esc(regionOf(code))}</span><span class="name">${esc(nameOf(code))}</span><span class="sub">${esc(E.GEO_DIMS[S.geoDim])} · simulated</span></div>
    <div class="actions"><button type="button" class="tbtn" data-geoclear>Clear selection</button><button type="button" class="tbtn" data-geotab="network">Show in Relationship Network</button></div>`;
  const other = `<div class="sec">Other views of ${esc(nameOf(code))}</div>${dims.map((d) => `<div class="mb" style="cursor:pointer" data-geodim="${d}"><span>${esc(E.GEO_DIMS[d])}${d === S.geoDim ? " (shown)" : ""}</span><b>${by[d].length ? esc(money(E.sumUp(by[d]).gross)) : "—"}</b></div>`).join("")}`;
  if (!cur.length) {
    el.innerHTML = `${head}<p class="explain">No simulated exposure data available for this country${by.market.length || by.client.length || by.counterparty.length ? " in this view" : ""}.</p>${GEO_PLACES[code]?.multi ? `<p class="explain">Multi-country benchmark: exposure is not allocated to individual countries.</p>` : ""}<div class="minibars">${other}</div>`;
    return;
  }
  const st = stress(cur).filter((c) => c.info.kind === "Bilateral");
  const clients = new Set(cur.filter((r) => r.client).map((r) => r.client));
  el.innerHTML = `${head}${GEO_PLACES[code]?.multi ? `<p class="explain">Multi-country benchmark: shown as one bucket, not split into countries.</p>` : ""}
    <dl class="kv"><dt>Clients</dt><dd>${clients.size}</dd><dt>Gross notional</dt><dd>${esc(money(t.gross))}</dd><dt>Net exposure (desk side)</dt><dd class="${cls(t.net)}">${esc(money(t.net, { sign: true }))}</dd>
      <dt>β-adj delta</dt><dd>${esc(money(t.betaDelta, { sign: true }))}</dd><dt>Unrealised P&amp;L</dt><dd class="${cls(t.pnl)}">${esc(money(t.pnl, { sign: true }))}</dd>
      <dt>Share of ${esc(E.GEO_DIMS[S.geoDim].toLowerCase())} gross</dt><dd>${pct(dimTotal ? t.gross / dimTotal : 0)}</dd><dt>1-day VaR 99% (β only)</dt><dd>${esc(money(E.betaVaR(cur, S.vol / 100)))}</dd>
      ${st.length ? `<dt>Stressed credit exposure</dt><dd class="${st.some((c) => c.exposure > 0) ? "down" : ""}">${esc(money(st.reduce((a, c) => a + c.exposure, 0)))}</dd>` : ""}</dl>
    <div class="sec">Products</div>${minibars(E.groupBy(cur, "product", E.PRODUCTS).map((g) => ({ k: E.PRODUCT_LABEL[g.key], v: g.gross, c: PCOL[g.key], dot: PCOL[g.key], sq: true })))}
    <div class="sec">Benchmarks</div>${minibars(E.groupBy(cur, "underlying").slice(0, 6).map((g) => ({ k: g.key, v: g.gross, c: UND_COL })))}
    ${clients.size ? `<div class="sec">Clients</div>${minibars(E.groupBy(cur.filter((r) => r.client), "client").slice(0, 6).map((g) => ({ k: g.key, v: g.gross, c: CAT_COL[CAT_OF[g.key]], dot: CAT_COL[CAT_OF[g.key]] })))}` : ""}
    <div class="sec">Counterparties</div>${minibars(stress(cur).slice(0, 6).map((c) => ({ k: short(c.key, 30), v: c.gross, c: C.blue, fmt: (v) => `${money(v, { dp: 1 })}${c.info.kind === "Bilateral" && c.exposure > 0 ? ` · cr ${money(c.exposure, { dp: 1 })}` : ""}` })))}
    <div class="minibars">${other}</div>`;
}

function syncSegs() {
  document.querySelectorAll("[data-geo]").forEach((g) => g.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(S[g.getAttribute("data-geo")] === b.dataset.v))));
  document.querySelectorAll("#geo-regions button").forEach((b) => b.setAttribute("aria-pressed", String((S.geoRegion || "global") === b.dataset.region)));
  document.querySelectorAll("[data-geo='geoMetric'] button[data-v='credit']").forEach((b) => { b.toggleAttribute("disabled", S.geoDim !== "counterparty"); b.title = S.geoDim !== "counterparty" ? "Counterparty domicile only" : ""; });
}
function onClick(e) {
  const t = /** @type {HTMLElement} */ (e.target);
  const seg = t.closest("[data-geo] button");
  if (seg) { S[seg.closest("[data-geo]").getAttribute("data-geo")] = seg.dataset.v; if (S.geoDim !== "counterparty" && S.geoMetric === "credit") S.geoMetric = "gross"; save(); syncSegs(); paint(); panel(); return; }
  const r = t.closest("[data-region]"); if (r) { goRegion(r.getAttribute("data-region")); return; }
  const z = t.closest("[data-gz]");
  if (z && svg) { const k = z.getAttribute("data-gz"); if (k === "reset") goRegion("global"); else svg.transition().duration(300).call(zoom.scaleBy, k === "in" ? 1.6 : 1 / 1.6); return; }
  const gc = t.closest("[data-geocode]"); if (gc) { S.geoSel = gc.getAttribute("data-geocode"); save(); paint(); panel(); return; }
  const gd = t.closest("[data-geodim]"); if (gd) { S.geoDim = gd.getAttribute("data-geodim"); if (S.geoDim !== "counterparty" && S.geoMetric === "credit") S.geoMetric = "gross"; save(); syncSegs(); paint(); panel(); return; }
  if (t.closest("[data-geoclear]")) { S.geoSel = null; save(); paint(); panel(); }
}

export function updateMap() { if (gMap) { syncSegs(); paint(); panel(); } }
let rz = 0;
export function resizeMap() { clearTimeout(rz); rz = setTimeout(() => { if (gMap && d3) { const sel = S.geoRegion; draw(); if (sel) goRegion(sel, false); } }, 150); }
export const geoRows = () => (S.geoSel ? ALL.filter((r) => E.geoOf(r, S.geoDim, GEO) === S.geoSel) : null);
void cls; void hideTip;
