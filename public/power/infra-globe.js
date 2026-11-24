// @ts-check
/* Global 3D Energy Earth for the Infrastructure Map. Three.js r160 self-hosted (reused read-only from /space/vendor).
 * LOD: aggregated grid-cell columns (instanced, one draw call) far out; individual assets (one Points call) close in. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { infraState as st, scaleVal } from "./infra.js";

const TEX = "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=BlueMarble_ShadedRelief_Bathymetry&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=2048&HEIGHT=1024&FORMAT=image/jpeg";
const REDUCED = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const D = Math.PI / 180;
/** lon/lat → unit-sphere vector (Y up; matches an equirectangular texture on THREE.SphereGeometry). */
export const toVec = (lon, lat, r = 1) => new THREE.Vector3(r * Math.cos(lat * D) * Math.cos(lon * D), r * Math.sin(lat * D), -r * Math.cos(lat * D) * Math.sin(lon * D));

export async function createGlobe(host, onPick) {
  host.innerHTML = ""; const W = () => host.clientWidth, H = () => host.clientHeight;
  const renderer = new THREE.WebGLRenderer({ antialias: true }); renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(W(), H()); host.appendChild(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#060b10");
  const camera = new THREE.PerspectiveCamera(40, W() / H(), 0.001, 100); camera.position.copy(toVec(-60, 30, 3.4));
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = !REDUCED; controls.minDistance = 1.08; controls.maxDistance = 8; controls.enablePan = false; controls.rotateSpeed = 0.5;
  scene.add(new THREE.AmbientLight(0xffffff, 0.75)); const head = new THREE.DirectionalLight(0xffffff, 1.1); scene.add(head);
  const mat = new THREE.MeshPhongMaterial({ color: 0x1b3a55, shininess: 4 }), earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), mat); scene.add(earth);
  new THREE.TextureLoader().setCrossOrigin("anonymous").load(TEX, (t) => { t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.color.set(0xb8c4cc); mat.needsUpdate = true; }, undefined, () => {});
  // country borders (analytical style)
  try { const w = await (await fetch("/global-macro/world.geo.json")).json(), pts = [];
    for (const f of w.features) { const g = f.geometry; for (const poly of g.type === "Polygon" ? [g.coordinates] : g.coordinates) for (const ring of poly) for (let i = 1; i < ring.length; i++) pts.push(toVec(ring[i - 1][0], ring[i - 1][1], 1.0008), toVec(ring[i][0], ring[i][1], 1.0008)); }
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x9fb3bf, transparent: true, opacity: 0.35 })));
  } catch {}
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  let cols = null, pts = null, ptsF = null, cells = [], points = [], all = [], band = -1, dead = false, raf = 0, anim = null;
  const bandOf = (d) => (d > 2.6 ? 0 : d > 1.7 ? 1 : d > 1.25 ? 2 : 3), CELL = [4, 1.5, 0.5];
  function rebuild() {
    for (const o of [cols, pts, ptsF]) if (o) { scene.remove(o); o.geometry?.dispose?.(); o.material?.dispose?.(); if (o === cols) o.dispose?.(); }
    cols = pts = ptsF = null; cells = []; points = [];
    if (band < 3) { // aggregate
      const cs = CELL[band], m = new Map();
      for (const it of all) { const k = `${it.kind}|${Math.floor(it.lon / cs)}|${Math.floor(it.lat / cs)}`; /* never mix layers/units in one column */ let c = m.get(k); if (!c) m.set(k, (c = { items: [], sum: 0, lon: 0, lat: 0, by: {} })); c.items.push(it); c.sum += it.value ?? 0; c.lon += it.lon; c.lat += it.lat; const key = it.ref?.fuel || it.kind; c.by[key] = (c.by[key] || 0) + Math.abs(it.value ?? 1); c.color = c.color || it.color; }
      cells = [...m.values()].map((c) => { const n = c.items.length, dom = Object.entries(c.by).sort((a, b) => b[1] - a[1])[0][0], it = c.items.find((x) => (x.ref?.fuel || x.kind) === dom); return { ...c, kind: c.items[0].kind, lon: c.lon / n, lat: c.lat / n, color: it.color, neg: c.items[0].kind === "price" && c.sum < 0 }; });
      const maxBy = {}; for (const c of cells) maxBy[c.kind] = Math.max(maxBy[c.kind] || 1e-9, Math.abs(c.sum)); const w = CELL[band] * D * 0.45; /* each layer scaled to its own maximum */
      cols = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.92 }), Math.max(1, cells.length));
      const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), mtx = new THREE.Matrix4(), col = new THREE.Color();
      cells.forEach((c, i) => { const n = toVec(c.lon, c.lat).normalize(); q.setFromUnitVectors(up, n); const h = Math.max(0.003, scaleVal(c.sum, maxBy[c.kind], st.log) ** 2 * 0.14 * st.extrude); mtx.compose(n.clone(), q, new THREE.Vector3(w, h, w)); cols.setMatrixAt(i, mtx); cols.setColorAt(i, col.set(c.color)); });
      cols.count = cells.length; cols.instanceMatrix.needsUpdate = true; if (cols.instanceColor) cols.instanceColor.needsUpdate = true; scene.add(cols);
    } else { // individual assets
      const solid = all.filter((x) => !x.dashed), faint = all.filter((x) => x.dashed);
      const mk = (arr, opacity) => { if (!arr.length) return null; const g = new THREE.BufferGeometry(), p = new Float32Array(arr.length * 3), c = new Float32Array(arr.length * 3), cc = new THREE.Color(); arr.forEach((it, i) => { const v = toVec(it.lon, it.lat, 1.002); p.set([v.x, v.y, v.z], i * 3); cc.set(it.color); c.set([cc.r, cc.g, cc.b], i * 3); }); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); const o = new THREE.Points(g, new THREE.PointsMaterial({ size: 6, sizeAttenuation: false, vertexColors: true, transparent: true, opacity })); scene.add(o); return o; };
      pts = mk(solid, 0.95); ptsF = mk(faint, 0.45); points = [...solid, ...faint];
    }
  }
  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), v = new THREE.Vector3();
  function pick(e) {
    const b = renderer.domElement.getBoundingClientRect(); mouse.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1); ray.setFromCamera(mouse, camera);
    if (cols) { const hit = ray.intersectObject(cols)[0]; if (hit?.instanceId != null) { const c = cells[hit.instanceId]; return c.items.length === 1 ? onPick(c.items[0]) : onPick(null, c.items); } return; }
    let best = null, bd = 144; const cam = camera.position.clone().normalize();
    for (const it of points) { v.copy(toVec(it.lon, it.lat)); if (v.dot(cam) < 0.15) continue; v.project(camera); const dx = (v.x * 0.5 + 0.5) * b.width + b.left - e.clientX, dy = (-v.y * 0.5 + 0.5) * b.height + b.top - e.clientY, d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; best = it; } }
    if (best) onPick(best);
  }
  let down = null; const el = renderer.domElement;
  const pd = (e) => { down = [e.clientX, e.clientY]; }, pu = (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) pick(e); down = null; };
  el.addEventListener("pointerdown", pd); el.addEventListener("pointerup", pu);
  const ro = new ResizeObserver(() => { camera.aspect = W() / H(); camera.updateProjectionMatrix(); renderer.setSize(W(), H()); }); ro.observe(host);
  function loop() {
    if (dead) return;
    if (anim) { const k = Math.min(1, (performance.now() - anim.t0) / anim.d), e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; camera.position.copy(anim.from.clone().lerp(anim.to, e)).setLength(anim.r0 + (anim.r1 - anim.r0) * e); if (k >= 1) anim = null; }
    controls.update(); head.position.copy(camera.position); const b = bandOf(camera.position.length()); if (b !== band) { band = b; rebuild(); }
    renderer.render(scene, camera); raf = requestAnimationFrame(loop);
  }
  raf = requestAnimationFrame(loop);
  return {
    update(items) { all = items.filter((x) => x.lon != null && x.lat != null); rebuild(); },
    flyTo(lon, lat, dist = 2.2) { const to = toVec(lon, lat, 1).normalize(); anim = { t0: performance.now(), d: REDUCED ? 1 : 1400, from: camera.position.clone().normalize(), to, r0: camera.position.length(), r1: dist }; },
    dispose() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); el.removeEventListener("pointerdown", pd); el.removeEventListener("pointerup", pu); scene.traverse((o) => { /** @type {any} */ const m = o; m.geometry?.dispose?.(); m.material?.map?.dispose?.(); m.material?.dispose?.(); }); renderer.dispose(); host.innerHTML = ""; },
  };
}
