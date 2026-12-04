// @ts-check
/* 3D Flight Tracker — live aircraft from The OpenSky Network on a Three.js globe (self-hosted r160). If OpenSky cannot
 * be reached, aircraft are SIMULATED along real (2014) routes of the tracked airlines and labelled as such. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { $, badge, esc, f, note, src } from "/eqd/ui.js";
import { byIcao, byId } from "/commerce/entities.js";
import { airlines as loadAirlines, airportIndex, opensky, routes } from "/commerce/data.js";
import { AIRLINES, picnActions } from "./common.js";

const D = Math.PI / 180, R0 = 1;
const toV = (lon, lat, r = R0) => new THREE.Vector3(r * Math.cos(lat * D) * Math.cos(lon * D), r * Math.sin(lat * D), -r * Math.cos(lat * D) * Math.sin(lon * D));
const COLORS = { DAL: "#C2185B", UAL: "#1565C0", AAL: "#9E9E9E", SWA: "#EF6C00", ASA: "#00897B", JBU: "#5E35B1" };
const TEX = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=BlueMarble_ShadedRelief_Bathymetry&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=2048&HEIGHT=1024&FORMAT=image/jpeg";
/** Simulated aircraft on great circles of real routes (labelled). */
export function simulate(R, A, n = 900, seed = 3) {
  let a = seed; const u = () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296), out = [];
  for (const al of AIRLINES) { const rs = R.airlines[al.iata] || []; const k = Math.round(n / AIRLINES.length); for (let i = 0; i < k && rs.length; i++) { const [s, d] = rs[Math.floor(u() * rs.length)], p = A.map.get(s), q = A.map.get(d); if (!p || !q) continue; const t = 0.1 + 0.8 * u(), v = toV(p.lon, p.lat).lerp(toV(q.lon, q.lat), t).normalize(); const lat = Math.asin(v.y) / D, lon = Math.atan2(-v.z, v.x) / D; out.push([`sim${out.length}`, `${al.icao}${100 + Math.floor(u() * 8900)}`, "United States", +lon.toFixed(3), +lat.toFixed(3), 9000 + Math.round(u() * 3000), false, 230, 0, `${s}→${d}`]); } }
  return out;
}
export async function mount(root, q) {
  root.innerHTML = `<section class="card"><header><h2>3D Flight Tracker</h2><span id="mode">${badge("loading")}</span></header>
    <div class="row"><label class="muted">Airline <select id="flt"><option value="">All aircraft</option>${AIRLINES.map((a) => `<option value="${a.icao}">${esc(a.name)}</option>`).join("")}<option value="TRACKED">Tracked US airlines only</option></select></label><button id="rf">Refresh</button><span class="muted" id="cnt"></span></div>
    <div class="globe" id="g"><div class="ctip" hidden></div><div class="legendbox">${AIRLINES.map((a) => `<span style="color:${COLORS[a.icao]}">●</span> ${a.iata} `).join("")}<span style="color:#cfd8dc">●</span> other</div></div>
    <div id="sel"></div>
    ${note("Positions are ADS-B / Mode S state vectors from The OpenSky Network (community receivers; coverage gaps over oceans and some regions). Callsign prefixes map to airlines by ICAO code. The globe is for orientation — not for navigation or safety use.")}
    <p class="src">Source: The OpenSky Network, opensky-network.org (research / non-commercial use) · Imagery: NASA Blue Marble via GIBS · Airline codes: OpenFlights (ODbL)</p></section>`;
  const [A, R, AL] = await Promise.all([airportIndex(), routes(), loadAirlines()]);
  const host = $("#g", root), tip = /** @type {HTMLElement} */ (host.querySelector(".ctip")), W = () => host.clientWidth, H = () => host.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(W(), H()); host.prepend(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, W() / H(), 0.01, 100); camera.position.copy(toV(-95, 35, 3.2));
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = true; controls.minDistance = 1.15; controls.maxDistance = 7; controls.enablePan = false;
  scene.add(new THREE.AmbientLight(0xffffff, 0.9)); const sun = new THREE.DirectionalLight(0xffffff, 0.9); scene.add(sun);
  const mat = new THREE.MeshPhongMaterial({ color: 0x1b3a55 }); scene.add(new THREE.Mesh(new THREE.SphereGeometry(R0, 96, 64), mat));
  new THREE.TextureLoader().setCrossOrigin("anonymous").load(TEX, (t) => { t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.color.set(0xc0c8d0); mat.needsUpdate = true; }, undefined, () => {});
  try { const w = await (await fetch("/global-macro/world.geo.json")).json(), pts = []; for (const ft of w.features) { const g = ft.geometry; for (const poly of g.type === "Polygon" ? [g.coordinates] : g.coordinates) for (const ring of poly) for (let i = 1; i < ring.length; i++) pts.push(toV(ring[i - 1][0], ring[i - 1][1], 1.001), toV(ring[i][0], ring[i][1], 1.001)); } scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25 }))); } catch {}
  // hubs of tracked airlines
  const hubs = [...new Set(AIRLINES.flatMap((a) => a.hubs))].map((c) => A.map.get(c)).filter(Boolean);
  scene.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(hubs.map((h) => toV(h.lon, h.lat, 1.003))), new THREE.PointsMaterial({ color: 0xffffff, size: 5, sizeAttenuation: false })));
  let all = [], shown = [], pts = null, mode = "live", dead = false, raf = 0;
  const icaoOf = (cs) => cs.slice(0, 3);
  function draw() {
    const v = /** @type {HTMLSelectElement} */ ($("#flt", root)).value, tracked = new Set(AIRLINES.map((a) => a.icao));
    shown = all.filter((r) => !v || (v === "TRACKED" ? tracked.has(icaoOf(r[1])) : icaoOf(r[1]) === v));
    if (pts) { scene.remove(pts); pts.geometry.dispose(); /** @type {any} */ (pts.material).dispose(); }
    const g = new THREE.BufferGeometry(), p = new Float32Array(shown.length * 3), c = new Float32Array(shown.length * 3), col = new THREE.Color();
    shown.forEach((r, i) => { const alt = r[6] ? 1.002 : 1.004 + Math.min(0.012, (r[5] || 0) / 1e6); const x = toV(r[3], r[4], alt); p.set([x.x, x.y, x.z], i * 3); col.set(COLORS[icaoOf(r[1])] || "#cfd8dc"); c.set([col.r, col.g, col.b], i * 3); });
    g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 3.2, sizeAttenuation: false, vertexColors: true })); scene.add(pts);
    $("#cnt", root).textContent = `${shown.length.toLocaleString()} aircraft shown of ${all.length.toLocaleString()}`;
  }
  async function load() {
    $("#mode", root).innerHTML = badge("loading");
    try { const j = await opensky(); all = j.rows; mode = "live"; $("#mode", root).innerHTML = badge(`OpenSky live · ${new Date(j.time * 1000).toISOString().slice(11, 16)} UTC`, "obs"); }
    catch (e) { all = simulate(R, A); mode = "sim"; $("#mode", root).innerHTML = `<b class="warn">SIMULATED aircraft — OpenSky unreachable (${esc(String(/** @type {any} */ (e).message || e))}). Positions are placed on 2014 routes, not real flights.</b>`; }
    draw();
  }
  function pick(e) {
    const b = renderer.domElement.getBoundingClientRect(), v = new THREE.Vector3(), cam = camera.position.clone().normalize(); let best = null, bd = 100;
    for (const r of shown) { v.copy(toV(r[3], r[4])); if (v.dot(cam) < 0.1) continue; v.project(camera); const dx = (v.x * 0.5 + 0.5) * b.width - (e.clientX - b.left), dy = (-v.y * 0.5 + 0.5) * b.height - (e.clientY - b.top), d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; best = r; } }
    return best;
  }
  function info(r) {
    const icao = icaoOf(r[1]), co = byIcao(icao), al = AL.byIcao[icao];
    $("#sel", root).innerHTML = `<h3>${esc(r[1] || r[0])} ${mode === "sim" ? '<span class="warn">(simulated)</span>' : ""}</h3><p>${co ? `<a data-go="airline?co=${co.id}" href="#">${esc(co.name)}</a>` : esc(al?.[1] || "Operator not identified from callsign")} · ${esc(r[2] || "")} · ${f(r[4], 2)}°, ${f(r[3], 2)}° · ${r[6] ? "on ground" : `${r[5] != null ? f(r[5] * 3.281, 0) + " ft" : "alt n/a"}`}${r[7] ? ` · ${f(r[7] * 1.944, 0)} kt` : ""}${r[9] ? ` · ${esc(r[9])}` : ""}</p>${co ? picnActions(co) : ""}`;
  }
  let down = null; const el = renderer.domElement;
  el.addEventListener("pointerdown", (e) => (down = [e.clientX, e.clientY]));
  el.addEventListener("pointerup", (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { const r = pick(e); if (r) info(r); } down = null; });
  el.addEventListener("mousemove", (e) => { const r = pick(e); if (!r) { tip.hidden = true; return; } const b = host.getBoundingClientRect(); tip.hidden = false; tip.style.left = `${Math.min(e.clientX - b.left + 12, W() - 200)}px`; tip.style.top = `${e.clientY - b.top + 12}px`; tip.textContent = `${r[1] || r[0]} · ${byIcao(icaoOf(r[1]))?.name || AL.byIcao[icaoOf(r[1])]?.[1] || ""}`; });
  $("#flt", root).addEventListener("change", draw); $("#rf", root).addEventListener("click", load);
  const pre = byId(q.get("co") || ""); if (pre?.icao) /** @type {HTMLSelectElement} */ ($("#flt", root)).value = pre.icao;
  const ro = new ResizeObserver(() => { camera.aspect = W() / H(); camera.updateProjectionMatrix(); renderer.setSize(W(), H()); }); ro.observe(host);
  const loop = () => { if (dead) return; controls.update(); sun.position.copy(camera.position); renderer.render(scene, camera); raf = requestAnimationFrame(loop); }; loop();
  await load(); const timer = setInterval(() => { if (mode === "live") load(); }, 60000);
  return { dispose() { dead = true; clearInterval(timer); cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); } };
}
