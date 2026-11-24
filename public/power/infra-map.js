// @ts-check
/* US regional map — the default Infrastructure Map view (§77–82). MapLibre GL JS 4.7.1 (BSD-3, vendored) renders base maps,
 * boundaries, H3 hexagonal columns (fill-extrusion), heatmap and asset markers in one WebGL context, one camera, one
 * Web-Mercator coordinate system. deck.gl was evaluated (H3HexagonLayer / HexagonLayer) but only ships through npm, so
 * H3 aggregation runs with h3-js and is drawn as native MapLibre extrusions; the H3 cell maths is the same.
 * Base maps are free/open sources only (no keys, no paid imagery): OpenFreeMap vector tiles, USGS The National Map
 * (NAIP imagery, USGS Topo), NASA GIBS Blue Marble, AWS Terrain Tiles. Imagery is NOT live; dates shown in the legend. */
import { infraState as st, scaleVal, FUEL_COL } from "./infra.js";
import { HEXABLE, LAYER_LABEL, METRICS, RES_INFO, aggregate, cellRing, metricOf, metricValue, resForZoom } from "./hexagg.js";

const OFM_STYLE = "https://tiles.openfreemap.org/styles/positron";
const USGS = (svc) => `https://basemap.nationalmap.gov/arcgis/rest/services/${svc}/MapServer/tile/{z}/{y}/{x}`;
export const GIBS_WMS = (layer, time, fmt = "image/jpeg") => `https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=${layer}&STYLES=&SRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256&FORMAT=${encodeURIComponent(fmt)}&TRANSPARENT=${fmt === "image/png" ? "TRUE" : "FALSE"}${time ? `&TIME=${time}` : ""}`;
const TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
export const CREDIT = {
  ofm: '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener">OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  naip: "USDA NAIP via USGS The National Map: Orthoimagery (public domain)",
  bm: "NASA Blue Marble via NASA GIBS",
  topo: "USGS The National Map: USGS Topo (public domain)",
  dem: "Terrain Tiles (AWS Open Data; Mapzen) — USGS 3DEP, SRTM, GMTED2010, NOAA ETOPO1",
  census: "US Census Bureau cartographic state boundaries (public domain)",
};
/** Base maps (§78). `note` is what the source can and cannot provide — shown with the legend. */
export const BASES = {
  dark: { label: "Dark institutional", note: "Vector base map (OpenStreetMap via OpenFreeMap), restyled dark. Not imagery." },
  light: { label: "Light analytical", note: "Vector base map (OpenStreetMap via OpenFreeMap, Positron style). Not imagery." },
  satellite: { label: "Satellite imagery", note: "USDA NAIP aerial orthoimagery (≈1 m) for the contiguous US, acquired 2017–2021 (one state-year per area; USGS cache refreshed June 2024); outside CONUS and at low zoom: NASA Blue Marble composite (≈500 m, not dated imagery). Not live." },
  satlabels: { label: "Satellite + labels", note: "As Satellite imagery, with OpenStreetMap place labels and boundaries on top. Not live." },
  topo: { label: "Topographic", note: "USGS Topo (The National Map) — US coverage; scale-dependent detail." },
  terrain: { label: "3D terrain", note: "Satellite + labels draped on AWS Terrain Tiles elevation (USGS 3DEP ≈10–30 m in the US), exaggerated ×1.5. Terrain elevation is unrelated to analytical column height." },
};
/** Approximate state label anchors (lon, lat) — positions only, for imagery modes without vector labels. */
const STATE_LABELS = { AL: [-86.8, 32.8], AZ: [-111.7, 34.3], AR: [-92.4, 34.9], CA: [-119.6, 37.2], CO: [-105.5, 39], CT: [-72.7, 41.6], DE: [-75.5, 39], DC: [-77.03, 38.9], FL: [-81.7, 28.3], GA: [-83.4, 32.7], ID: [-114.6, 44.4], IL: [-89.2, 40], IN: [-86.3, 39.9], IA: [-93.5, 42.1], KS: [-98.4, 38.5], KY: [-85.3, 37.5], LA: [-92.4, 31], ME: [-69.2, 45.4], MD: [-76.8, 39.1], MA: [-71.8, 42.3], MI: [-84.6, 43.6], MN: [-94.3, 46.3], MS: [-89.7, 32.7], MO: [-92.5, 38.4], MT: [-109.6, 47], NE: [-99.8, 41.5], NV: [-116.9, 39.3], NH: [-71.6, 43.7], NJ: [-74.6, 40.1], NM: [-106.1, 34.4], NY: [-75.5, 42.9], NC: [-79.4, 35.6], ND: [-100.5, 47.5], OH: [-82.8, 40.3], OK: [-97.5, 35.6], OR: [-120.5, 43.9], PA: [-77.6, 40.9], RI: [-71.5, 41.7], SC: [-80.9, 33.9], SD: [-100.2, 44.4], TN: [-86.3, 35.9], TX: [-99.3, 31.3], UT: [-111.7, 39.3], VT: [-72.7, 44.1], VA: [-78.8, 37.5], WA: [-120.4, 47.4], WV: [-80.6, 38.6], WI: [-89.8, 44.6], WY: [-107.5, 43] };
const US_BOUNDS = [[-125.5, 24], [-66.5, 49.6]];
const RAMP = ["#16365F", "#1D4ED8", "#3B82F6", "#38BDF8", "#BAE6FD"];
const HMAX = { 3: 190000, 4: 95000, 5: 42000, 6: 18000 };

