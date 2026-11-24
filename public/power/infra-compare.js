// @ts-check
/* Historical imagery comparison (§83): two synchronized MapLibre maps — swipe or side-by-side — each with its own imagery
 * layer and acquisition date. Free sources only (NASA GIBS WMS, USGS NAIP). Imagery is archival, not live; no project
 * status or completion is ever inferred from it. Cloud cover, season, sun/moon angle and resolution limits apply. */
import { loadMapLibre, GIBS_WMS, CREDIT } from "./infra-map.js";

const DAY = 86400000, iso = (t) => new Date(t).toISOString().slice(0, 10);
/** Imagery catalogue. `res` = approximate native ground resolution; `z` = native max zoom (beyond it pixels are enlarged). */
export const IMAGERY = {
  viirs: { label: "VIIRS SNPP true colour (daily)", res: "≈250 m", z: 9, gibs: "VIIRS_SNPP_CorrectedReflectance_TrueColor", fmt: "image/jpeg", dated: true, from: "2015-11-24", credit: "NASA GIBS / VIIRS SNPP Corrected Reflectance", caveat: "Daily swath composite — clouds, smoke and swath gaps are common; pick several dates." },
  modis: { label: "MODIS Terra true colour (daily)", res: "≈250 m", z: 9, gibs: "MODIS_Terra_CorrectedReflectance_TrueColor", fmt: "image/jpeg", dated: true, from: "2000-02-24", credit: "NASA GIBS / MODIS Terra Corrected Reflectance", caveat: "Daily, 250 m: regional land-use change only; individual buildings are not resolvable." },
  dnb: { label: "VIIRS Day/Night Band night lights (daily)", res: "≈750 m", z: 8, gibs: "VIIRS_SNPP_DayNightBand_ENCC", fmt: "image/png", dated: true, from: "2016-11-30", credit: "NASA GIBS / VIIRS SNPP Day/Night Band (ENCC)", caveat: "Nightly; affected by moonlight, clouds, snow, aurora and stray light. Rendered image, not calibrated radiance." },
  bm2016: { label: "VIIRS Black Marble night lights — 2016 composite", res: "≈500 m", z: 8, gibs: "VIIRS_Black_Marble", fmt: "image/png", dated: false, fixed: "2016 (annual composite)", credit: "NASA Black Marble 2016 via GIBS", caveat: "Annual cloud-free composite — a single point in time, not a series." },
  cl2012: { label: "VIIRS City Lights — 2012 composite", res: "≈750 m", z: 8, gibs: "VIIRS_CityLights_2012", fmt: "image/jpeg", dated: false, fixed: "2012 (composite)", credit: "NASA Earth Observatory City Lights 2012 via GIBS", caveat: "Composite of April and October 2012 nights." },
  naip: { label: "USDA NAIP aerial (most recent cached)", res: "≈1 m", z: 16, tiles: "https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}", dated: false, fixed: "2017–2021 depending on state (USGS cache, June 2024)", credit: CREDIT.naip, caveat: "Contiguous US only. One acquisition per area — no date choice in this free cache, so it cannot show change by itself." },
};
export function sourceFor(id, date) {
  const L = IMAGERY[id]; if (!L) throw new Error(`unknown imagery ${id}`);
  return L.tiles ? { type: "raster", tiles: [L.tiles], tileSize: 256, maxzoom: L.z, attribution: L.credit } : { type: "raster", tiles: [GIBS_WMS(L.gibs, L.dated ? date : "", L.fmt)], tileSize: 256, maxzoom: L.z, attribution: L.credit };
}
/** Clamp a requested date to the layer's archive (GIBS daily layers lag a few days behind real time). */
export function clampDate(id, d, now = Date.now()) { const L = IMAGERY[id]; if (!L?.dated) return ""; const lo = Date.parse(L.from), hi = now - 2 * DAY, t = Date.parse(d); return iso(Math.min(hi, Math.max(lo, Number.isFinite(t) ? t : hi))); }

