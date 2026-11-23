// @ts-check
/* Earth Orbit scene — Simba Fund's own renderer on Three.js (MIT, self-hosted) + satellite.js SGP4 (MIT, self-hosted)
 * on CelesTrak elements. Scene frame = Earth-fixed (ECF), 1 unit = 1,000 km, Y up (frames.ecfToScene).
 * Positions: SGP4 TEME → ECF by GMST (one rotation), km → units. Stars and Sun are fixed in the inertial frame and
 * rotated into ECF by the current GMST, so day/night and the sky match the simulation time.
 * Orbit line frames: "inertial" = TEME samples rotated by the CURRENT GMST (closed orbit the Earth turns beneath);
 * "earth-fixed" = each sample rotated by its OWN GMST (path relative to the ground). Ground track drawn separately. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/addons/renderers/CSS2DRenderer.js";
import * as satellite from "./vendor/satellite.esm.js";
import { DEG, FIELDS, ecfToGeodetic, ecfToScene, gmst, ommToTle, orbitWindow, periodMin, rowToRec, sunEci, temeToEcf } from "./frames.js";

const EARTH_TEX = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=BlueMarble_ShadedRelief_Bathymetry&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=2048&HEIGHT=1024&FORMAT=image/jpeg";
export const GROUPS = {
  stations: { label: "Space stations", color: "#f2c14e", on: true }, "gps-ops": { label: "GPS", color: "#7fb3ff", on: true },
  weather: { label: "Weather", color: "#7ed6c4", on: true }, resource: { label: "Earth observation", color: "#b9a6ff", on: true },
  starlink: { label: "Starlink", color: "#c8d2da", on: false },
};
const RE = 6.378137, MIN_R = RE + 0.06; // camera never closer than 60 km to the surface
const REDUCED = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const MOBILE = () => innerWidth < 760;
const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);

export async function createEarthScene(host, o) {
  const W = () => host.clientWidth, H = () => host.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(W(), H()); host.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer(); labels.setSize(W(), H()); Object.assign(labels.domElement.style, { position: "absolute", inset: "0", pointerEvents: "none" }); host.appendChild(labels.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#020407");
  const camera = new THREE.PerspectiveCamera(45, W() / H(), 0.0005, 400000); camera.position.set(-14, 9, 26);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = !REDUCED; controls.dampingFactor = 0.08; controls.minDistance = 0.02; controls.maxDistance = 900; controls.zoomSpeed = 1.1;

  // Earth (static in the ECF scene frame), atmosphere rim, stars and Sun light in the inertial frame
  const earthMat = new THREE.MeshPhongMaterial({ color: 0x1f4f7a, shininess: 8, specular: 0x222222 });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(RE, 128, 64), earthMat); scene.add(earth);
  new THREE.TextureLoader().setCrossOrigin("anonymous").load(EARTH_TEX, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; earthMat.map = t; earthMat.color.set(0xffffff); earthMat.needsUpdate = true; o.ui.status(); }, undefined, () => { textureFailed = true; o.ui.status(); });
  let textureFailed = false;
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(RE * 1.025, 96, 48), new THREE.ShaderMaterial({
    transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }",
    fragmentShader: "varying vec3 vN; varying vec3 vV; void main(){ float r = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(0.35,0.62,1.0,1.0)*r*0.9; }",
  })); scene.add(atmo);
  scene.add(new THREE.AmbientLight(0xffffff, 0.12));
  const sunLight = new THREE.DirectionalLight(0xffffff, 2.2); scene.add(sunLight);
  const sky = new THREE.Group(); scene.add(sky);
  { const g = new THREE.BufferGeometry(), a = new Float32Array(4000 * 3); for (let i = 0; i < 4000; i++) { const u = Math.random() * 2 - 1, t = Math.random() * 2 * Math.PI, r = 150000; a.set([r * Math.sqrt(1 - u * u) * Math.cos(t), r * u, r * Math.sqrt(1 - u * u) * Math.sin(t)], i * 3); } g.setAttribute("position", new THREE.BufferAttribute(a, 3)); sky.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.5 }))); }

  // satellite markers: one Points draw call for every object
  const MAX = 16000, posArr = new Float32Array(MAX * 3), colArr = new Float32Array(MAX * 3);
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute("color", new THREE.BufferAttribute(colArr, 3)); geo.setDrawRange(0, 0);
  const dot = (() => { const c = document.createElement("canvas"); c.width = c.height = 32; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.beginPath(); x.arc(16, 16, 13, 0, 7); x.fill(); return new THREE.CanvasTexture(c); })();
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: MOBILE() ? 4 : 5, sizeAttenuation: false, vertexColors: true, map: dot, alphaTest: 0.5, transparent: true })); pts.frustumCulled = false; scene.add(pts);
  // selected object: gold marker + label; generic shape for close-up (clearly labelled as representative)
  const selG = new THREE.Group(); selG.visible = false; scene.add(selG);
  const selDot = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: 0xd6a34d, sizeAttenuation: false, depthTest: true })); selDot.scale.setScalar(0.022); selG.add(selDot);
  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.0008), new THREE.MeshPhongMaterial({ color: 0xd6a34d, emissive: 0x3a2a10 })); selG.add(body);
  const selLabel = document.createElement("div"); selLabel.className = "plabel sel"; const selL = new CSS2DObject(selLabel); selL.position.set(0, 0, 0); selG.add(selL);
  const lineGroup = new THREE.Group(); scene.add(lineGroup); let trackLine = null;

  /** @type {any[]} */ const recs = []; const meta = {};
  let sel = -1, pinned = [], showOrbit = true, showTrack = false, frame = "inertial", filter = "", dead = false, raf = 0, cursor = 0, lastLines = 0, follow = false, anim = null;
  let selState = null, win = null; const selPos = new THREE.Vector3(), prevSel = new THREE.Vector3();
  const prop = (r, ms) => { try { const pv = satellite.propagate(r.satrec, new Date(ms)); return pv && pv.position ? pv : null; } catch { return null; } };
  const visible = (r) => GROUPS[r.group].on && (!filter || r.name.toLowerCase().includes(filter) || String(r.norad) === filter) && !(r.group === "starlink" && MOBILE() && r.norad % 3);
  const hide = (k) => posArr.fill(0, k * 3, k * 3 + 3); // the origin is inside the Earth, so a hidden marker is occluded

  async function loadGroup(g) {
    if (meta[g]?.loaded || meta[g]?.loading) return; meta[g] = { loading: true }; o.ui.status();
    try {
      const res = await fetch(`/api/space/${g}`), j = await res.json();
      if (!res.ok || !j.rows) throw new Error(j.error || `HTTP ${res.status}`);
      if (j.fields.join() !== FIELDS.join()) throw new Error("Unexpected field layout");
      if (dead) return;
      const c = new THREE.Color(GROUPS[g].color);
      for (const row of j.rows) {
        if (recs.length >= MAX) break;
        const r = rowToRec(row); if (recs.some((x) => x.norad === r.norad)) continue;
        const [l1, l2] = ommToTle(r), satrec = satellite.twoline2satrec(l1, l2); if (satrec.error) continue;
        r.group = g; r.satrec = satrec; r.k = recs.length; colArr.set([c.r, c.g, c.b], r.k * 3); recs.push(r);
      }
      geo.setDrawRange(0, recs.length); geo.attributes.color.needsUpdate = true;
      meta[g] = { loaded: true, retrieved: j.retrieved, source: j.source, url: j.url, stale: !!j.stale, error: j.error || null, count: j.rows.length };
    } catch (e) { meta[g] = { error: String(/** @type {any} */ (e).message || e) }; }
    o.ui.status();
  }

  function updateSel(ms) {
    const pv = prop(recs[sel], ms);
    if (!pv) { selState = null; selG.visible = false; return; }
    const ecf = temeToEcf(pv.position, gmst(ms)); selPos.set(...ecfToScene(ecf)); selG.position.copy(selPos); selG.visible = true;
    selState = { ms, ecf, vel: pv.velocity, geo: ecfToGeodetic(ecf) };
  }
  function sample(ms) {
    const make = (r) => ({ r, t0: ms, eci: orbitWindow(r.n, ms).map((t) => { const pv = prop(r, t); return pv ? { t, p: pv.position } : null; }).filter(Boolean) });
    win = make(recs[sel]); win.pins = pinned.filter((i) => i !== sel).map((i) => make(recs[i]));
    if (trackLine) { scene.remove(trackLine); trackLine.geometry.dispose(); trackLine = null; }
    if (showTrack) {
      const v = win.eci.map(({ t, p }) => { const g = ecfToGeodetic(temeToEcf(p, gmst(t))); const s = new THREE.Vector3(Math.cos(g.lat) * Math.cos(g.lon), Math.sin(g.lat), -Math.cos(g.lat) * Math.sin(g.lon)); return s.multiplyScalar(RE * 1.0015); });
      trackLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(v), new THREE.LineDashedMaterial({ color: 0x45b8a9, dashSize: 0.08, gapSize: 0.05 })); trackLine.computeLineDistances(); scene.add(trackLine);
    }
  }
  function drawLines(ms) {
    lineGroup.children.forEach((c) => { /** @type {any} */ const m = c; m.geometry.dispose(); m.material.dispose(); }); lineGroup.clear();
    if (!showOrbit || !win) return;
    const th = gmst(ms), V = (s) => new THREE.Vector3(...ecfToScene(temeToEcf(s.p, frame === "inertial" ? th : gmst(s.t))));
    const add = (w, past, fut) => {
      const a = w.eci.filter((s) => s.t <= ms).map(V), b = w.eci.filter((s) => s.t >= ms).map(V);
      if (a.length > 1) lineGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(a), new THREE.LineBasicMaterial({ color: past, transparent: true, opacity: 0.35 })));
      if (b.length > 1) lineGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(b), new THREE.LineBasicMaterial({ color: fut })));
      if (b.length > 4) { // direction-of-travel arrowhead a short way ahead of the object
        const p = b[3], q = b[4], len = Math.max(0.12, p.length() * 0.02), cone = new THREE.Mesh(new THREE.ConeGeometry(len * 0.35, len, 12), new THREE.MeshBasicMaterial({ color: fut }));
        cone.position.copy(p); cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize()); lineGroup.add(cone);
      }
    };
    add(win, 0xd6a34d, 0xd6a34d); for (const p of win.pins || []) add(p, 0x45b8a9, 0x45b8a9);
  }

  /* ---------- frame loop: chunked propagation (physics) separate from rendering ---------- */
  function loop() {
    if (dead) return;
    const ms = o.clock.now(), th = gmst(ms), d = new Date(ms), n = recs.length, budget = Math.min(n, 2000);
    for (let k = 0; k < budget; k++) {
      const r = recs[cursor]; cursor = (cursor + 1) % n;
      if (!visible(r)) { hide(r.k); continue; }
      let pv; try { pv = satellite.propagate(r.satrec, d); } catch { pv = null; }
      if (!pv || !pv.position) { hide(r.k); continue; }
      const p = temeToEcf(pv.position, th); posArr[r.k * 3] = p.x / 1000; posArr[r.k * 3 + 1] = p.z / 1000; posArr[r.k * 3 + 2] = -p.y / 1000;
    }
    if (budget) geo.attributes.position.needsUpdate = true;
    if (sel >= 0) {
      updateSel(ms);
      if (!win || Math.abs(ms - win.t0) > (periodMin(recs[sel].n) * 60000) / 4) { sample(ms); lastLines = 0; }
      if (performance.now() - lastLines > 200) { lastLines = performance.now(); drawLines(ms); }
      selLabel.textContent = recs[sel].name;
    }
    // inertial sky and Sun rotated into the Earth-fixed scene frame
    sky.rotation.y = -th; const s = temeToEcf(sunEci(ms), th); sunLight.position.set(...ecfToScene({ x: s.x * 1e8, y: s.y * 1e8, z: s.z * 1e8 }));
    // camera: transitions, follow (keeps the user's offset, so dragging re-frames without leaving follow), no clipping
    if (anim) {
      const k = Math.min(1, (performance.now() - anim.t0) / anim.d), e = ease(k), tgt = anim.live ? selPos.clone() : anim.toT;
      const toP = anim.live ? tgt.clone().add(anim.off) : anim.toP;
      camera.position.lerpVectors(anim.fromP, toP, e); controls.target.lerpVectors(anim.fromT, tgt, e);
      if (k >= 1) { follow = !!anim.follow; prevSel.copy(selPos); anim = null; }
    } else if (follow && selG.visible) { camera.position.add(selPos.clone().sub(prevSel)); controls.target.copy(selPos); prevSel.copy(selPos); }
    controls.update();
    if (camera.position.length() < MIN_R) camera.position.setLength(MIN_R);
    renderer.render(scene, camera); labels.render(scene, camera);
    raf = requestAnimationFrame(loop);
  }

  /* ---------- picking in screen space (nearest marker within 10 px) ---------- */
  const v = new THREE.Vector3();
  function pickAt(cx, cy) {
    const b = renderer.domElement.getBoundingClientRect(); let best = -1, bd = 100;
    const camD = camera.position.length();
    for (const r of recs) {
      if (!visible(r)) continue; v.fromArray(posArr, r.k * 3); if (!v.lengthSq()) continue;
      if (v.distanceTo(camera.position) > Math.sqrt(camD * camD - RE * RE) + Math.sqrt(Math.max(0, v.lengthSq() - RE * RE)) + 0.01) continue; // behind the Earth
      v.project(camera); if (v.z > 1) continue;
      const dx = (v.x * 0.5 + 0.5) * b.width + b.left - cx, dy = (-v.y * 0.5 + 0.5) * b.height + b.top - cy, d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = recs.indexOf(r); }
    }
    return best;
  }
  let down = null, hoverT = 0;
  const onDown = (e) => { down = [e.clientX, e.clientY]; };
  const onUp = (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { const i = pickAt(e.clientX, e.clientY); if (i >= 0) select(i); } down = null; };
  const onMove = (e) => { const t = performance.now(); if (t - hoverT < 90 || e.buttons) return; hoverT = t; const i = pickAt(e.clientX, e.clientY); o.ui.hover(i >= 0 ? recs[i].name : null, { x: e.clientX, y: e.clientY }); };
  const onDbl = (e) => { const i = pickAt(e.clientX, e.clientY); if (i >= 0) { select(i); cameraMode("follow"); } };
  const el = renderer.domElement; el.addEventListener("pointerdown", onDown); el.addEventListener("pointerup", onUp); el.addEventListener("pointermove", onMove); el.addEventListener("dblclick", onDbl);
  const onResize = () => { camera.aspect = W() / H(); camera.updateProjectionMatrix(); renderer.setSize(W(), H()); labels.setSize(W(), H()); };
  const ro = new ResizeObserver(onResize); ro.observe(host);

  function select(i) { sel = i; win = null; updateSel(o.clock.now()); o.state.sel = recs[i].norad; o.state.save(); o.ui.selected(recs[i]); }
  function fly(toP, toT, extra = {}) { anim = { t0: performance.now(), d: REDUCED ? 1 : 1600, fromP: camera.position.clone(), fromT: controls.target.clone(), toP, toT, ...extra }; follow = false; }
  /** Camera states: earth (overview), orbit (whole orbit), follow, close (close-up), free. */
  function cameraMode(m) {
    if (m === "free") { follow = false; anim = null; return; }
    if (m === "earth") { const dir = selState ? selPos.clone().normalize() : camera.position.clone().normalize(); return fly(dir.multiplyScalar(30), new THREE.Vector3()); }
    if (sel < 0 || !selState) return;
    if (m === "orbit") {
      if (!win) sample(o.clock.now());
      const th = gmst(o.clock.now()), rmax = Math.max(...win.eci.map((s) => Math.hypot(s.p.x, s.p.y, s.p.z))) / 1000;
      const up = selPos.clone().normalize(), side = new THREE.Vector3(0, 1, 0).cross(up).normalize();
      void th; const dir = up.add(side.multiplyScalar(1.2)).add(new THREE.Vector3(0, 0.9, 0)).normalize(); return fly(dir.multiplyScalar(rmax / Math.tan((camera.fov * DEG) / 2) * 1.35), new THREE.Vector3());
    }
    const alt = selState.geo.alt / 1000, dist = m === "close" ? Math.max(0.004, Math.min(0.03, alt * 0.05)) : Math.max(0.6, alt * 0.9);
    const out = selPos.clone().normalize(), off = out.multiplyScalar(dist * 0.6).add(camera.position.clone().sub(selPos).normalize().multiplyScalar(dist * 0.8));
    fly(null, null, { live: true, off, follow: true });
  }
  for (const [g, s] of Object.entries(GROUPS)) if (s.on) loadGroup(g);
  raf = requestAnimationFrame(loop);
  return {
    recs, meta, groups: GROUPS, get selected() { return sel >= 0 ? recs[sel] : null; }, get state() { return selState; }, get following() { return follow; }, get textureFailed() { return textureFailed; },
    select, selectNorad(n) { const i = recs.findIndex((r) => r.norad === n); if (i >= 0) select(i); return i >= 0; },
    camera: cameraMode, loadGroup, setGroup(g, on) { GROUPS[g].on = on; if (on) loadGroup(g); },
    setFilter(t) { filter = t.trim().toLowerCase(); }, setOrbit(on) { showOrbit = on; lastLines = 0; if (!on) drawLines(0); }, setTrack(on) { showTrack = on; win = null; }, setFrame(f) { frame = f; lastLines = 0; },
    pin() { if (sel >= 0 && !pinned.includes(sel)) pinned = [...pinned, sel].slice(-4); win = null; }, clearPins() { pinned = []; win = null; },
    dispose() {
      dead = true; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose();
      el.removeEventListener("pointerdown", onDown); el.removeEventListener("pointerup", onUp); el.removeEventListener("pointermove", onMove); el.removeEventListener("dblclick", onDbl);
      scene.traverse((x) => { /** @type {any} */ const m = x; m.geometry?.dispose?.(); (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((mt) => { mt.map?.dispose?.(); mt.dispose?.(); }); });
      dot.dispose(); renderer.dispose(); host.innerHTML = "";
    },
  };
}
export { DEG };
