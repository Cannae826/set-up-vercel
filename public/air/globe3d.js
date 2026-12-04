// @ts-check
/* SIMBA AIR 3D globe — Three.js (MIT, self-hosted). Earth radius = 1 unit, Y up, lon 0 on +X (matches the
 * equirectangular texture on SphereGeometry). Day/night from NASA GIBS Blue Marble + VIIRS Black Marble blended by an
 * approximate sub-solar point. Aircraft: one InstancedMesh, oriented by observed track; positions dead-reckoned at most
 * EXTRAP_CAP_S past the last observation and frozen/dimmed when stale (feed.js). Altitude is exaggerated ×15 for legibility. */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { displayPos, dest } from "./feed.js";

const GIBS = (layer, fmt = "jpeg") => `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=${layer}&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH=4096&HEIGHT=2048&FORMAT=image/${fmt}`;
export const DAY_TEX = GIBS("BlueMarble_ShadedRelief_Bathymetry"), NIGHT_TEX = GIBS("VIIRS_Black_Marble");
const D = Math.PI / 180, ALT_X = 15, FT_TO_R = 0.3048 / 6371000;
export const CLASS_COL = { passenger: "#38BDF8", cargo: "#A78BFA", other: "#94A3B8", selected: "#22C55E", stale: "#475569" };
const REDUCED = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
/** lat/lon/alt(ft) → scene vector. */
export function toXYZ(lat, lon, altFt = 0, out = new THREE.Vector3()) { const r = 1 + Math.max(0, altFt || 0) * FT_TO_R * ALT_X, c = Math.cos(lat * D); return out.set(r * c * Math.cos(lon * D), r * Math.sin(lat * D), -r * c * Math.sin(lon * D)); }
/** Approximate sub-solar point (declination + hour angle; ignores the equation of time, error < 4° in longitude). */
export function subsolar(date = new Date()) { const doy = (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - Date.UTC(date.getUTCFullYear(), 0, 0)) / 864e5; const h = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600; return { lat: -23.44 * Math.cos((2 * Math.PI / 365) * (doy + 10)), lon: ((-15 * (h - 12)) + 540) % 360 - 180 }; }

