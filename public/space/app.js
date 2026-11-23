// @ts-check
/* Space shell: routes (/terminal/space[/satellites|/solar-system]), shared clock, panels, time + camera bars.
 * Each scene is created on entry and fully disposed on exit (separate renderers and coordinate systems). */
import { createClock } from "./clock.js";
import { DEG, epochMs, norm, periodMin, staleness } from "./frames.js";

const $ = (s) => /** @type {HTMLElement} */ (document.querySelector(s));
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const KEY = "simba.space.v1";
const state = (() => { let v = {}; try { v = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {} return Object.assign({ sel: null, planet: "Earth", save() { try { localStorage.setItem(KEY, JSON.stringify({ sel: state.sel, planet: state.planet })); } catch {} } }, v); })();
const clock = createClock();
const RATES = { earth: [[1, "1×"], [10, "10×"], [100, "100×"], [1000, "1,000×"]], solar: [[1, "1×"], [3600, "1 h/s"], [86400, "1 day/s"], [864000, "10 days/s"], [2592000, "30 days/s"]] };
let mode = location.pathname.endsWith("/solar-system") ? "solar" : "earth", scene = null, uiTimer = 0;
const tip = $("#tip");
const fmtUtc = (ms) => new Date(ms).toISOString().replace("T", " ").slice(0, 19) + " UTC";
const ago = (ms) => { const h = Math.abs(ms) / 3600000; return h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} days`; };

/* ---------- mode switching ---------- */
async function enter(m, push = true) {
  mode = m; if (push) history.pushState({}, "", m === "solar" ? "/terminal/space/solar-system" : "/terminal/space/satellites");
  document.querySelectorAll("#modes button").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-mode") === m)));
  document.title = `${m === "solar" ? "Solar System" : "Earth Orbit"} · Simba Fund Space`;
  const host = $("#scene"); host.classList.add("fading");
  if (scene) { try { scene.dispose(); } catch {} scene = null; }
  host.innerHTML = `<p class="loading">Loading ${m === "solar" ? "Solar System" : "Earth and satellite data"}…</p>`;
  clock.setRate(m === "solar" ? 86400 : 1);
  $("#search-wrap").hidden = m !== "earth"; left(); right(); bottom();
  try {
    if (!webgl()) throw new Error("This browser or device does not provide WebGL, which the 3D scenes need.");
    host.innerHTML = "";
    if (m === "earth") { const { createEarthScene } = await import("./earth.js"); scene = await createEarthScene(host, { clock, state, ui: earthUi }); if (state.sel) waitSelect(state.sel); }
    else { const { createSolarScene } = await import("./solar.js"); scene = await createSolarScene(host, { clock, ui: solarUi }); scene.flyTo(state.planet || "Earth"); }
  } catch (e) {
    host.innerHTML = `<div class="fail"><p><b>The 3D scene could not start.</b></p><p class="muted">${esc(/** @type {any} */ (e)?.message || e)}</p><p class="muted">The 3D engine (Three.js) and satellite.js are hosted with this site; this usually means WebGL is unavailable or disabled.</p></div>`;
  }
  host.classList.remove("fading"); left(); right(); bottom();
}
const webgl = () => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } };
function waitSelect(norad, tries = 0) { if (!scene || mode !== "earth") return; if (scene.selectNorad(norad)) return; if (tries < 40) setTimeout(() => waitSelect(norad, tries + 1), 500); }
addEventListener("popstate", () => enter(location.pathname.endsWith("/solar-system") ? "solar" : "earth", false));

/* ---------- Earth Orbit UI ---------- */
const earthUi = {
  status: () => left(), searchIndex: () => {}, selected: () => { right(); bottom(); },
  hover(name, pos) { if (!name) { tip.hidden = true; return; } const b = $("#scene").getBoundingClientRect(); tip.textContent = name; tip.hidden = false; tip.style.left = `${b.left + pos.x + 12}px`; tip.style.top = `${b.top + pos.y + 12}px`; },
};
function left() {
  const el = $("#left");
  if (mode === "solar") {
    el.innerHTML = `<h3>Bodies</h3><div class="list">${["Sun", "Mercury", "Venus", "Earth", "Moon", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune"].map((n) => `<button data-planet="${n}" aria-pressed="${scene?.selected === n}">${n}</button>`).join("")}</div>
      <h3>Scale</h3><div class="seg">${scene ? Object.entries(scene.scales).map(([k, s]) => `<button data-scale="${k}" aria-pressed="${scene.scale === k}">${esc(s.label)}</button>`).join("") : ""}</div>
      <p class="note">${scene ? esc(scene.scales[scene.scale].note) : ""}</p>
      <h3>Orbits</h3><label class="tog"><input type="checkbox" id="orbits" checked> Show planetary orbits</label>
      <p class="note">Positions: JPL approximate Keplerian elements (Standish, valid 1800–2050), including eccentricity and inclination — not a precise JPL DE ephemeris. Moon: low-precision series; its distance from Earth is exaggerated for visibility. Earth texture: NASA Blue Marble (GIBS); other planets use representative colours, not imagery.</p>`;
    return;
  }
  const meta = scene?.meta || {}, groups = scene?.groups || {};
  el.innerHTML = `<h3>Featured</h3><button class="btn wide gold" data-act="iss">Follow ISS</button>
    <h3>Categories</h3>${Object.entries(groups).map(([g, v]) => { const m = meta[g] || {}; return `<label class="tog cat"><input type="checkbox" data-group="${g}" ${v.on ? "checked" : ""}><i style="background:${v.color}"></i>${esc(v.label)} <span class="muted">${m.loading ? "loading…" : m.error && !m.loaded ? "unavailable" : m.count ?? ""}</span></label>${m.stale ? `<p class="warn">Showing last good ${esc(v.label)} data (${esc(m.error)}).</p>` : ""}${m.error && !m.loaded ? `<p class="warn">${esc(v.label)}: ${esc(m.error)}</p>` : ""}`; }).join("")}
    ${groups.starlink?.on && innerWidth < 760 ? `<p class="note">Mobile: showing one in three Starlink markers.</p>` : ""}
    <h3>Filter markers</h3><input id="filter" placeholder="Name or NORAD ID" aria-label="Filter satellites by name or NORAD ID"><button class="btn" data-act="reset-filters">Reset filters</button>
    <p class="note">Markers are symbols: their size does not represent satellite size.</p>
    <p class="src">Orbital elements: <a href="https://celestrak.org/NORAD/elements/" target="_blank" rel="noopener">CelesTrak</a> GP data, cached ≤ 2 h. Propagation: satellite.js 5.0.0 (SGP4/SDP4). Renderer: Simba Fund on Three.js r160. Imagery: NASA Blue Marble via GIBS (static composite, not live)${scene?.textureFailed ? " — could not load; plain globe shown" : ""}.</p>`;
}
function right() {
  const el = $("#right"); if (!el) return;
  if (mode === "solar") {
    const n = scene?.selected; if (!n) { el.innerHTML = `<p class="muted">Select a body.</p>`; return; }
    const i = scene.info(n, clock.now()), r2 = (v, d = 3) => (v == null ? "—" : v.toFixed(d));
    el.innerHTML = `<div class="ph"><span class="kicker">${n === "Sun" ? "Star" : n === "Moon" ? "Earth's Moon" : "Planet"}</span><h2>${n}</h2></div>
      <dl class="kv"><dt>Mean radius</dt><dd>${Math.round(i.radius).toLocaleString()} km</dd>${i.helio != null ? `<dt>Distance from Sun</dt><dd>${r2(i.helio)} AU</dd>` : ""}${n !== "Earth" && n !== "Sun" ? `<dt>Distance from Earth</dt><dd>${r2(i.fromEarth, n === "Moon" ? 5 : 3)} AU</dd>` : ""}
      ${i.period ? `<dt>Orbital period</dt><dd>${r2(i.period, 1)} days</dd>` : ""}${i.a ? `<dt>Semi-major axis</dt><dd>${r2(i.a, 4)} AU</dd><dt>Eccentricity</dt><dd>${r2(i.e, 4)}</dd><dt>Inclination (ecliptic)</dt><dd>${r2(Math.abs(i.i) < 0.005 ? 0 : i.i, 2)}°</dd>` : ""}
      ${i.rot ? `<dt>Rotation period</dt><dd>${Math.abs(i.rot).toLocaleString()} h${i.rot < 0 ? " (retrograde)" : ""}</dd><dt>Axial tilt</dt><dd>${i.tilt}°</dd>` : ""}<dt>Simulation time</dt><dd>${fmtUtc(clock.now())}</dd></dl>
      <div class="actions"><button class="btn" data-act="p-fly">Fly to</button><button class="btn" data-act="p-follow">${scene.following ? "Stop following" : "Follow"}</button><button class="btn" data-act="p-close">Close-up</button><button class="btn" data-act="p-overview">System overview</button></div>
      <p class="src">Approximate elements (JPL/Standish); positions are not precise ephemerides.</p>`;
    return;
  }
  const r = scene?.selected, s = scene?.state;
  if (!r) { el.innerHTML = `<div class="ph"><span class="kicker">Earth Orbit</span><h2>Select a satellite</h2></div><p class="muted">Click a marker, search above, or use <b>Follow ISS</b>. Drag to rotate, scroll or pinch to zoom, right-drag or Ctrl-drag to tilt.</p>`; return; }
  const m = scene.meta[r.group] || {}, st = staleness(r.epoch, clock.now()), ms = clock.now();
  const speed = s ? norm(s.vel) : null, alt = s ? s.geo.alt : null;
  el.innerHTML = `<div class="ph"><span class="kicker">${esc(scene.groups[r.group].label)}</span><h2>${esc(r.name)}</h2></div>
    <div class="sec">Identity</div><dl class="kv"><dt>NORAD ID</dt><dd>${r.norad}</dd><dt>International designator</dt><dd>${esc(r.intl || "—")}</dd><dt>Category</dt><dd>${esc(scene.groups[r.group].label)}</dd></dl>
    <div class="sec">Orbit (calculated, SGP4)</div><dl class="kv"><dt>Altitude</dt><dd>${alt != null ? `${alt.toFixed(1)} km` : "—"}</dd><dt>Speed (inertial)</dt><dd>${speed != null ? `${speed.toFixed(3)} km/s` : "—"}</dd>
      <dt>Inclination</dt><dd>${r.i.toFixed(2)}°</dd><dt>Period (approx.)</dt><dd>${periodMin(r.n).toFixed(1)} min</dd>
      <dt>Latitude / longitude</dt><dd>${s ? `${(s.geo.lat / DEG).toFixed(2)}°, ${(s.geo.lon / DEG).toFixed(2)}°` : "—"}</dd><dt>Element epoch</dt><dd>${esc(r.epoch.slice(0, 19).replace("T", " "))} UTC</dd></dl>
    ${s ? "" : `<p class="warn">Propagation failed at this time (the object may have decayed or the elements are unusable).</p>`}
    <div class="sec">Data</div><dl class="kv"><dt>Source</dt><dd><a href="${esc(m.url || "https://celestrak.org")}" target="_blank" rel="noopener">CelesTrak</a></dd><dt>Retrieved</dt><dd>${m.retrieved ? fmtUtc(Date.parse(m.retrieved)) : "—"}</dd><dt>Simulation time</dt><dd>${fmtUtc(ms)}</dd>
      <dt>Element age</dt><dd class="${st.level === "ok" ? "" : "warn"}">${ago(st.days * 86400000)} ${st.days < 0 ? "before epoch" : "after epoch"} (${st.level})</dd></dl>
    ${st.level !== "ok" ? `<p class="warn">Elements are ${st.level}: propagated positions become less accurate with distance from the epoch${r.group === "stations" ? ", and stations manoeuvre (reboosts)" : ""}.</p>` : r.group === "stations" ? `<p class="note">Stations manoeuvre; predictions can drift after a reboost until new elements are published.</p>` : ""}
    <div class="sec">Actions</div><div class="actions">
      <button class="btn" data-cam="follow">${scene.following ? "Following" : "Follow satellite"}</button><button class="btn" data-cam="orbit">View full orbit</button><button class="btn" data-cam="close">Zoom to satellite</button>
      <button class="btn" data-act="pin">Keep this orbit</button><button class="btn" data-act="unpin">Clear kept orbits</button><button class="btn" data-cam="earth">Return to Earth</button></div>
    <p class="note">Close-up shows a labelled marker, not a 3D model of the spacecraft.</p>`;
}
function bottom() {
  const el = $("#bottom");
  el.innerHTML = `<div class="grp"><span class="utc" id="utc">${fmtUtc(clock.now())}</span>
      <button class="btn" data-time="toggle" aria-label="${clock.playing ? "Pause" : "Play"}">${clock.playing ? "❚❚ Pause" : "▶ Play"}</button><button class="btn" data-time="now">Reset to now</button>
      <select id="rate" aria-label="Simulation speed">${RATES[mode].map(([v, l]) => `<option value="${v}" ${clock.rate === v ? "selected" : ""}>${l}</option>`).join("")}</select>
      <label class="scrub">−3 d <input type="range" id="scrub" min="-72" max="72" step="1" value="${Math.round(clock.offsetFromWall() / 3600000)}" aria-label="Time offset in hours"> +3 d</label>
      <span id="twarn" class="warn"></span></div>
    ${mode === "earth" ? `<div class="grp"><label class="tog"><input type="checkbox" id="o-orbit" checked> Orbit</label><label class="tog"><input type="checkbox" id="o-track"> Show Ground Track</label>
      <select id="o-frame" aria-label="Orbit display frame"><option value="inertial">Orbit frame: inertial (closed orbit)</option><option value="fixed">Orbit frame: Earth-fixed (path over ground)</option></select></div>
      <div class="grp cam"><button class="btn" data-cam="earth">Earth overview</button><button class="btn" data-cam="orbit">Full orbit</button><button class="btn" data-cam="follow">Follow</button><button class="btn" data-cam="close">Close-up</button><button class="btn" data-cam="free">Free camera</button></div>`
      : `<div class="grp cam"><button class="btn" data-act="p-overview">Reset view</button></div>`}`;
}
function tick() {
  const u = $("#utc"); if (u) u.textContent = `${fmtUtc(clock.now())}${clock.rate !== 1 ? ` · ${RATES[mode].find((r) => r[0] === clock.rate)?.[1] || clock.rate + "×"}` : ""}`;
  const w = $("#twarn"), off = clock.offsetFromWall() / 86400000, r = mode === "earth" ? scene?.selected : null;
  if (w) w.textContent = r && staleness(r.epoch, clock.now()).level === "stale" ? "Selected elements are stale for this time — positions unreliable." : mode === "earth" && Math.abs(off) > 7 ? `Simulation is ${Math.abs(off).toFixed(0)} days from now: SGP4 accuracy degrades.` : "";
  if ((mode === "earth" && scene?.selected || mode === "solar") && !$("#right").matches(":hover")) right(); // never redraw under the pointer (would swallow clicks)
}

/* ---------- events ---------- */
document.addEventListener("click", (e) => {
  const t = /** @type {HTMLElement} */ (e.target);
  const md = t.closest("[data-mode]"); if (md) { const m = md.getAttribute("data-mode"); if (m !== mode) enter(m); return; }
  const tm = t.closest("[data-time]");
  if (tm) { const a = tm.getAttribute("data-time"); if (a === "toggle") clock.playing ? clock.pause() : clock.play(); else { clock.reset(); } bottom(); return; }
  const cam = t.closest("[data-cam]"); if (cam && mode === "earth") { scene?.camera(cam.getAttribute("data-cam")); setTimeout(right, 50); return; }
  const act = t.closest("[data-act]")?.getAttribute("data-act");
  if (act === "iss" && scene) { if (scene.selectNorad(25544)) scene.camera("follow"); else { scene.setGroup("stations", true); setTimeout(() => { if (scene?.selectNorad(25544)) scene.camera("follow"); }, 2500); } return; }
  if (act === "reset-filters" && scene) { scene.setFilter(""); for (const [g, v] of Object.entries(scene.groups)) scene.setGroup(g, g !== "starlink"); left(); return; }
  if (act === "pin") return scene?.pin(); if (act === "unpin") return scene?.clearPins();
  if (act === "p-fly") return scene?.flyTo(scene.selected); if (act === "p-close") return scene?.closeUp(); if (act === "p-overview") return scene?.overview();
  if (act === "p-follow") { scene?.follow(!scene.following); setTimeout(right, 1500); return; }
  const pl = t.closest("[data-planet]"); if (pl && scene) { state.planet = pl.getAttribute("data-planet"); state.save(); scene.flyTo(state.planet); left(); return; }
  const sc = t.closest("[data-scale]"); if (sc && scene) { scene.setScale(sc.getAttribute("data-scale")); left(); return; }
  const hit = t.closest("[data-hit]"); if (hit && scene) { scene.selectNorad(Number(hit.getAttribute("data-hit"))); $("#results").hidden = true; /** @type {HTMLInputElement} */ ($("#search")).value = ""; scene.camera("follow"); }
});
document.addEventListener("change", (e) => {
  const t = /** @type {HTMLInputElement} */ (e.target);
  if (t.matches("[data-group]")) { scene?.setGroup(t.getAttribute("data-group"), t.checked); left(); }
  if (t.id === "rate") clock.setRate(Number(t.value));
  if (t.id === "o-orbit") scene?.setOrbit(t.checked); if (t.id === "o-track") scene?.setTrack(t.checked); if (t.id === "o-frame") scene?.setFrame(t.value);
  if (t.id === "orbits") scene?.setOrbits(t.checked);
});
document.addEventListener("input", (e) => {
  const t = /** @type {HTMLInputElement} */ (e.target);
  if (t.id === "filter") scene?.setFilter(t.value);
  if (t.id === "scrub") { clock.set(Date.now() + Number(t.value) * 3600000); }
  if (t.id === "search") {
    const q = t.value.trim().toLowerCase(), res = $("#results");
    if (!q || !scene?.recs) { res.hidden = true; return; }
    const hits = scene.recs.filter((r) => r.name.toLowerCase().includes(q) || String(r.norad).startsWith(q)).slice(0, 12);
    res.innerHTML = hits.length ? hits.map((r) => `<button data-hit="${r.norad}">${esc(r.name)} <span class="muted">${r.norad} · ${esc(scene.groups[r.group].label)}</span></button>`).join("") : `<p class="muted">No loaded satellite matches. Enable Starlink or other categories to search them.</p>`;
    res.hidden = false;
  }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") { $("#results").hidden = true; } });
$("#panel-toggle").addEventListener("click", () => document.body.classList.toggle("panel-closed"));
const solarUi = { selected: () => { left(); right(); } };
uiTimer = window.setInterval(tick, 500);
enter(mode, false);
export { epochMs };
