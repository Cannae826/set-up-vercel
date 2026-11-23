// @ts-check
/* 3D Live Earth: CesiumJS (Apache-2.0) satellite globe, independent of the Global Macro Earth renderer.
 * Imagery without paid services: NASA GIBS (public, no key) over Cesium's bundled Natural Earth II base.
 * Cesium World Terrain and OSM 3D Buildings are Cesium ion assets: they stay OFF unless the owner sets
 * CESIUM_ION_TOKEN on the server (an approved ion account). Shares the selected country with the other sections. */
import { $, CENTER, CTRY, FEATURES, S, esc, loadRegistry, nameOf, save } from "/global-macro/util.js";

const VER = "1.123.0", BASE = `https://cdn.jsdelivr.net/npm/cesium@${VER}/Build/Cesium/`;
const GIBS = "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best";
const REDUCED = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const yesterday = () => { const d = new Date(); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };
/** Imagery choices. All free; attribution shown on screen. */
export const IMAGERY = {
  relief: { label: "Blue Marble relief", note: "NASA Blue Marble shaded relief & bathymetry (static composite) — forests, deserts, mountains", url: () => `${GIBS}/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg`, max: 8 },
  viirs: { label: "Daily satellite (VIIRS)", note: "NASA VIIRS (Suomi NPP) corrected-reflectance true colour for the chosen day; clouds and swath gaps are real", url: (d) => `${GIBS}/VIIRS_SNPP_CorrectedReflectance_TrueColor/default/${d}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`, max: 9 },
  natural: { label: "Natural Earth II (offline)", note: "Natural Earth II raster bundled with CesiumJS (public domain), no network tiles", url: null, max: 0 },
};
let viewer = null, Cesium = null, layer = null, outline = null, buildings = null, ionToken = null, live = { imagery: "relief", date: yesterday(), terrain: false, bldg: false };

export function destroyLive() { try { viewer?.destroy(); } catch {} viewer = null; layer = outline = buildings = null; }
function loadCesium() {
  // @ts-ignore
  if (window.Cesium) return Promise.resolve(window.Cesium);
  // @ts-ignore
  window.CESIUM_BASE_URL = BASE;
  const css = document.createElement("link"); css.rel = "stylesheet"; css.href = `${BASE}Widgets/widgets.css`; document.head.appendChild(css);
  // @ts-ignore
  return new Promise((ok, fail) => { const s = document.createElement("script"); s.src = `${BASE}Cesium.js`; s.onload = () => ok(window.Cesium); s.onerror = () => fail(new Error("CesiumJS could not be loaded")); document.head.appendChild(s); });
}
const webgl = () => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } };

export async function mountLive(root) {
  root.innerHTML = `<div class="earth">
    <aside class="side card">
      <h3>Imagery</h3><div class="seg wrap" id="lv-img">${Object.entries(IMAGERY).map(([k, v]) => `<button data-img="${k}">${esc(v.label)}</button>`).join("")}</div>
      <label class="tog" id="lv-date-wrap">Day (UTC) <input type="date" id="lv-date" max="${yesterday()}" value="${live.date}"></label>
      <h3>3D detail</h3>
      <label class="tog"><input type="checkbox" id="lv-terrain"> Terrain (Cesium World Terrain)</label>
      <label class="tog"><input type="checkbox" id="lv-bldg"> 3D buildings (Cesium OSM Buildings)</label>
      <p class="note" id="lv-ion"></p>
      <h3>Country</h3><input id="lv-search" list="lv-list" placeholder="Fly to a country…" aria-label="Fly to a country"><datalist id="lv-list"></datalist>
      <p class="note">Click the globe to select a country; the selection is shared with the other Terminal sections.</p>
      <p class="src" id="lv-src"></p>
    </aside>
    <section class="card stagecard"><div class="stage live" id="lv-stage"><p class="loading" style="padding:16px">Loading CesiumJS…</p></div></section>
    <aside class="card panel" id="lv-panel"></aside></div>`;
  await loadRegistry().catch(() => {});
  $("#lv-list").innerHTML = [...CTRY.values()].sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${esc(c.name)}">`).join("");
  panel(); sync();
  const fail = (why) => { $("#lv-stage").innerHTML = `<div class="fallback"><p class="empty">${esc(why)}</p><p>The economic globe works without WebGL: <a href="/terminal/global-macro" data-page="earth">open Global Macro Earth</a>.</p></div>`; };
  if (!webgl()) return fail("3D Live Earth needs WebGL, which this browser or device does not provide.");
  try { Cesium = await loadCesium(); } catch (e) { return fail(String(/** @type {any} */ (e).message)); }
  try { ionToken = (await (await fetch("/api/global-macro/cesium-config")).json()).ionToken || null; } catch { ionToken = null; }
  Cesium.Ion.defaultAccessToken = ionToken || "";
  const stage = $("#lv-stage"); if (!stage?.isConnected) return;
  stage.innerHTML = `<div id="lv-cesium"></div>`;
  try {
    viewer = new Cesium.Viewer("lv-cesium", {
      baseLayer: Cesium.ImageryLayer.fromProviderAsync(Cesium.TileMapServiceImageryProvider.fromUrl(Cesium.buildModuleUrl("Assets/Textures/NaturalEarthII"))),
      baseLayerPicker: false, geocoder: false, timeline: false, animation: false, sceneModePicker: false, navigationHelpButton: false,
      fullscreenButton: true, homeButton: true, infoBox: false, selectionIndicator: false, requestRenderMode: true, maximumRenderTimeChange: Infinity,
    });
  } catch (e) { return fail(`The 3D globe could not start (${String(/** @type {any} */ (e)?.message || e).slice(0, 120)}).`); }
  viewer.scene.globe.enableLighting = false;
  viewer.scene.screenSpaceCameraController.enableTilt = true;
  new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas).setInputAction((ev) => {
    const c = viewer.camera.pickEllipsoid(ev.position); if (!c) return;
    const g = Cesium.Cartographic.fromCartesian(c), pt = [Cesium.Math.toDegrees(g.longitude), Cesium.Math.toDegrees(g.latitude)];
    // @ts-ignore
    const f = FEATURES.find((x) => window.d3?.geoContains(x, pt)); if (f) select(f.id, false);
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  imagery(); await terrain(); await bldgs();
  if (S.sel) select(S.sel, true); else viewer.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(20, 20, 2.2e7) });
}
function sync() {
  document.querySelectorAll("#lv-img button").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-img") === live.imagery)));
  $("#lv-date-wrap").hidden = live.imagery !== "viirs";
  const t = /** @type {HTMLInputElement} */ ($("#lv-terrain")), b = /** @type {HTMLInputElement} */ ($("#lv-bldg"));
  t.checked = live.terrain; b.checked = live.bldg; t.disabled = b.disabled = !ionToken;
  $("#lv-ion").textContent = ionToken ? "Terrain and buildings stream from Cesium ion (owner's account)." : "Terrain and 3D buildings need a Cesium ion account, which is not activated. They stay off until the owner approves one and sets CESIUM_ION_TOKEN.";
  const im = IMAGERY[live.imagery];
  $("#lv-src").innerHTML = `Imagery: ${esc(im.note)}${live.imagery === "viirs" ? ` · ${esc(live.date)}` : ""}. ${live.imagery === "natural" ? "" : `Source: <a href="https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api" target="_blank" rel="noopener">NASA EOSDIS GIBS</a>. `}Renderer: CesiumJS ${VER} (Apache-2.0). Not real-time video; no paid map services.`;
}
function imagery() {
  if (!viewer) return;
  if (layer) { viewer.imageryLayers.remove(layer, true); layer = null; }
  const im = IMAGERY[live.imagery];
  if (im.url) layer = viewer.imageryLayers.addImageryProvider(new Cesium.UrlTemplateImageryProvider({ url: im.url(live.date), maximumLevel: im.max, credit: new Cesium.Credit("NASA EOSDIS GIBS") }));
  viewer.scene.requestRender();
}
async function terrain() {
  if (!viewer) return;
  try { viewer.scene.setTerrain(live.terrain && ionToken ? Cesium.Terrain.fromWorldTerrain() : new Cesium.Terrain(Promise.resolve(new Cesium.EllipsoidTerrainProvider()))); }
  catch { live.terrain = false; sync(); }
}
async function bldgs() {
  if (!viewer) return;
  if (buildings) { viewer.scene.primitives.remove(buildings); buildings = null; }
  if (live.bldg && ionToken) { try { buildings = viewer.scene.primitives.add(await Cesium.createOsmBuildingsAsync()); } catch { live.bldg = false; sync(); } }
  viewer.scene.requestRender();
}
function select(code, fly) {
  S.sel = code; save(); panel();
  if (!viewer) return;
  if (outline) { viewer.dataSources.remove(outline, true); outline = null; }
  const f = FEATURES.find((x) => x.id === code);
  if (f) Cesium.GeoJsonDataSource.load(f, { stroke: Cesium.Color.fromCssColorString("#D6A34D"), fill: Cesium.Color.fromCssColorString("#D6A34D").withAlpha(0.08), strokeWidth: 2 }).then((ds) => { if (S.sel === code && viewer) { outline = ds; viewer.dataSources.add(ds); viewer.scene.requestRender(); } });
  const at = CENTER[code]; if (!at) return;
  // @ts-ignore
  const area = f && window.d3 ? window.d3.geoArea(f) * 6371 ** 2 : 1e4; // km²
  const h = Math.max(4e5, Math.min(9e6, Math.sqrt(area) * 3500));
  viewer.camera.flyTo({ destination: Cesium.Cartesian3.fromDegrees(at[0], at[1], h), duration: fly && !REDUCED ? 2 : 0 });
}
function panel() {
  const el = $("#lv-panel"); if (!el) return; const c = S.sel, info = c && CTRY.get(c);
  el.innerHTML = c ? `<div class="ph"><span class="kicker">${esc(info?.geo?.sub ? `Asia · ${info.geo.sub}` : info?.geo?.continent || "")}</span><h2>${esc(nameOf(c))}</h2></div>
    ${info?.capital ? `<dl class="kv"><dt>Capital</dt><dd>${esc(info.capital)}</dd></dl>` : ""}
    <div class="actions">${info && !info.noWb ? `<a class="btn" href="/terminal/countries" data-page="country">Country Intelligence →</a>` : `<p class="muted">${esc(info?.noWb || "No World Bank data.")}</p>`}<a class="btn" href="/terminal/global-macro" data-page="earth">Global Macro Earth →</a></div>`
    : `<div class="ph"><span class="kicker">3D Live Earth</span><h2>Select a country</h2></div><p class="muted">Click the globe or search. Drag to rotate, scroll to zoom, right-drag or Ctrl-drag to tilt.</p>`;
}
document.addEventListener("click", async (e) => {
  const t = /** @type {HTMLElement} */ (e.target); if (!t.closest?.("#lv-img, #lv-terrain, #lv-bldg")) return;
  const b = t.closest("[data-img]"); if (b) { live.imagery = b.getAttribute("data-img"); sync(); imagery(); }
});
document.addEventListener("change", async (e) => {
  const t = /** @type {HTMLInputElement} */ (e.target);
  if (t.id === "lv-date") { live.date = t.value || yesterday(); sync(); imagery(); }
  if (t.id === "lv-terrain") { live.terrain = t.checked; await terrain(); }
  if (t.id === "lv-bldg") { live.bldg = t.checked; await bldgs(); }
  if (t.id === "lv-search") { const c = [...CTRY.values()].find((x) => x.name.toLowerCase() === t.value.trim().toLowerCase()); t.value = ""; if (c) select(c.iso3, true); }
});
