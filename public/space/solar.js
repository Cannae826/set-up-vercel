// @ts-check
/* Solar System scene: Three.js (MIT) via import map. Heliocentric J2000-ecliptic positions from ephem.js
 * (approximate Keplerian elements), mapped to a separate scene coordinate system (no shared world with Earth Orbit).
 * Ecliptic (x, y, z) → Three (x, z, −y) so the ecliptic is the horizontal plane. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/addons/renderers/CSS2DRenderer.js";
import { BODIES, ELEMENTS, elementsAt, moonPos, orbitPath, periodDays, planetPos } from "./ephem.js";
import { DEG, norm } from "./frames.js";

const REDUCED = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const PLANETS = Object.keys(ELEMENTS);
const EARTH_TEX = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=BlueMarble_ShadedRelief_Bathymetry&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=1024&HEIGHT=512&FORMAT=image/jpeg";
/** Scale modes. Planet sizes are never to scale (they would be invisible); see labels in the UI. */
export const SCALES = {
  edu: { label: "Educational scale", note: "Planet sizes greatly exaggerated; distances compressed (square root of AU) so inner and outer planets fit together.", dist: (au) => 16 * Math.sqrt(au), rad: (km) => 0.35 + 0.55 * Math.log10(1 + km / 1500), sun: 2.4, moon: 3.2 },
  distance: { label: "Distance scale", note: "Distances proportional to AU (10 units = 1 AU). Planet and Sun sizes are still enlarged so they remain visible.", dist: (au) => 10 * au, rad: (km) => 0.12 + (km / 69911) * 0.55, sun: 0.9, moon: 2.2 },
};
const v3 = (p, s) => { const r = norm(p), k = r ? s.dist(r) / r : 0; return new THREE.Vector3(p.x * k, p.z * k, -p.y * k); };

