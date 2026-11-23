// @ts-check
/* Global 3D Earth: a rotatable orthographic globe (D3 + SVG, no WebGL, no paid services, no AI calls) showing
 * simulated Delta One exposure by geography. Figures come from the existing scenario rows and calculations;
 * geography comes from the labelled simulation assumptions in sim-data.js. */
import { $, ALL, CAT_COL, CAT_OF, CAT_SHORT, E, PCOL, S, UND_COL, cls, esc, hideTip, minibars, money, pct, save, short, showTip, stress } from "/delta-one-3d/common.js";
import { ASIA_SUBREGIONS, CLIENT_DOMICILE, COUNTERPARTY_DOMICILE, GEO_PLACES, MARKET_GEO, MSCI_CLASS, SMALL_PLACES } from "/delta-one-3d/sim-data.js";

export const GEO = { client: CLIENT_DOMICILE, counterparty: COUNTERPARTY_DOMICILE, market: MARKET_GEO };
const C = { ocean0: "#14263a", ocean1: "#08111c", land: "#2a3b36", landData: "#33504a", border: "#4a5d63", text: "#dce5e8", teal: "#36c2b0", amber: "#ffa028", red: "#e0675f", blue: "#8aa4bb" };
const METRICS = {
  gross: { label: "Gross notional", color: C.teal },
  net: { label: "Net exposure (desk side)", color: C.teal, diverging: true },
  clients: { label: "Client count", color: C.blue },
  concentration: { label: "Concentration (share of gross)", color: C.amber },
  credit: { label: "Stressed credit exposure", color: C.red, only: "counterparty" },
};
/* view = [lon, lat] to face the viewer, k = zoom (1 = whole globe) */
const VIEWS3D = {
  global: { label: "Global", at: [-10, 20], k: 1 }, americas: { label: "Americas", at: [-80, 12], k: 1.25 }, europe: { label: "Europe", at: [15, 50], k: 2.3 },
  asia: { label: "All Asia", at: [88, 32], k: 1.45 }, mea: { label: "Middle East & Africa", at: [30, 8], k: 1.4 },
};
const ASIA_VIEWS = { "East Asia": { at: [118, 36], k: 2.6 }, "Southeast Asia": { at: [110, 6], k: 2.6 }, "South Asia": { at: [78, 22], k: 2.8 }, "Central Asia": { at: [65, 44], k: 3 }, "West Asia": { at: [46, 28], k: 2.8 } };
const ASIA = new Set(Object.values(ASIA_SUBREGIONS).flat());
const subregionOf = (code) => Object.entries(ASIA_SUBREGIONS).find(([, l]) => l.includes(code))?.[0] ?? null;
const msciOf = (code) => Object.entries(MSCI_CLASS).find(([, l]) => l.includes(code))?.[0] ?? "Unclassified";
const REDUCED = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