export function createGlobe(host, o = {}) {
  const W = () => host.clientWidth || 600, H = () => host.clientHeight || 400;
  let renderer; try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); } catch (e) { host.insertAdjacentHTML("beforeend", `<p class="warn" style="padding:16px">WebGL is not available in this browser, so the 3D globe cannot be drawn. Search and tables still work.</p>`); return null; }
  renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(W(), H()); host.prepend(renderer.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color("#02060C");
  const camera = new THREE.PerspectiveCamera(40, W() / H(), 0.001, 100); camera.position.copy(toXYZ(o.lat ?? 30, o.lon ?? -40).multiplyScalar(o.dist ?? 3.4));
  const controls = new OrbitControls(camera, renderer.domElement); controls.enableDamping = !REDUCED; controls.dampingFactor = 0.08; controls.minDistance = 1.03; controls.maxDistance = 8; controls.enablePan = false; controls.rotateSpeed = 0.5; controls.zoomSpeed = 0.9;

  // Earth: day/night shader; falls back to a flat navy sphere until (or unless) imagery loads
  const uni = { day: { value: null }, night: { value: null }, hasDay: { value: 0 }, hasNight: { value: 0 }, sun: { value: new THREE.Vector3(1, 0, 0) } };
  const earthMat = new THREE.ShaderMaterial({ uniforms: uni,
    vertexShader: "varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }",
    fragmentShader: `uniform sampler2D day; uniform sampler2D night; uniform float hasDay; uniform float hasNight; uniform vec3 sun; varying vec2 vUv; varying vec3 vN;
      void main(){ float l = dot(normalize(vN), normalize(sun)); float k = smoothstep(-0.12, 0.12, l);
        vec3 base = vec3(0.07,0.13,0.22); vec3 d = hasDay > 0.5 ? texture2D(day, vUv).rgb : base; vec3 n = hasNight > 0.5 ? texture2D(night, vUv).rgb * 1.1 + d * 0.06 : d * 0.25;
        vec3 c = mix(n, d * (0.55 + 0.45 * max(l, 0.0)), k); gl_FragColor = vec4(c, 1.0); }` });
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), earthMat); scene.add(earth);
  const imagery = { day: "loading", night: "loading" };
  const loader = new THREE.TextureLoader().setCrossOrigin("anonymous");
  loader.load(DAY_TEX, (t) => { t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; uni.day.value = t; uni.hasDay.value = 1; imagery.day = "ok"; o.onImagery?.(imagery); }, undefined, () => { imagery.day = "failed"; o.onImagery?.(imagery); });
  loader.load(NIGHT_TEX, (t) => { t.anisotropy = 8; uni.night.value = t; uni.hasNight.value = 1; imagery.night = "ok"; o.onImagery?.(imagery); }, undefined, () => { imagery.night = "failed"; o.onImagery?.(imagery); });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.02, 96, 48), new THREE.ShaderMaterial({ transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.0); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }",
    fragmentShader: "varying vec3 vN; varying vec3 vV; void main(){ float r=pow(1.0-abs(dot(vN,vV)),3.0); gl_FragColor=vec4(0.23,0.51,0.96,1.0)*r*0.8; }" })));
  // graticule (30°)
  { const pts = []; const v = new THREE.Vector3(); for (let la = -60; la <= 60; la += 30) for (let lo = -180; lo < 180; lo += 3) { pts.push(toXYZ(la, lo, 0, v).clone().multiplyScalar(1.0008), toXYZ(la, lo + 3, 0, v).clone().multiplyScalar(1.0008)); } for (let lo = -180; lo < 180; lo += 30) for (let la = -87; la < 87; la += 3) { pts.push(toXYZ(la, lo, 0, v).clone().multiplyScalar(1.0008), toXYZ(la + 3, lo, 0, v).clone().multiplyScalar(1.0008)); }
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.35 }))); }

  // country outlines (Natural Earth-derived, public domain) — always drawn, so the globe reads even without imagery
  fetch("/global-macro/world.geo.json").then((r) => r.json()).then((g) => { const pts = [], v = new THREE.Vector3(); for (const f of g.features) { const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates; for (const poly of polys) for (const ring of poly) for (let i = 1; i < ring.length; i++) pts.push(toXYZ(ring[i - 1][1], ring[i - 1][0], 0, v).clone().multiplyScalar(1.0012), toXYZ(ring[i][1], ring[i][0], 0, v).clone().multiplyScalar(1.0012)); }
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x4b6a92, transparent: true, opacity: 0.55 }))); }).catch(() => {});
  // airports
  const apGeo = new THREE.BufferGeometry(); const apPts = new THREE.Points(apGeo, new THREE.PointsMaterial({ color: 0x3b82f6, size: 3, sizeAttenuation: false, transparent: true, opacity: 0.8 })); scene.add(apPts); let apList = [];
  // aircraft: arrowhead glyph lying in the local tangent plane, nose along +Y
  const MAX = 30000, shape = new THREE.Shape(); shape.moveTo(0, 1); shape.lineTo(0.62, -0.8); shape.lineTo(0, -0.38); shape.lineTo(-0.62, -0.8); shape.closePath();
  const mesh = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false }), MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.frustumCulled = false; scene.add(mesh);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
  const selRing = new THREE.Mesh(new THREE.RingGeometry(1.3, 1.65, 32), new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })); selRing.visible = false; scene.add(selRing);
  const trailLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.85 })); trailLine.frustumCulled = false; scene.add(trailLine);
  const projLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: 0x94a3b8, dashSize: 0.004, gapSize: 0.004 })); projLine.frustumCulled = false; scene.add(projLine);

  let list = [], filter = (a) => true, selHex = null, following = false, hoverIdx = -1, shown = [];
  const pos = new Float32Array(MAX * 3), M = new THREE.Matrix4(), V = new THREE.Vector3(), N = new THREE.Vector3(), E = new THREE.Vector3(), Fv = new THREE.Vector3(), R = new THREE.Vector3(), Q = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  function place(a, nowS, size, i, sel) {
    const p = displayPos(a, nowS); toXYZ(p.lat, p.lon, a.alt, V); pos.set([V.x, V.y, V.z], i * 3);
    N.copy(V).normalize(); E.crossVectors(up, N); if (E.lengthSq() < 1e-9) E.set(1, 0, 0); E.normalize(); Q.crossVectors(N, E); // Q = local north
    const h = (a.track ?? 0) * D; Fv.copy(Q).multiplyScalar(Math.cos(h)).addScaledVector(E, Math.sin(h)); R.crossVectors(Fv, N);
    const s = size * (sel ? 1.6 : 1); M.makeBasis(R.multiplyScalar(s), Fv.multiplyScalar(s), N.clone().multiplyScalar(s)); M.setPosition(V.x + N.x * 1e-4, V.y + N.y * 1e-4, V.z + N.z * 1e-4); mesh.setMatrixAt(i, M);
    col.set(sel ? CLASS_COL.selected : p.stale ? CLASS_COL.stale : CLASS_COL[a.svc] || CLASS_COL.other); mesh.setColorAt(i, col); return p;
  }
  let lastPlace = 0;
  function update(force = false) {
    const t = performance.now(); if (!force && t - lastPlace < 120) return; lastPlace = t;
    const nowS = Date.now() / 1000, d = camera.position.length() - 1, size = Math.max(0.0009, Math.min(0.012, d * 0.0042));
    shown = list.filter(filter).slice(0, MAX); let selI = -1;
    for (let i = 0; i < shown.length; i++) { const sel = shown[i].hex === selHex; place(shown[i], nowS, size, i, sel); if (sel) selI = i; }
    mesh.count = shown.length; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (selI >= 0) { const P = new THREE.Vector3(pos[selI * 3], pos[selI * 3 + 1], pos[selI * 3 + 2]); selRing.visible = true; selRing.position.copy(P); selRing.lookAt(P.clone().multiplyScalar(2)); selRing.scale.setScalar(size * 1.7); if (following) { const dist = camera.position.length(); camera.position.lerp(P.clone().normalize().multiplyScalar(dist), REDUCED ? 1 : 0.15); } }
    else selRing.visible = false;
  }
  function pick(cx, cy, radius = 14) {
    const r = renderer.domElement.getBoundingClientRect(), x = cx - r.left, y = cy - r.top, camN = camera.position.clone().normalize(); let best = -1, bd = radius * radius;
    for (let i = 0; i < shown.length; i++) { V.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); if (V.clone().normalize().dot(camN) < 0.12) continue; V.project(camera); const sx = (V.x + 1) / 2 * r.width, sy = (1 - V.y) / 2 * r.height, dd = (sx - x) ** 2 + (sy - y) ** 2; if (dd < bd) { bd = dd; best = i; } }
    return best >= 0 ? shown[best] : null;
  }
  let down = null;
  renderer.domElement.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; if (following) { following = false; o.onFollow?.(false); } });
  renderer.domElement.addEventListener("pointerup", (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { const a = pick(e.clientX, e.clientY); if (a) { selHex = a.hex; update(true); } o.onSelect?.(a); } down = null; });
  let hoverT = 0; renderer.domElement.addEventListener("pointermove", (e) => { if (e.buttons || performance.now() - hoverT < 60) return; hoverT = performance.now(); const a = pick(e.clientX, e.clientY, 10); o.onHover?.(a, e); renderer.domElement.style.cursor = a ? "pointer" : "grab"; });
  renderer.domElement.addEventListener("pointerleave", () => o.onHover?.(null));

  let anim = null;
  function flyTo(lat, lon, dist = null, ms = 1200) { const from = camera.position.clone(), d0 = from.length(), d1 = dist ?? Math.min(d0, 2.2), to = toXYZ(lat, lon).normalize(); const t0 = performance.now(); anim = (t) => { const k = REDUCED ? 1 : Math.min(1, (t - t0) / ms), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; const dir = from.clone().normalize().lerp(to, e).normalize(); camera.position.copy(dir.multiplyScalar(d0 + (d1 - d0) * e)); if (k >= 1) anim = null; }; }
  const ro = new ResizeObserver(() => { renderer.setSize(W(), H()); camera.aspect = W() / H(); camera.updateProjectionMatrix(); }); ro.observe(host);
  let raf = 0, sunT = 0;
  function frame(t) { raf = requestAnimationFrame(frame); if (t - sunT > 60000 || !sunT) { const s = subsolar(); uni.sun.value.copy(toXYZ(s.lat, s.lon)); sunT = t; } anim?.(t); controls.update(); update(); renderer.render(scene, camera); }
  raf = requestAnimationFrame(frame);
  return {
    setAircraft(l) { list = l; update(true); },
    setFilter(f) { filter = f; update(true); },
    select(hex, { fly = true } = {}) { selHex = hex; const a = list.find((x) => x.hex === hex); if (a && fly) { const p = displayPos(a, Date.now() / 1000); flyTo(p.lat, p.lon, 1.6); } update(true); return a || null; },
    follow(on) { following = !!on && !!selHex; if (following) { const a = list.find((x) => x.hex === selHex); if (a) flyTo(a.lat, a.lon, Math.min(camera.position.length(), 1.35), 800); } return following; },
    get following() { return following; }, get selected() { return selHex; }, get shown() { return shown.length; }, imagery,
    setTrail(trail, a) { trailLine.geometry.dispose(); trailLine.geometry = new THREE.BufferGeometry().setFromPoints(trail.map(([la, lo, al]) => toXYZ(la, lo, al))); projLine.geometry.dispose(); projLine.geometry = new THREE.BufferGeometry(); if (a && a.track != null && a.gs && !a.ground) { const p = displayPos(a, Date.now() / 1000), pts = []; for (let k = 0; k <= 10; k++) { const [la, lo] = dest(p.lat, p.lon, a.track, a.gs * 0.514444 * 60 * k); pts.push(toXYZ(la, lo, a.alt)); } projLine.geometry.setFromPoints(pts); projLine.computeLineDistances(); } },
    clearTrail() { trailLine.geometry.dispose(); trailLine.geometry = new THREE.BufferGeometry(); projLine.geometry.dispose(); projLine.geometry = new THREE.BufferGeometry(); },
    setAirports(l) { apList = l; const v = new THREE.Vector3(); apGeo.setFromPoints(l.map((a) => toXYZ(a.lat, a.lon, 0, v).clone().multiplyScalar(1.0015))); },
    flyTo, project(lat, lon, alt) { V.copy(toXYZ(lat, lon, alt)); const vis = V.clone().normalize().dot(camera.position.clone().normalize()) > 0.1; V.project(camera); return { x: (V.x + 1) / 2 * W(), y: (1 - V.y) / 2 * H(), vis }; },
    dispose() { cancelAnimationFrame(raf); ro.disconnect(); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); },
  };
}