export async function createSolarScene(host, o) {
  const W = () => host.clientWidth, H = () => host.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(W(), H()); host.appendChild(renderer.domElement);
  const labels = new CSS2DRenderer(); labels.setSize(W(), H()); Object.assign(labels.domElement.style, { position: "absolute", inset: "0", pointerEvents: "none" }); host.appendChild(labels.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#04070b");
  const camera = new THREE.PerspectiveCamera(45, W() / H(), 0.01, 20000); camera.position.set(0, 70, 120);
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = !REDUCED; controls.dampingFactor = 0.08; controls.minDistance = 0.3; controls.maxDistance = 2500;
  scene.add(new THREE.AmbientLight(0xffffff, 0.22));
  const sunLight = new THREE.PointLight(0xffffff, 2.6, 0, 0); scene.add(sunLight);
  // decorative starfield (not a star catalogue)
  const sg = new THREE.BufferGeometry(), sp = new Float32Array(3000 * 3);
  for (let i = 0; i < 3000; i++) { const u = Math.random() * 2 - 1, t = Math.random() * 2 * Math.PI, r = 4000; sp.set([r * Math.sqrt(1 - u * u) * Math.cos(t), r * u, r * Math.sqrt(1 - u * u) * Math.sin(t)], i * 3); }
  sg.setAttribute("position", new THREE.BufferAttribute(sp, 3)); scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.55 })));

  const label = (text) => { const d = document.createElement("div"); d.className = "plabel"; d.textContent = text; return new CSS2DObject(d); };
  const sun = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshBasicMaterial({ color: BODIES.Sun.color })); sun.userData.name = "Sun"; sun.add(label("Sun")); scene.add(sun);
  /** @type {Record<string, any>} */ const B = {};
  const hits = [sun];
  for (const name of [...PLANETS, "Moon"]) {
    const pivot = new THREE.Group(), tilt = new THREE.Group(); tilt.rotation.z = (BODIES[name].tilt || 0) * DEG;
    const mat = new THREE.MeshStandardMaterial({ color: BODIES[name].color, roughness: 0.9, metalness: 0, emissive: new THREE.Color(BODIES[name].color), emissiveIntensity: 0.06 });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat); mesh.userData.name = name;
    const hit = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ visible: false })); hit.userData.name = name;
    tilt.add(mesh); pivot.add(tilt, hit); pivot.add(label(name)); scene.add(pivot); hits.push(hit);
    if (name === "Saturn") { const ring = new THREE.Mesh(new THREE.RingGeometry(1.25, 2.3, 96), new THREE.MeshBasicMaterial({ color: 0xd9c9a0, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })); ring.rotation.x = -Math.PI / 2; tilt.add(ring); }
    B[name] = { pivot, mesh, hit, line: null, pos: new THREE.Vector3() };
  }
  new THREE.TextureLoader().setCrossOrigin("anonymous").load(EARTH_TEX, (t) => { t.colorSpace = THREE.SRGBColorSpace; B.Earth.mesh.material.map = t; B.Earth.mesh.material.color.set(0xffffff); B.Earth.mesh.material.emissiveIntensity = 0; B.Earth.mesh.material.needsUpdate = true; B.Earth.textured = true; }, undefined, () => {});

  let scaleKey = "edu", showOrbits = true, sel = "Earth", follow = false, dead = false, raf = 0, anim = null, lastOrbitT = -Infinity;
  const prevFocus = new THREE.Vector3();
  function buildOrbits(ms) {
    const s = SCALES[scaleKey];
    for (const n of PLANETS) {
      if (B[n].line) { scene.remove(B[n].line); B[n].line.geometry.dispose(); B[n].line.material.dispose(); }
      const g = new THREE.BufferGeometry().setFromPoints(orbitPath(n, ms, 360).map((p) => v3(p, s)));
      B[n].line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: n === sel ? 0xd6a34d : 0x45b8a9, transparent: true, opacity: n === sel ? 0.95 : 0.35 }));
      B[n].line.visible = showOrbits; scene.add(B[n].line);
    }
    if (B.Moon.line) { B.Earth.pivot.remove(B.Moon.line); B.Moon.line.geometry.dispose(); B.Moon.line.material.dispose(); }
    const pts = []; for (let d = 0; d <= 27.4; d += 0.2) { const m = moonPos(ms + d * 86400000); pts.push(moonVec(m)); }
    B.Moon.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x8a9aa3, transparent: true, opacity: 0.45 }));
    B.Moon.line.visible = showOrbits; B.Earth.pivot.add(B.Moon.line);
    lastOrbitT = ms;
  }
  const moonVec = (m) => { const s = SCALES[scaleKey], k = (s.rad(BODIES.Earth.r) * s.moon * 2.2) / norm(m); return new THREE.Vector3(m.x * k, m.z * k, -m.y * k); };
  function applyScale() {
    const s = SCALES[scaleKey]; sun.scale.setScalar(s.sun);
    for (const n of [...PLANETS, "Moon"]) { const r = s.rad(BODIES[n].r) * (n === "Moon" ? 0.55 : 1); B[n].mesh.scale.setScalar(r); B[n].hit.scale.setScalar(Math.max(r * 2.5, 0.9)); B[n].r = r; }
    buildOrbits(o.clock.now());
  }
  function place(ms) {
    const s = SCALES[scaleKey];
    for (const n of PLANETS) { B[n].pos.copy(v3(planetPos(n, ms), s)); B[n].pivot.position.copy(B[n].pos); }
    const mv = moonVec(moonPos(ms)); B.Moon.pos.copy(B.Earth.pos).add(mv); B.Moon.pivot.position.copy(B.Moon.pos);
    const hours = ms / 3600000;
    for (const n of [...PLANETS, "Moon"]) B[n].mesh.rotation.y = ((hours / BODIES[n].rot) % 1) * 2 * Math.PI;
    if (Math.abs(ms - lastOrbitT) > 30 * 86400000) buildOrbits(ms); // elements drift slowly; refresh monthly in sim time
  }
  const focusPos = (n) => (n === "Sun" ? new THREE.Vector3() : B[n].pos.clone());
  function flyTo(n, closeFactor = 9) {
    sel = n; follow = false; recolour(); o.ui.selected(n);
    const r = n === "Sun" ? SCALES[scaleKey].sun : B[n].r, target = focusPos(n);
    const dir = camera.position.clone().sub(controls.target).normalize(), dist = Math.max(r * closeFactor, 1.2);
    const to = target.clone().add(dir.multiplyScalar(dist)).add(new THREE.Vector3(0, dist * 0.25, 0));
    anim = { t0: performance.now(), d: REDUCED ? 1 : 1300, fromP: camera.position.clone(), fromT: controls.target.clone(), toP: to, toT: target, name: n };
  }
  function overview() { sel = sel || "Earth"; follow = false; const far = SCALES[scaleKey].dist(31); anim = { t0: performance.now(), d: REDUCED ? 1 : 1400, fromP: camera.position.clone(), fromT: controls.target.clone(), toP: new THREE.Vector3(0, far * 0.75, far * 1.15), toT: new THREE.Vector3() }; }
  function recolour() { for (const n of PLANETS) if (B[n].line) { B[n].line.material.color.set(n === sel ? 0xd6a34d : 0x45b8a9); B[n].line.material.opacity = n === sel ? 0.95 : 0.35; } }

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const pick = (e) => { const b = renderer.domElement.getBoundingClientRect(); mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(mouse, camera); return ray.intersectObjects(hits, false)[0]?.object.userData.name || null; };
  let down = null;
  const onDown = (e) => { down = [e.clientX, e.clientY]; }, onUp = (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { const n = pick(e); if (n) { sel = n; recolour(); o.ui.selected(n); } } down = null; };
  const onDbl = (e) => { const n = pick(e); if (n) flyTo(n); };
  const onStart = () => { if (follow) { /* manual drag while following keeps following; the drag changes the viewing offset */ } };
  renderer.domElement.addEventListener("pointerdown", onDown); renderer.domElement.addEventListener("pointerup", onUp); renderer.domElement.addEventListener("dblclick", onDbl); controls.addEventListener("start", onStart);
  const onResize = () => { camera.aspect = W() / H(); camera.updateProjectionMatrix(); renderer.setSize(W(), H()); labels.setSize(W(), H()); };
  addEventListener("resize", onResize);

  function loop() {
    if (dead) return;
    const ms = o.clock.now(); place(ms);
    if (anim) {
      const k = Math.min(1, (performance.now() - anim.t0) / anim.d), e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2;
      const liveT = anim.name ? focusPos(anim.name) : anim.toT, shift = liveT.clone().sub(anim.toT);
      camera.position.lerpVectors(anim.fromP, anim.toP.clone().add(shift), e); controls.target.lerpVectors(anim.fromT, liveT, e);
      if (k >= 1) { if (anim.name) { follow = !!anim.follow || follow; prevFocus.copy(liveT); } anim = null; }
    } else if (follow && sel) { const f = focusPos(sel), d = f.clone().sub(prevFocus); camera.position.add(d); controls.target.copy(f); prevFocus.copy(f); }
    controls.update(); renderer.render(scene, camera); labels.render(scene, camera);
    raf = requestAnimationFrame(loop);
  }
  applyScale(); place(o.clock.now()); raf = requestAnimationFrame(loop);
  return {
    get selected() { return sel; }, get following() { return follow; }, scales: SCALES, get scale() { return scaleKey; },
    info(n, ms) {
      if (n === "Sun") return { name: "Sun", radius: BODIES.Sun.r };
      const p = n === "Moon" ? null : planetPos(n, ms), e = n === "Moon" ? null : elementsAt(n, ms), earth = planetPos("Earth", ms);
      return { name: n, radius: BODIES[n].r, rot: BODIES[n].rot, tilt: BODIES[n].tilt, helio: p ? norm(p) : null, fromEarth: p ? norm({ x: p.x - earth.x, y: p.y - earth.y, z: p.z - earth.z }) : norm(moonPos(ms)) / 149597870.7, a: e?.[0], e: e?.[1], i: e?.[2], period: n === "Moon" ? 27.3217 : periodDays(n), textured: !!B[n]?.textured };
    },
    select(n) { sel = n; recolour(); o.ui.selected(n); }, flyTo, overview,
    follow(on) { if (on && sel) { flyTo(sel); anim.follow = true; } else follow = false; },
    closeUp() { if (sel) flyTo(sel, 4); },
    setScale(k) { scaleKey = k; applyScale(); place(o.clock.now()); overview(); },
    setOrbits(on) { showOrbits = on; for (const n of [...PLANETS, "Moon"]) if (B[n].line) B[n].line.visible = on; },
    dispose() {
      dead = true; cancelAnimationFrame(raf); removeEventListener("resize", onResize); controls.dispose();
      renderer.domElement.removeEventListener("pointerdown", onDown); renderer.domElement.removeEventListener("pointerup", onUp); renderer.domElement.removeEventListener("dblclick", onDbl);
      scene.traverse((x) => { /** @type {any} */ const m = x; m.geometry?.dispose?.(); (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []).forEach((mt) => { mt.map?.dispose?.(); mt.dispose?.(); }); });
      renderer.dispose(); host.innerHTML = "";
    },
  };
}