let d3 = null, WORLD = null;
const NAMES = {}, CENTER = {};
export async function ensureGeo() {
  if (!d3) {
    // @ts-ignore
    if (!window.d3) await new Promise((ok, fail) => { const s = document.createElement("script"); s.src = "/delta-one-3d/vendor/d3.min.js"; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
    // @ts-ignore
    d3 = window.d3;
  }
  if (!WORLD) {
    WORLD = await (await fetch("/delta-one-3d/world.geo.json")).json();
    for (const f of WORLD.features) {
      // D3 expects clockwise outer rings; reverse any feature that would otherwise cover the whole globe.
      if (d3.geoArea(f) > 2 * Math.PI) { const g = f.geometry; (g.type === "Polygon" ? [g.coordinates] : g.coordinates).forEach((p) => p.forEach((r) => r.reverse())); }
      NAMES[f.id] = f.properties.name; CENTER[f.id] = d3.geoCentroid(f);
    }
    Object.assign(CENTER, { USA: [-98, 39], CAN: [-100, 57], NOR: [9, 61], FRA: [2.5, 46.5], RUS: [95, 62] });
  }
}
const nameOf = (code) => GEO_PLACES[code]?.name ?? SMALL_PLACES[code]?.name ?? NAMES[code] ?? code;
const pointOf = (code) => GEO_PLACES[code]?.at ?? SMALL_PLACES[code]?.at ?? CENTER[code] ?? null;
export function regionOf(code) {
  if (GEO_PLACES[code]?.multi) return "Multi-region";
  if (ASIA.has(code)) return "Asia";
  if (code === "RUS") return "Europe";
  const p = pointOf(code); if (!p) return "Other";
  const [lon, lat] = p;
  if (lon < -25) return "Americas";
  if (lat > 35 && lon < 45) return "Europe";
  if (lon > 110 && lat < -8) return "Oceania";
  return "Middle East & Africa";
}

const rowsNow = () => (S.geoProd && S.geoProd !== "all" ? ALL.filter((r) => r.product === S.geoProd) : ALL);
const metricNow = () => (METRICS[S.geoMetric]?.only && METRICS[S.geoMetric].only !== S.geoDim ? "gross" : S.geoMetric);
function values() {
  const rs = rowsNow(), out = new Map(), agg = E.geoAggregate(rs, S.geoDim, GEO), m = metricNow();
  if (m === "credit") { for (const c of stress(rs)) { const g = GEO.counterparty[c.key]; if (g && c.info.kind === "Bilateral") out.set(g, (out.get(g) || 0) + c.exposure); } }
  else for (const a of agg) out.set(a.code, m === "gross" ? a.gross : m === "net" ? a.net : m === "clients" ? a.clients : a.share);
  return { out, agg };
}
const fmt = (v, m) => (m === "clients" ? `${v} client${v === 1 ? "" : "s"}` : m === "concentration" ? pct(v) : money(v, { sign: m === "net" }));
/* Marker size: radius ∝ √|value| between 10 and 32 px (area ∝ value), so small exposures stay visible. */
const R_MIN = 10, R_MAX = 32;
const radius = (v, max) => R_MIN + (R_MAX - R_MIN) * Math.sqrt(Math.abs(v) / (max || 1));

/* ---------- globe state ---------- */
let svg, gSphere, gLand, gMarks, gGrat, proj, path, W = 0, H = 0, R0 = 0, k = 1, rot = [10, -20, 0];
let idleTimer = 0, spinning = false, lastTick = 0;

export async function mountMap(root) {
  root.innerHTML = `
    <div class="mapbar">
      <div class="seg" role="group" aria-label="Geography" data-geo="geoDim">${Object.entries(E.GEO_DIMS).map(([k2, l]) => `<button type="button" data-v="${k2}">${esc(l)}</button>`).join("")}</div>
      <div class="seg" role="group" aria-label="Layer" data-geo="geoMetric">${Object.entries(METRICS).map(([k2, m]) => `<button type="button" data-v="${k2}">${esc(m.label.split(" (")[0])}</button>`).join("")}</div>
      <div class="seg" role="group" aria-label="Product" data-geo="geoProd"><button type="button" data-v="all">All products</button>${E.PRODUCTS.map((p) => `<button type="button" data-v="${p}">${esc(p === "Future" ? "Futures" : p === "Basket" ? "Baskets" : p)}</button>`).join("")}</div>
    </div>
    <div class="mapwrap">
      <section class="card mapcard">
        <div class="maptools">
          <div class="seg" role="group" aria-label="Region" id="geo-regions">${Object.entries(VIEWS3D).map(([k2, r]) => `<button type="button" data-region="${k2}">${esc(r.label)}</button>`).join("")}</div>
          <div class="seg" role="group" aria-label="Asia subregion" id="geo-asia" ${S.geoRegion === "asia" || ASIA_VIEWS[S.geoRegion] ? "" : "hidden"}>${Object.keys(ASIA_VIEWS).map((k2) => `<button type="button" data-region="${esc(k2)}">${esc(k2)}</button>`).join("")}</div>
        </div>
        <div class="mapstage globe" id="geo-stage"><p class="explain" style="padding:16px">Loading globe…</p>
          <span class="simtag">Simulated geographic exposure</span>
          <div class="zoom"><button type="button" data-gz="in" aria-label="Zoom in">+</button><button type="button" data-gz="out" aria-label="Zoom out">−</button><button type="button" data-gz="reset" aria-label="Reset globe" title="Reset globe" style="font-size:12px">⟲</button><button type="button" data-gz="spin" aria-label="Auto-rotate" title="Auto-rotate" style="font-size:12px">↻</button></div>
          <div class="hint">Drag to rotate · scroll or pinch to zoom · click a country · double-click to centre</div></div>
        <div class="stagefoot"><div class="legend" id="geo-legend"></div></div>
      </section>
      <aside class="card geopanel" id="geo-panel" aria-live="polite"></aside>
    </div>`;
  root.addEventListener("click", onClick);
  syncSegs();
  try { await ensureGeo(); } catch { $("#geo-stage p").textContent = "The globe could not be loaded."; return; }
  build(); panel();
}

function build() {
  const stage = $("#geo-stage"); if (!stage) return;
  stage.querySelectorAll("svg, p").forEach((n) => n.remove());
  W = Math.max(300, stage.clientWidth); H = Math.max(320, Math.min(640, Math.round(W * 0.62)));
  R0 = Math.min(W, H) / 2 - 12;
  const v = VIEWS3D[S.geoRegion] ?? ASIA_VIEWS[S.geoRegion] ?? VIEWS3D.global;
  rot = [-v.at[0], -v.at[1], 0]; k = v.k;
  proj = d3.geoOrthographic().translate([W / 2, H / 2]).clipAngle(90).precision(0.4);
  path = d3.geoPath(proj);
  svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img").attr("aria-label", "Rotatable globe of simulated Delta One exposure")
    .style("display", "block").style("width", "100%").style("height", "auto").style("touch-action", "none").style("cursor", "grab");
  const defs = svg.append("defs");
  const og = defs.append("radialGradient").attr("id", "g-ocean").attr("cx", "38%").attr("cy", "32%").attr("r", "75%");
  og.append("stop").attr("offset", "0").attr("stop-color", C.ocean0); og.append("stop").attr("offset", "1").attr("stop-color", C.ocean1);
  const sh = defs.append("radialGradient").attr("id", "g-shade").attr("cx", "38%").attr("cy", "32%").attr("r", "72%");
  sh.append("stop").attr("offset", "0.55").attr("stop-color", "#000").attr("stop-opacity", 0); sh.append("stop").attr("offset", "1").attr("stop-color", "#000").attr("stop-opacity", 0.45);
  const at = defs.append("radialGradient").attr("id", "g-atmo");
  at.append("stop").attr("offset", "0.86").attr("stop-color", "#5fa8c8").attr("stop-opacity", 0.16); at.append("stop").attr("offset", "1").attr("stop-color", "#5fa8c8").attr("stop-opacity", 0);
  svg.append("circle").attr("class", "atmo").attr("fill", "url(#g-atmo)");
  gSphere = svg.append("path").attr("fill", "url(#g-ocean)");
  gGrat = svg.append("path").attr("fill", "none").attr("stroke", "#6b8494").attr("stroke-opacity", 0.12).attr("stroke-width", 0.6);
  gLand = svg.append("g");
  gLand.selectAll("path").data(WORLD.features).join("path").attr("data-code", (d) => d.id).attr("stroke", C.border).attr("stroke-width", 0.5).style("cursor", "pointer");
  svg.append("circle").attr("class", "shade").attr("fill", "url(#g-shade)").style("pointer-events", "none");
  gMarks = svg.append("g");
  stage.insertBefore(svg.node(), stage.querySelector(".simtag"));

  // drag to rotate (one finger on touch), wheel / pinch to zoom
  let start = null;
  svg.call(d3.drag().on("start", (e) => { stopSpin(); start = { x: e.x, y: e.y, rot: rot.slice() }; svg.style("cursor", "grabbing"); })
    .on("drag", (e) => { if (!start || (e.sourceEvent?.touches?.length ?? 1) > 1) return; const s = 75 / (R0 * k); rot = [start.rot[0] + (e.x - start.x) * s, Math.max(-85, Math.min(85, start.rot[1] - (e.y - start.y) * s)), 0]; render(); })
    .on("end", () => { start = null; svg.style("cursor", "grab"); scheduleSpin(); }));
  svg.on("wheel", (e) => { e.preventDefault(); stopSpin(); k = Math.max(0.8, Math.min(9, k * Math.exp(-e.deltaY * 0.0015))); render(); scheduleSpin(); }, { passive: false });
  let pinch = null;
  svg.on("touchstart", (e) => { if (e.touches.length === 2) pinch = { d: dist(e.touches), k }; }, { passive: true })
    .on("touchmove", (e) => { if (pinch && e.touches.length === 2) { k = Math.max(0.8, Math.min(9, pinch.k * dist(e.touches) / pinch.d)); render(); } }, { passive: true })
    .on("touchend", () => { pinch = null; });
  svg.on("pointermove", (e) => { const code = e.target.getAttribute?.("data-code"); if (code) hover(code, e); else hideTip(); });
  svg.on("pointerleave", hideTip);
  svg.on("click", (e) => { if (e.defaultPrevented) return; const code = e.target.getAttribute?.("data-code"); if (!code) return; S.geoSel = code === S.geoSel ? null : code; save(); if (S.geoSel) flyTo(pointOf(code), Math.max(k, 1.8)); else render(); panel(); });
  svg.on("dblclick", (e) => { const code = e.target.getAttribute?.("data-code"); if (code) { e.preventDefault(); flyTo(pointOf(code), Math.max(k * 1.8, 3)); } });
  render();
}
const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);

function render() {
  if (!svg) return;
  proj.rotate(rot).scale(R0 * k);
  const r = R0 * k;
  svg.select(".atmo").attr("cx", W / 2).attr("cy", H / 2).attr("r", r * 1.08);
  svg.select(".shade").attr("cx", W / 2).attr("cy", H / 2).attr("r", r);
  gSphere.attr("d", path({ type: "Sphere" }));
  gGrat.attr("d", path(d3.geoGraticule10()));
  const m = metricNow(), { out } = values(), max = Math.max(0, ...[...out.values()].map(Math.abs));
  gLand.selectAll("path").attr("d", path)
    .attr("fill", (d) => (d.id === S.geoSel ? "#4c6f66" : out.has(d.id) ? C.landData : C.land))
    .attr("stroke", (d) => (d.id === S.geoSel ? "#ffffff" : C.border)).attr("stroke-width", (d) => (d.id === S.geoSel ? 1.6 : 0.5));
  const center = [-rot[0], -rot[1]];
  const small = Object.keys(SMALL_PLACES).filter((c) => !out.has(c)).map((c) => ({ code: c, v: null, at: SMALL_PLACES[c].at }));
  const marks = [...out].map(([code, v]) => ({ code, v, at: pointOf(code) })).filter((d) => d.at).concat(small)
    .filter((d) => d3.geoDistance(d.at, center) < Math.PI / 2 - 0.05)
    .map((d) => { const [x, y] = proj(d.at); return { ...d, x, y, r: d.v == null ? 5 : radius(d.v, max) }; })
    .sort((a, b) => b.r - a.r);
  const col = (d) => (d.v == null ? "#6b7d86" : METRICS[m].diverging ? (d.v >= 0 ? C.teal : C.red) : METRICS[m].color);
  const g = gMarks.selectAll("g.mk").data(marks, (d) => d.code).join((en) => { const e = en.append("g").attr("class", "mk"); e.append("circle").attr("class", "hit"); e.append("circle").attr("class", "dot"); return e; });
  g.attr("transform", (d) => `translate(${d.x},${d.y})`);
  g.select(".hit").attr("r", (d) => d.r + 8).attr("fill", "transparent").attr("data-code", (d) => d.code).style("cursor", "pointer");
  g.select(".dot").attr("r", (d) => d.r).attr("data-code", (d) => d.code).style("cursor", "pointer")
    .attr("fill", col).attr("fill-opacity", (d) => (d.v == null ? 0.5 : 0.82))
    .attr("stroke", (d) => (d.code === S.geoSel ? "#ffffff" : GEO_PLACES[d.code]?.multi ? C.text : "#0b1118")).attr("stroke-width", (d) => (d.code === S.geoSel ? 3 : 1.5))
    .attr("stroke-dasharray", (d) => (GEO_PLACES[d.code]?.multi ? "4 3" : null));
  legend(m, max);
}

function legend(m, max) {
  const M = METRICS[m], el = $("#geo-legend"); if (!el) return;
  const sizes = max ? [max, max / 4, max / 16].map((v) => ({ v, r: radius(v, max) })) : [];
  el.innerHTML = `<span><b>${esc(M.label)}</b> · ${esc(E.GEO_DIMS[S.geoDim])}${S.geoProd !== "all" ? ` · ${esc(E.PRODUCT_LABEL[S.geoProd])}` : ""}</span>
    ${sizes.length ? `<span class="sizes">${sizes.map((s) => `<span><svg width="${s.r * 2 + 2}" height="${s.r * 2 + 2}" aria-hidden="true"><circle cx="${s.r + 1}" cy="${s.r + 1}" r="${s.r}" fill="${M.diverging ? C.teal : M.color}" fill-opacity=".8"/></svg>${esc(fmt(m === "net" ? s.v : s.v, m))}</span>`).join("")}</span><span>Marker area ∝ |value|${M.diverging ? " · teal long, red short" : ""}</span>` : ""}
    <span><i style="background:transparent;border:1.5px dashed ${C.text}"></i>Multi-country benchmark (not split by country)</span><span><i style="background:#6b7d86"></i>Small country, no data</span>
    ${METRICS[S.geoMetric]?.only && METRICS[S.geoMetric].only !== S.geoDim ? `<span class="warn">Credit applies to counterparty domicile only — showing gross.</span>` : ""}`;
}

function hover(code, e) {
  const m = metricNow(), { out } = values(), v = out.get(code);
  showTip(`<span class="k" style="color:${C.teal}">${esc(E.GEO_DIMS[S.geoDim])}</span><b>${esc(nameOf(code))}</b>${v == null ? `<div class="r"><span>No simulated exposure data</span></div>` : `<div class="r"><span>${esc(METRICS[m].label)}</span><span>${esc(fmt(v, m))}</span></div>`}<div class="hint">Click for details · double-click to centre</div>`, e.clientX, e.clientY);
}

/* ---------- camera ---------- */
function flyTo(at, kTo) {
  if (!at) return;
  stopSpin();
  const from = rot.slice(), k0 = k, to = [-at[0], -at[1], 0];
  if (REDUCED) { rot = to; k = kTo; render(); return; }
  // rotate along the shortest path in longitude
  let dl = to[0] - from[0]; dl = ((dl + 540) % 360) - 180;
  d3.select({}).transition().duration(900).ease(d3.easeCubicInOut).tween("rot", () => (t) => { rot = [from[0] + dl * t, from[1] + (to[1] - from[1]) * t, 0]; k = k0 + (kTo - k0) * t; render(); });
}
function goRegion(key) {
  S.geoRegion = key; save(); syncSegs();
  const v = VIEWS3D[key] ?? ASIA_VIEWS[key]; if (v) flyTo(v.at, v.k);
}
/* ---------- auto-rotate (off by default; pauses while the user interacts) ---------- */
function stopSpin() { clearTimeout(idleTimer); spinning = false; }
function scheduleSpin() { clearTimeout(idleTimer); if (S.geoSpin && !REDUCED) idleTimer = setTimeout(() => { spinning = true; lastTick = 0; requestAnimationFrame(tick); }, 4000); }
function tick(t) {
  if (!spinning || !S.geoSpin || !svg?.node().isConnected) return;
  const dt = lastTick ? Math.min(50, t - lastTick) : 16; lastTick = t;
  rot = [rot[0] + dt * 0.006, rot[1], 0]; render(); requestAnimationFrame(tick);
}

/* ---------- country panel ---------- */
function panel() {
  const el = $("#geo-panel"); if (!el) return;
  const code = S.geoSel;
  if (!code) {
    const { agg } = values();
    el.innerHTML = `<div class="dh"><span class="type" style="color:${C.teal}">Simulated geographic exposure</span><span class="name">${esc(E.GEO_DIMS[S.geoDim])}</span><span class="sub">Geography is a simulation assumption</span></div>
      <p class="explain">Drag the globe, use the region buttons, or click a country or marker.</p>
      <div class="sec">Largest by gross</div>${minibars(agg.slice(0, 8).map((a) => ({ k: nameOf(a.code), v: a.gross, c: GEO_PLACES[a.code]?.multi ? C.text : C.teal, tip: `data-geocode="${a.code}"` })))}
      <p class="explain">Underlying market, client domicile and counterparty domicile are separate: a US client trading Japanese futures counts as Japan by underlying market and as the United States by client domicile.</p>`;
    return;
  }
  const rs = rowsNow(), dims = Object.keys(E.GEO_DIMS);
  const by = Object.fromEntries(dims.map((d) => [d, rs.filter((r) => E.geoOf(r, d, GEO) === code)]));
  const cur = by[S.geoDim], t = E.sumUp(cur), dimTotal = rs.filter((r) => E.geoOf(r, S.geoDim, GEO)).reduce((a, r) => a + r.gross, 0);
  const sub = subregionOf(code), multi = GEO_PLACES[code]?.multi;
  const head = `<div class="dh"><span class="type" style="color:${C.teal}">${esc(sub ? `Asia · ${sub}` : regionOf(code))}</span><span class="name">${esc(nameOf(code))}</span><span class="sub">${esc(E.GEO_DIMS[S.geoDim])} · simulated</span></div>
    ${multi ? "" : `<dl class="kv"><dt>Market classification</dt><dd title="MSCI classification as of mid-2024, reference only">${esc(msciOf(code))}</dd></dl>`}
    <div class="actions"><button type="button" class="tbtn" data-geoclear>Close</button><button type="button" class="tbtn" data-geotab="network">Show in Relationship Network</button></div>`;
  const other = `<div class="sec">Other views of ${esc(nameOf(code))}</div><div class="minibars">${dims.map((d) => `<div class="mb" style="cursor:pointer" data-geodim="${d}"><span>${esc(E.GEO_DIMS[d])}${d === S.geoDim ? " (shown)" : ""}</span><b>${by[d].length ? esc(money(E.sumUp(by[d]).gross)) : "—"}</b></div>`).join("")}</div>`;
  if (!cur.length) {
    el.innerHTML = `${head}<p class="explain">No simulated exposure data available for this country${by.market.length || by.client.length || by.counterparty.length ? " in this view" : ""}.</p>${other}`;
    return;
  }
  const st = stress(cur).filter((c) => c.info.kind === "Bilateral"), clients = E.groupBy(cur.filter((r) => r.client), "client");
  const cats = [...new Set(clients.map((c) => CAT_OF[c.key]))];
  el.innerHTML = `${head}${multi ? `<p class="explain">Multi-country benchmark: one bucket, not split into countries.</p>` : ""}
    <div class="sec">Exposure</div>
    <dl class="kv"><dt>Gross notional</dt><dd>${esc(money(t.gross))}</dd><dt>Net exposure (desk side)</dt><dd class="${cls(t.net)}">${esc(money(t.net, { sign: true }))}</dd>
      <dt>Share of ${esc(E.GEO_DIMS[S.geoDim].toLowerCase())} gross</dt><dd>${pct(dimTotal ? t.gross / dimTotal : 0)}</dd><dt>Positions</dt><dd>${cur.length}</dd></dl>
    <div class="sec">Products</div>${minibars(E.groupBy(cur, "product", E.PRODUCTS).map((g) => ({ k: E.PRODUCT_LABEL[g.key], v: g.gross, c: PCOL[g.key], dot: PCOL[g.key], sq: true })))}
    <div class="sec">Institutional clients · ${clients.length}</div>${clients.length ? `<p class="explain">${esc(cats.map((c) => CAT_SHORT[c]).join(" · "))}</p>${minibars(clients.slice(0, 6).map((g) => ({ k: g.key, v: g.gross, c: CAT_COL[CAT_OF[g.key]], dot: CAT_COL[CAT_OF[g.key]] })))}` : `<p class="explain">Desk hedges only (no client).</p>`}
    <div class="sec">Benchmarks</div>${minibars(E.groupBy(cur, "underlying").slice(0, 6).map((g) => ({ k: `${g.key}${GEO_PLACES[MARKET_GEO[g.key]]?.multi ? " (multi-country)" : ""}`, v: g.gross, c: UND_COL })))}
    <div class="sec">Risk</div><dl class="kv"><dt>β-adj delta</dt><dd>${esc(money(t.betaDelta, { sign: true }))}</dd><dt>1-day VaR 99% (β only)</dt><dd>${esc(money(E.betaVaR(cur, S.vol / 100)))}</dd><dt>Unrealised P&amp;L</dt><dd class="${cls(t.pnl)}">${esc(money(t.pnl, { sign: true }))}</dd>
      ${st.length ? `<dt>Stressed credit exposure</dt><dd class="${st.some((c) => c.exposure > 0) ? "down" : ""}">${esc(money(st.reduce((a, c) => a + c.exposure, 0)))}</dd>` : `<dt>Counterparty credit</dt><dd class="muted">n/a (no bilateral swaps)</dd>`}</dl>
    <div class="sec">Counterparties</div>${minibars(stress(cur).slice(0, 6).map((c) => ({ k: short(c.key, 30), v: c.gross, c: C.blue, fmt: (v) => `${money(v, { dp: 1 })}${c.info.kind === "Bilateral" && c.exposure > 0 ? ` · cr ${money(c.exposure, { dp: 1 })}` : ""}` })))}
    ${other}`;
}

function syncSegs() {
  document.querySelectorAll("[data-geo]").forEach((g) => g.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(S[g.getAttribute("data-geo")] === b.dataset.v))));
  document.querySelectorAll("#geo-regions button, #geo-asia button").forEach((b) => b.setAttribute("aria-pressed", String((S.geoRegion || "global") === b.dataset.region || (b.dataset.region === "asia" && !!ASIA_VIEWS[S.geoRegion]))));
  const asia = document.getElementById("geo-asia"); if (asia) asia.hidden = !(S.geoRegion === "asia" || ASIA_VIEWS[S.geoRegion]);
  document.querySelectorAll("[data-geo='geoMetric'] button[data-v='credit']").forEach((b) => { b.toggleAttribute("disabled", S.geoDim !== "counterparty"); b.title = S.geoDim !== "counterparty" ? "Counterparty domicile only" : ""; });
  document.querySelectorAll("[data-gz='spin']").forEach((b) => b.setAttribute("aria-pressed", String(!!S.geoSpin)));
}
function onClick(e) {
  const t = /** @type {HTMLElement} */ (e.target);
  const seg = t.closest("[data-geo] button");
  if (seg) { S[seg.closest("[data-geo]").getAttribute("data-geo")] = seg.dataset.v; if (S.geoDim !== "counterparty" && S.geoMetric === "credit") S.geoMetric = "gross"; save(); syncSegs(); render(); panel(); return; }
  const r = t.closest("[data-region]"); if (r) { goRegion(r.getAttribute("data-region")); return; }
  const z = t.closest("[data-gz]");
  if (z) {
    const a = z.getAttribute("data-gz");
    if (a === "spin") { S.geoSpin = !S.geoSpin; save(); syncSegs(); if (S.geoSpin) scheduleSpin(); else stopSpin(); return; }
    if (a === "reset") { goRegion("global"); return; }
    stopSpin(); const k0 = k, k1 = Math.max(0.8, Math.min(9, k * (a === "in" ? 1.5 : 1 / 1.5)));
    if (REDUCED) { k = k1; render(); } else d3.select({}).transition().duration(300).tween("k", () => (tt) => { k = k0 + (k1 - k0) * tt; render(); });
    scheduleSpin(); return;
  }
  const gc = t.closest("[data-geocode]"); if (gc) { S.geoSel = gc.getAttribute("data-geocode"); save(); flyTo(pointOf(S.geoSel), Math.max(k, 1.8)); panel(); return; }
  const gd = t.closest("[data-geodim]"); if (gd) { S.geoDim = gd.getAttribute("data-geodim"); if (S.geoDim !== "counterparty" && S.geoMetric === "credit") S.geoMetric = "gross"; save(); syncSegs(); render(); panel(); return; }
  if (t.closest("[data-geoclear]")) { S.geoSel = null; save(); render(); panel(); }
}

export function updateMap() { if (svg) { syncSegs(); render(); panel(); } }
let rz = 0;
export function resizeMap() { clearTimeout(rz); rz = setTimeout(() => { if (svg && d3) { const keep = { rot, k }; build(); rot = keep.rot; k = keep.k; render(); } }, 150); }
export const geoRows = () => (S.geoSel ? ALL.filter((r) => E.geoOf(r, S.geoDim, GEO) === S.geoSel) : null);