let mlP = null;
/** Load the vendored MapLibre bundle once (UMD → window.maplibregl). */
export function loadMapLibre() {
  // @ts-ignore
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  return (mlP ||= new Promise((res, rej) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "/power/vendor/maplibre/maplibre-gl.css"; document.head.append(l);
    // @ts-ignore
    const s = document.createElement("script"); s.src = "/power/vendor/maplibre/maplibre-gl.js"; s.onload = () => res(window.maplibregl); s.onerror = () => { mlP = null; rej(new Error("MapLibre bundle failed to load")); }; document.head.append(s);
  }));
}
let ofmCache = null;
async function ofmStyle() {
  if (ofmCache) return ofmCache;
  try { const c = new AbortController(), t = setTimeout(() => c.abort(), 7000); const r = await fetch(OFM_STYLE, { signal: c.signal }); clearTimeout(t); if (!r.ok) throw new Error(`HTTP ${r.status}`); ofmCache = await r.json(); } catch { ofmCache = null; }
  return ofmCache;
}
const isLabel = (l) => l.type === "symbol", isBoundary = (l) => l.type === "line" && /boundar|admin/.test(l.id);
/** Build a full style for a base map from the OpenFreeMap Positron style (or an offline fallback). Exported for tests. */
export function buildStyle(base, ofm) {
  /** @type {any} */ const s = ofm ? JSON.parse(JSON.stringify(ofm)) : { version: 8, sources: {}, layers: [] };
  if (!ofm) s.layers.push({ id: "bg", type: "background", paint: { "background-color": base === "light" ? "#eef1f4" : "#0B1220" } });
  const img = base === "satellite" || base === "satlabels" || base === "terrain";
  if (base === "dark") for (const l of s.layers) {
    const p = (l.paint ||= {});
    if (l.type === "background") p["background-color"] = "#0B1220";
    else if (l.type === "fill") p["fill-color"] = /water/.test(l.id) ? "#0C1A2E" : /park|wood|grass|landcover|landuse/.test(l.id) ? "#0F1B2A" : "#111C2C";
    else if (l.type === "fill-extrusion") p["fill-extrusion-color"] = "#1A2638";
    else if (l.type === "line") p["line-color"] = /water|river/.test(l.id) ? "#12243B" : isBoundary(l) ? "#5B6F8C" : "#1E2B40";
    else if (l.type === "symbol") { p["text-color"] = /water/.test(l.id) ? "#4F6A8A" : "#A9B8CA"; p["text-halo-color"] = "#0B1220"; p["text-halo-width"] = 1.2; }
  }
  if (img || base === "topo") {
    for (const l of s.layers) { const keep = base !== "satellite" && base !== "topo" && (isLabel(l) || isBoundary(l)); if (!keep && l.type !== "background") (l.layout ||= {}).visibility = "none"; if (keep && isLabel(l)) Object.assign((l.paint ||= {}), { "text-color": "#F8FAFC", "text-halo-color": "rgba(0,0,0,.85)", "text-halo-width": 1.4 }); if (keep && isBoundary(l)) (l.paint ||= {})["line-color"] = "rgba(255,255,255,.75)"; }
    const at = Math.max(0, s.layers.findIndex((l) => l.type === "background") + 1), ras = [];
    if (img) { s.sources["sx-bm"] = { type: "raster", tiles: [GIBS_WMS("BlueMarble_ShadedRelief_Bathymetry")], tileSize: 256, maxzoom: 8, attribution: CREDIT.bm }; s.sources["sx-naip"] = { type: "raster", tiles: [USGS("USGSImageryOnly")], tileSize: 256, maxzoom: 16, bounds: [-125, 24, -66.5, 49.5], attribution: CREDIT.naip }; ras.push({ id: "sx-base-bm", type: "raster", source: "sx-bm", paint: { "raster-opacity": st.baseOpacity } }, { id: "sx-base-naip", type: "raster", source: "sx-naip", minzoom: 5, paint: { "raster-opacity": st.baseOpacity } }); }
    else { s.sources["sx-topo"] = { type: "raster", tiles: [USGS("USGSTopo")], tileSize: 256, maxzoom: 16, attribution: CREDIT.topo }; ras.push({ id: "sx-base-topo", type: "raster", source: "sx-topo", paint: { "raster-opacity": st.baseOpacity } }); }
    s.layers.splice(at, 0, ...ras);
  }
  if (base === "terrain") { s.sources["sx-dem"] = { type: "raster-dem", tiles: [TERRAIN], encoding: "terrarium", tileSize: 256, maxzoom: 15, attribution: CREDIT.dem }; s.sources["sx-hs"] = { type: "raster-dem", tiles: [TERRAIN], encoding: "terrarium", tileSize: 256, maxzoom: 15 }; const at = s.layers.findIndex((l) => l.id === "sx-base-naip") + 1; s.layers.splice(at, 0, { id: "sx-hillshade", type: "hillshade", source: "sx-hs", paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": "#0B1220" } }); s.terrain = { source: "sx-dem", exaggeration: 1.5 }; }
  if (base === "light" && ofm) for (const l of s.layers) if (isBoundary(l)) (l.paint ||= {})["line-color"] = "#7C8CA3";
  return s;
}
/** True when the vector base already shows place labels (then our own state labels would duplicate them). */
const hasVectorLabels = (base, ofm) => !!ofm && base !== "satellite" && base !== "topo";

export async function createMap(host, states, onPick) {
  const ml = await loadMapLibre(); host.innerHTML = "";
  const wrap = document.createElement("div"); wrap.className = "mlwrap"; host.append(wrap);
  const tip = document.createElement("div"); tip.className = "ctip"; tip.hidden = true;
  const tools = document.createElement("div"); tools.className = "mltools";
  tools.innerHTML = `<button data-cam="2d" title="Top-down 2D view">2D</button><button data-cam="3d" title="Tilted 3D view">3D</button><button data-cam="reset" title="Reset camera to the contiguous US">Reset camera</button><button data-cam="compare" title="Historical imagery comparison">Imagery compare</button>`;
  const leg = document.createElement("div"); leg.className = "mlleg";
  host.append(tip, tools, leg);
  const ofm = await ofmStyle(); let base = st.base in BASES ? st.base : "dark", offline = !ofm;
  const map = new ml.Map({ container: wrap, style: buildStyle(base, ofm), bounds: US_BOUNDS, fitBoundsOptions: { padding: 20 }, pitch: st.pitch3d ? 50 : 0, maxPitch: 75, attributionControl: false, dragRotate: true, cooperativeGestures: false });
  map.addControl(new ml.NavigationControl({ visualizePitch: true, showCompass: true }), "top-right");
  map.addControl(new ml.FullscreenControl({ container: host.closest(".mapgrid") || host }), "top-right");
  map.addControl(new ml.ScaleControl({ unit: "imperial" }), "bottom-right");
  map.addControl(new ml.AttributionControl({ compact: true, customAttribution: [CREDIT.census, "Assets: WRI GPPD (CC BY 4.0), IM3 (ODbL / CC BY 4.0)"] }), "bottom-right");
  let all = [], cells = [], pts = [], res = -1, dead = false, sel = null, agg = { cells: [], excluded: 0, max: 1 }, hexKind = null, metric = null, maxK = {}, compare = null;
  const stateLabels = { type: "FeatureCollection", features: states.features.map((f) => { const ab = Object.entries(STATE_NAMES).find(([, n]) => n === f.properties.name)?.[0]; const at = ab && STATE_LABELS[ab]; return at ? { type: "Feature", properties: { name: f.properties.name }, geometry: { type: "Point", coordinates: at } } : null; }).filter(Boolean) };
  const vecSrc = () => Object.entries(map.getStyle()?.sources || {}).find(([, s]) => /** @type {any} */ (s).type === "vector")?.[0];
  const firstSymbol = () => map.getStyle().layers.find((l) => l.type === "symbol" && (l.layout?.visibility ?? "visible") !== "none")?.id;
  const imagery = () => base === "satellite" || base === "satlabels" || base === "terrain";
  function addOverlays() {
    const before = firstSymbol(), vs = vecSrc(), lineCol = imagery() ? "rgba(255,255,255,.85)" : base === "light" || base === "topo" ? "#44546A" : "rgba(203,213,225,.6)";
    const add = (l, b = before) => { if (!map.getLayer(l.id)) map.addLayer(l, b && map.getLayer(b) ? b : undefined); };
    const font = map.getStyle().layers.find((l) => l.type === "symbol" && l.layout?.["text-font"])?.layout?.["text-font"] || ["Noto Sans Regular"];
    for (const [id, data] of [["sx-states", states], ["sx-hex", { type: "FeatureCollection", features: [] }], ["sx-pts", { type: "FeatureCollection", features: [] }], ["sx-heat", { type: "FeatureCollection", features: [] }], ["sx-sel", { type: "FeatureCollection", features: [] }], ["sx-statelab", stateLabels]]) if (!map.getSource(id)) map.addSource(id, { type: "geojson", data: /** @type {any} */ (data) });
    if (vs) add({ id: "sx-county", type: "line", source: vs, "source-layer": "boundary", minzoom: 5, filter: ["all", ["==", ["get", "admin_level"], 6], ["!=", ["get", "maritime"], 1]], paint: { "line-color": lineCol, "line-opacity": 0.45, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.3, 10, 1], "line-dasharray": [3, 2] }, layout: { visibility: st.lyrCounties ? "visible" : "none" } });
    add({ id: "sx-states", type: "line", source: "sx-states", paint: { "line-color": lineCol, "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.8, 8, 2] }, layout: { visibility: st.lyrStates ? "visible" : "none" } });
    add({ id: "sx-heat", type: "heatmap", source: "sx-heat", maxzoom: 11, paint: { "heatmap-weight": ["get", "w"], "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 3, 0.8, 9, 2.5], "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 3, 10, 9, 30], "heatmap-opacity": 0.75, "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(0,0,0,0)", 0.2, RAMP[0], 0.45, RAMP[1], 0.7, RAMP[3], 1, RAMP[4]] }, layout: { visibility: st.lyrHeat ? "visible" : "none" } });
    add({ id: "sx-hex", type: "fill-extrusion", source: "sx-hex", paint: { "fill-extrusion-color": ["get", "color"], "fill-extrusion-height": ["get", "h"], "fill-extrusion-base": 0, "fill-extrusion-opacity": st.hexOpacity, "fill-extrusion-vertical-gradient": true } });
    add({ id: "sx-sel", type: "line", source: "sx-sel", paint: { "line-color": "#F8FAFC", "line-width": 2.5 } });
    add({ id: "sx-pts", type: "circle", source: "sx-pts", paint: { "circle-radius": ["*", ["get", "r"], ["interpolate", ["linear"], ["zoom"], 3, 0.7, 9, 1.6]], "circle-color": ["get", "color"], "circle-opacity": ["get", "o"], "circle-stroke-color": ["case", ["get", "dash"], "#F8FAFC", "rgba(11,18,32,.8)"], "circle-stroke-width": ["case", ["get", "dash"], 1.2, 0.6] }, layout: { visibility: st.lyrPts ? "visible" : "none" } });
    if (!hasVectorLabels(base, ofm) && map.getStyle().glyphs) add({ id: "sx-statelab", type: "symbol", source: "sx-statelab", minzoom: 3, maxzoom: 8, layout: { "text-field": ["get", "name"], "text-font": font, "text-size": ["interpolate", ["linear"], ["zoom"], 3, 10, 7, 14], "text-letter-spacing": 0.08, "text-transform": "uppercase", visibility: st.lyrStateLabels ? "visible" : "none" }, paint: { "text-color": imagery() ? "#F8FAFC" : "#94A3B8", "text-halo-color": imagery() ? "rgba(0,0,0,.85)" : "#0B1220", "text-halo-width": 1.4 } }, null);
    rebuild(true);
  }
  map.on("style.load", addOverlays);
  map.once("load", () => wrap.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"));
  map.on("error", (e) => { const msg = String(/** @type {any} */ (e)?.error?.message || ""); if (/glyph|font|pbf/i.test(msg) && map.getLayer("sx-statelab")) map.removeLayer("sx-statelab"); });
  function setBase(b) { if (b === base || !(b in BASES)) return; base = b; map.setStyle(buildStyle(base, ofm), { diff: false }); if (b === "terrain" && map.getPitch() < 30) map.easeTo({ pitch: 55, duration: 800 }); }
  const valOf = (it) => (hexKind && it.kind === hexKind ? metricValue(it, metric) : it.value);
  /** Recompute cells for the current zoom; `force` after data or style changes. */
  function rebuild(force = false) {
    if (dead || !map.isStyleLoaded() && !force || !map.getSource("sx-hex")) return;
    const kinds = [...new Set(all.map((x) => x.kind))], hexable = kinds.filter((k) => HEXABLE.includes(k));
    hexKind = st.lyrCols && hexable.length ? (hexable.includes(st.hexKind) ? st.hexKind : hexable[0]) : null; metric = hexKind ? metricOf(hexKind, st.hexMetric)?.[0] : null;
    const r = hexKind ? resForZoom(map.getZoom(), st.hexRes) : 0; if (!force && r === res) return; res = r;
    agg = hexKind && res ? aggregate(all, hexKind, metric, res) : { cells: [], excluded: 0, max: 1 }; cells = agg.cells;
    const feats = [];
    cells.forEach((c, i) => { const ring = cellRing(c.cell); if (!ring) return; const s = scaleVal(c.sum, agg.max, st.log); const color = st.hexColor === "tech" && hexKind === "plant" ? FUEL_COL[c.dom] || FUEL_COL.Other : st.hexColor === "tech" ? c.items[0].color : RAMP[Math.min(4, Math.floor(s * 4.999))]; feats.push({ type: "Feature", properties: { i, h: Math.max(300, (st.log ? s * s : s) * HMAX[res] * st.extrude), color }, geometry: { type: "Polygon", coordinates: [ring] } }); });
    /** @type {any} */ (map.getSource("sx-hex")).setData({ type: "FeatureCollection", features: feats });
    pts = all.filter((x) => !(hexKind && res && x.kind === hexKind)); maxK = {};
    for (const x of all) { const v = valOf(x); if (v != null) maxK[x.kind] = Math.max(maxK[x.kind] || 1e-9, Math.abs(v)); }
    /** @type {any} */ (map.getSource("sx-pts")).setData({ type: "FeatureCollection", features: pts.map((x, i) => { const v = valOf(x); const s = v == null ? 0.2 : scaleVal(v, maxK[x.kind], st.log); return { type: "Feature", properties: { i, r: 2 + 7 * s * Math.sqrt(st.extrude), color: x.color, o: x.dashed ? 0.5 : 0.92, dash: !!x.dashed }, geometry: { type: "Point", coordinates: [x.lon, x.lat] } }; }) });
    const hk = hexKind || hexable[0];
    /** @type {any} */ (map.getSource("sx-heat")).setData({ type: "FeatureCollection", features: hk ? all.filter((x) => x.kind === hk).map((x) => { const v = hexKind ? metricValue(x, metric) : x.value; return v == null ? null : { type: "Feature", properties: { w: scaleVal(v, maxK[hk] || 1, false) }, geometry: { type: "Point", coordinates: [x.lon, x.lat] } }; }).filter(Boolean) : [] });
    if (map.getLayer("sx-hex")) map.setPaintProperty("sx-hex", "fill-extrusion-opacity", st.hexOpacity);
    for (const [id, on] of [["sx-states", st.lyrStates], ["sx-county", st.lyrCounties], ["sx-statelab", st.lyrStateLabels], ["sx-heat", st.lyrHeat], ["sx-pts", st.lyrPts]]) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    if (hasVectorLabels(base, ofm)) for (const l of map.getStyle().layers) if (l.type === "symbol" && /state/.test(l.id) && !l.id.startsWith("sx-")) map.setLayoutProperty(l.id, "visibility", st.lyrStateLabels ? "visible" : "none");
    for (const id of ["sx-base-bm", "sx-base-naip", "sx-base-topo"]) if (map.getLayer(id)) map.setPaintProperty(id, "raster-opacity", st.baseOpacity);
    legend();
  }
  function legend() {
    const m = hexKind ? METRICS[hexKind].find((x) => x[0] === metric) : null;
    leg.innerHTML = `${m && res ? `<b>Columns: ${m[1]}</b> (${m[2]}) · ${LAYER_LABEL[hexKind]}<br>H3 res ${res} (${RES_INFO[res]}) · ${st.log ? "log" : "linear"} scale · tallest cell ${Math.round(agg.max).toLocaleString()} ${m[2]}${agg.excluded ? ` · ${agg.excluded.toLocaleString()} items excluded (no value for this metric)` : ""}<div class="ramp">${st.hexColor === "magnitude" ? RAMP.map((c) => `<i style="background:${c}"></i>`).join("") + "<span>low → high</span>" : "<span>colour = dominant technology / layer</span>"}</div>` : hexKind ? "<b>Individual assets</b> (local zoom) — marker size ∝ value" : "Markers only"}
      <div class="muted">Column height is an analytical value, not building height or terrain elevation.</div><div class="muted">Base: ${BASES[base].label} — ${BASES[base].note}${offline ? " <span class='warn'>Vector tiles unreachable — offline outline map.</span>" : ""}</div>`;
  }
  map.on("zoomend", () => rebuild());
  const pickAt = (e) => { const f = map.queryRenderedFeatures(e.point, { layers: ["sx-pts", "sx-hex"].filter((l) => map.getLayer(l)) })[0]; if (!f) return null; const i = /** @type {any} */ (f.properties).i; return f.layer.id === "sx-hex" ? { cell: cells[i] } : { it: pts[i] }; };
  map.on("click", (e) => {
    const p = pickAt(e); if (!p) return;
    if (p.cell) { sel = p.cell; const ring = cellRing(p.cell.cell); /** @type {any} */ (map.getSource("sx-sel")).setData({ type: "FeatureCollection", features: ring ? [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: ring } }] : [] }); p.cell.items.length === 1 ? onPick(p.cell.items[0]) : onPick(null, p.cell.items); }
    else if (p.it) { /** @type {any} */ (map.getSource("sx-sel")).setData({ type: "FeatureCollection", features: [] }); onPick(p.it); }
  });
  map.on("mousemove", (e) => {
    const p = pickAt(e); map.getCanvas().style.cursor = p ? "pointer" : ""; if (!p) { tip.hidden = true; return; }
    const m = hexKind ? METRICS[hexKind].find((x) => x[0] === metric) : null;
    tip.hidden = false; tip.style.left = `${Math.min(e.point.x + 14, host.clientWidth - 240)}px`; tip.style.top = `${e.point.y + 14}px`;
    tip.textContent = p.cell ? `${p.cell.n.toLocaleString()} ${LAYER_LABEL[hexKind]} — ${Math.round(p.cell.sum).toLocaleString()} ${m?.[2] || ""} (H3 ${p.cell.cell}) · click for summary` : `${p.it.label}${p.it.value != null ? ` — ${Math.round(p.it.value).toLocaleString()} ${p.it.unit}` : ""}`;
  });
  map.on("mouseout", () => (tip.hidden = true));
  tools.addEventListener("click", (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest("[data-cam]"); if (!b) return; const k = b.getAttribute("data-cam");
    if (k === "2d") { st.pitch3d = false; map.easeTo({ pitch: 0, bearing: 0, duration: 700 }); }
    else if (k === "3d") { st.pitch3d = true; map.easeTo({ pitch: 55, bearing: -12, duration: 700 }); }
    else if (k === "reset") { map.fitBounds(US_BOUNDS, { padding: 20, pitch: st.pitch3d ? 50 : 0, bearing: 0, duration: 900 }); }
    else if (k === "compare") api.openCompare();
  });
  const ro = new ResizeObserver(() => map.resize()); ro.observe(host);
  const api = {
    map,
    update(items) { all = items.filter((x) => x.lon != null && x.lat != null); setBase(st.base in BASES ? st.base : "dark"); if (map.getSource("sx-hex")) rebuild(true); },
    /** dist follows the globe convention (camera distance in Earth radii) → Web-Mercator zoom. */
    flyTo(lon, lat, dist = 2) { map.flyTo({ center: [lon, lat], zoom: Math.max(1.5, Math.min(12, 3.6 + (2.4 - dist) * 4.6)), pitch: st.pitch3d ? 50 : 0, duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1600, essential: true }); },
    async openCompare(preset) { if (compare) compare.close(); const c = map.getCenter(); const m = await import("./infra-compare.js"); compare = await m.openCompare(host, { center: [c.lng, c.lat], zoom: map.getZoom(), states, points: all, ...(preset || {}) }, () => (compare = null)); },
    dispose() { dead = true; compare?.close(); ro.disconnect(); map.remove(); host.innerHTML = ""; },
  };
  return api;
}
const STATE_NAMES = { AL: "Alabama", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming" };