export async function openCompare(host, o, onClose) {
  const ml = await loadMapLibre();
  const now = Date.now(), S = { mode: o.mode || "swipe", a: o.a || "viirs", b: o.b || "viirs", da: clampDate(o.a || "viirs", o.before || iso(now - 365 * DAY)), db: clampDate(o.b || "viirs", o.after || iso(now - 3 * DAY)), x: 0.5 };
  const box = document.createElement("div"); box.className = "cmp"; host.append(box);
  const opts = Object.entries(IMAGERY).map(([k, L]) => `<option value="${k}">${L.label} · ${L.res}</option>`).join("");
  box.innerHTML = `<div class="cmpbar"><b>Historical imagery comparison</b>
      <label>Before <select data-c="a">${opts}</select><input type="date" data-c="da"></label>
      <label>After <select data-c="b">${opts}</select><input type="date" data-c="db"></label>
      <span class="seg"><button data-m="swipe">Swipe</button><button data-m="side">Side by side</button></span><button data-x title="Close comparison">✕ Close</button></div>
    ${o.milestones?.length ? `<div class="cmpms">Milestones: ${o.milestones.map((m) => `<button data-ms="${m.date}" title="${m.title.replace(/"/g, "&quot;")}">${m.date} · ${m.title.slice(0, 48)}</button>`).join("")}<span class="muted">click = set After to that date, Before to one year earlier</span></div>` : ""}
    <div class="cmpstage"><div class="cmpA"></div><div class="cmpB"></div><div class="cmpline" role="slider" aria-label="Swipe position" tabindex="0"></div><span class="cmpl cmpla"></span><span class="cmpl cmplb"></span></div>
    <div class="cmpnote muted"></div>`;
  const elA = /** @type {HTMLElement} */ (box.querySelector(".cmpA")), elB = /** @type {HTMLElement} */ (box.querySelector(".cmpB")), line = /** @type {HTMLElement} */ (box.querySelector(".cmpline")), stage = /** @type {HTMLElement} */ (box.querySelector(".cmpstage"));
  const style = (id, date) => ({ version: 8, sources: { img: sourceFor(id, date), states: { type: "geojson", data: o.states }, pts: { type: "geojson", data: { type: "FeatureCollection", features: (o.points || []).slice(0, 20000).map((p) => ({ type: "Feature", properties: { c: p.color }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })) } } },
    layers: [{ id: "bg", type: "background", paint: { "background-color": "#05080d" } }, { id: "img", type: "raster", source: "img" }, { id: "states", type: "line", source: "states", paint: { "line-color": "rgba(255,255,255,.8)", "line-width": 1 } }, { id: "pts", type: "circle", source: "pts", minzoom: 6, paint: { "circle-radius": 3, "circle-color": ["get", "c"], "circle-stroke-color": "#fff", "circle-stroke-width": 0.8, "circle-opacity": 0.9 } }] });
  const mk = (el, id, d) => new ml.Map({ container: el, style: /** @type {any} */ (style(id, d)), center: o.center, zoom: o.zoom ?? 5, maxZoom: 17, attributionControl: false });
  const A = mk(elA, S.a, S.da), B = mk(elB, S.b, S.db); B.addControl(new ml.AttributionControl({ compact: true }), "bottom-right"); A.addControl(new ml.NavigationControl({ visualizePitch: false }), "top-left");
  let lock = false; const sync = (src, dst) => () => { if (lock) return; lock = true; dst.jumpTo({ center: src.getCenter(), zoom: src.getZoom(), bearing: src.getBearing(), pitch: src.getPitch() }); lock = false; note(); };
  A.on("move", sync(A, B)); B.on("move", sync(B, A));
  const errs = { a: 0, b: 0 }; A.on("error", () => { errs.a++; note(); }); B.on("error", () => { errs.b++; note(); });
  function layout() {
    box.querySelectorAll("[data-m]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-m") === S.mode)));
    stage.classList.toggle("side", S.mode === "side");
    elB.style.clipPath = S.mode === "swipe" ? `inset(0 0 0 ${S.x * 100}%)` : ""; line.style.left = `${S.x * 100}%`; line.hidden = S.mode !== "swipe";
    requestAnimationFrame(() => { A.resize(); B.resize(); });
  }
  const lab = (id, d) => `${IMAGERY[id].label} — ${IMAGERY[id].dated ? `acquired ${d}` : IMAGERY[id].fixed}`;
  function note() {
    /** @type {HTMLElement} */ (box.querySelector(".cmpla")).textContent = `Before: ${lab(S.a, S.da)}`; /** @type {HTMLElement} */ (box.querySelector(".cmplb")).textContent = `After: ${lab(S.b, S.db)}`;
    const z = A.getZoom(), over = [S.a, S.b].filter((k) => z > IMAGERY[k].z + 1).map((k) => IMAGERY[k].label);
    /** @type {HTMLElement} */ (box.querySelector(".cmpnote")).innerHTML = `${[...new Set([S.a, S.b])].map((k) => `${IMAGERY[k].label}: ${IMAGERY[k].caveat}`).join(" · ")}${over.length ? ` <span class="warn">Zoomed past native resolution of ${over.join(", ")} — pixels are enlarged, no extra detail.</span>` : ""}${errs.a + errs.b ? ` <span class="warn">${errs.a + errs.b} tile requests failed (no imagery for that date/area, or the source is unreachable).</span>` : ""} Imagery is archival, not live. Differences can come from clouds, season, sun or moon angle and processing; no operational status or completion is inferred.`;
  }
  function setLayer(side) { const m = side === "a" ? A : B, id = S[side], d = side === "a" ? S.da : S.db; errs[side] = 0; m.setStyle(/** @type {any} */ (style(id, d)), { diff: false }); note(); }
  function sync0() { for (const [k, v] of Object.entries({ a: S.a, b: S.b, da: S.da, db: S.db })) { const el = /** @type {HTMLInputElement} */ (box.querySelector(`[data-c=${k}]`)); el.value = v; } for (const [k, d] of [["a", "da"], ["b", "db"]]) /** @type {HTMLInputElement} */ (box.querySelector(`[data-c=${d}]`)).disabled = !IMAGERY[S[k]].dated; }
  box.addEventListener("change", (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target), k = t.getAttribute("data-c"); if (!k) return;
    if (k === "a" || k === "b") { S[k] = t.value; const d = k === "a" ? "da" : "db"; S[d] = clampDate(t.value, S[d] || iso(now - 3 * DAY)); setLayer(k); }
    else { S[k] = clampDate(k === "da" ? S.a : S.b, t.value); setLayer(k === "da" ? "a" : "b"); }
    sync0();
  });
  box.addEventListener("click", (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    const m = t.closest("[data-m]"); if (m) { S.mode = m.getAttribute("data-m") || "swipe"; layout(); return; }
    const ms = t.closest("[data-ms]"); if (ms) { const d = ms.getAttribute("data-ms") || ""; S.db = clampDate(S.b, d); S.da = clampDate(S.a, iso(Date.parse(d) - 365 * DAY)); setLayer("a"); setLayer("b"); sync0(); return; }
    if (t.closest("[data-x]")) api.close();
  });
  let drag = false; const mv = (e) => { if (!drag) return; const r = stage.getBoundingClientRect(); S.x = Math.min(0.98, Math.max(0.02, (e.clientX - r.left) / r.width)); layout(); };
  line.addEventListener("pointerdown", (e) => { drag = true; line.setPointerCapture(e.pointerId); }); line.addEventListener("pointermove", mv); line.addEventListener("pointerup", () => (drag = false));
  line.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { S.x = Math.min(0.98, Math.max(0.02, S.x + (e.key === "ArrowLeft" ? -0.05 : 0.05))); layout(); } });
  sync0(); layout(); note();
  const api = { close() { A.remove(); B.remove(); box.remove(); onClose?.(); }, state: S };
  return api;
}
