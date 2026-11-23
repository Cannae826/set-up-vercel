// @ts-check
/* A small, dependency-free 3D renderer on Canvas 2D for the Delta One dashboard.
 *
 * Why not WebGL/three.js: the scenes are small (tens of nodes and bars), the page must work offline and on
 * phones, and a CDN outage must not blank the dashboard. Perspective projection, painter's-algorithm depth
 * sorting and flat shading are enough here, and keep picking (hover/click) exact.
 *
 * Scene content (all positions in world units, y up):
 *   nodes: { id, pos:[x,y,z], r, shape: "sphere"|"box"|"octa", color, label?, labelAlways?, ring? }
 *   bars:  { id, x, z, w, d, h, color }                 // boxes standing on y = 0
 *   edges: { id, a:[x,y,z], b:[x,y,z], bend, w, color }   // quadratic curves; w = width in px at the orbit distance
 *   floor: { lines: [[p,q],...], texts: [{ pos, text, align?, color?, size?, weight? }] }
 * Items keep their id across setScene() calls, so positions, sizes and heights animate between states.
 */

const LIGHT = norm([0.45, 0.85, 0.35]);
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lerp = (a, b, t) => a + (b - a) * t;
function hexRgb(c) { const h = c.replace("#", ""); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
function shade(c, k, a = 1) { const [r, g, b] = hexRgb(c); const f = (v) => Math.max(0, Math.min(255, Math.round(v * k))); return `rgba(${f(r)},${f(g)},${f(b)},${a})`; }

const CUBE_V = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
const CUBE_F = [[[0, 3, 2, 1], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]], [[0, 4, 7, 3], [-1, 0, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[3, 7, 6, 2], [0, 1, 0]], [[0, 1, 5, 4], [0, -1, 0]]];
const OCTA_V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const OCTA_F = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [0, 4, 3], [4, 1, 3], [1, 5, 3], [5, 0, 3]].map((f) => {
  const c = [0, 1, 2].map((i) => (OCTA_V[f[0]][i] + OCTA_V[f[1]][i] + OCTA_V[f[2]][i]) / 3);
  return [f, norm(c)];
});

export class View3D {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ onHover?: (item: any, x: number, y: number) => void, onClick?: (item: any) => void, bg?: string, text?: string, muted?: string, font?: string }} [opts]
   */
  constructor(canvas, opts = {}) {
    this.c = canvas; this.ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
    this.o = { bg: "#0b0f14", text: "#e6edf3", muted: "#8b98a8", font: "Inter, system-ui, sans-serif", ...opts };
    this.cam = { yaw: 0.6, pitch: 0.34, dist: 175, target: [0, 0, 0], fov: 0.9 };
    this.camTo = null; this.home = { ...this.cam, target: [0, 0, 0] };
    this.items = new Map(); this.edges = new Map(); this.floor = { lines: [], texts: [] };
    this.hl = null; this.sel = null; this.hover = null;
    this.auto = true; this.idleUntil = 0; this.dirty = true; this.anim = 0;
    this.drawn = []; this.edgeHits = []; this.ptrs = new Map(); this.moved = 0;
    this.W = 0; this.H = 0; this.dpr = 1;
    this.reduceMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (this.reduceMotion) this.auto = false;
    this._bind(); this._resize();
    this._ro = new ResizeObserver(() => this._resize()); this._ro.observe(canvas.parentElement || canvas);
    this.alive = true;
    const loop = (t) => { if (!this.alive) return; this._frame(t); this._raf = requestAnimationFrame(loop); };
    this._raf = requestAnimationFrame(loop);
  }

  /* ---------- public API ---------- */
  /** Stop drawing and listening (call when the page that owns the canvas is replaced). */
  destroy() { this.alive = false; cancelAnimationFrame(this._raf); this._ro?.disconnect(); }
  /** Point the camera at the bounding sphere of some world points. */
  fitTo(points, pad = 1.35) {
    if (!points.length) return;
    const c = [0, 1, 2].map((i) => points.reduce((a, p) => a + p[i], 0) / points.length);
    const r = Math.max(8, ...points.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])));
    const aspect = Math.min(1, this.W / Math.max(1, this.H));
    this.setCamera({ target: c, dist: Math.max(30, Math.min(420, (r * pad) / Math.tan(this.cam.fov / 2) / aspect)) });
    this._pause();
  }
  setScene({ nodes = [], bars = [], edges = [], floor = { lines: [], texts: [] } }, animate = true) {
    const next = new Map();
    for (const n of nodes) next.set(n.id, this._merge(n, "node", animate));
    for (const b of bars) next.set(b.id, this._merge(b, "bar", animate));
    // items that disappear shrink away
    for (const [id, it] of this.items) if (!next.has(id) && animate && !this.reduceMotion) { it.t = { ...it.t, r: 0, h: 0, a: 0 }; it.dying = true; next.set(id, it); }
    this.items = next;
    const ne = new Map();
    for (const e of edges) { const old = this.edges.get(e.id); ne.set(e.id, { ...e, cw: old ? old.cw : animate ? 0 : e.w, tw: e.w }); }
    this.edges = ne; this.floor = floor; this.anim = 1; this.dirty = true;
  }
  _merge(n, kind, animate) {
    const old = this.items.get(n.id);
    const t = kind === "node" ? { x: n.pos[0], y: n.pos[1], z: n.pos[2], r: n.r, a: 1 } : { x: n.x, z: n.z, w: n.w, d: n.d, h: n.h, a: 1 };
    const s = old && !old.dying ? old.s : animate && !this.reduceMotion ? (kind === "node" ? { ...t, r: 0 } : { ...t, h: 0 }) : { ...t };
    return { ...n, kind, s: { ...s }, t, dying: false };
  }
  /** Ids to emphasise (others are dimmed), or null for none. */
  highlight(ids) { this.hl = ids ? new Set(ids) : null; this.dirty = true; }
  select(id) { this.sel = id; this.dirty = true; }
  setCamera(c, animate = true) { const to = { ...this.cam, ...c }; if (animate && !this.reduceMotion) this.camTo = to; else { this.cam = to; } this.dirty = true; }
  setHome(c) { this.home = { ...this.cam, ...c }; }
  resetView() { this.setCamera({ ...this.home }); this.idleUntil = 0; }
  focusOn(pos, dist) { this.setCamera({ target: pos, dist: dist ?? this.cam.dist * 0.7 }); this._pause(); }
  setAuto(on) { this.auto = on && !this.reduceMotion; this.dirty = true; }
  zoom(f) { this.setCamera({ dist: Math.max(25, Math.min(420, this.cam.dist * f)) }); this._pause(); }

  /* ---------- projection ---------- */
  _basis() {
    const { yaw, pitch, dist, target } = this.cam;
    const C = [target[0] + dist * Math.cos(pitch) * Math.sin(yaw), target[1] + dist * Math.sin(pitch), target[2] + dist * Math.cos(pitch) * Math.cos(yaw)];
    const f = norm(sub(target, C)), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
    const F = (this.H / 2) / Math.tan(this.cam.fov / 2);
    return { C, f, r, u, F };
  }
  _proj(B, p) {
    const d = sub(p, B.C), z = dot(d, B.f);
    if (z < 1) return null;
    const k = B.F / z;
    return { x: this.W / 2 + dot(d, B.r) * k, y: this.H / 2 - dot(d, B.u) * k, z, k };
  }

  /* ---------- frame ---------- */
  _frame(t) {
    const dt = Math.min(0.05, this._last ? (t - this._last) / 1000 : 0.016); this._last = t;
    const now = performance.now();
    if (this.auto && !this.ptrs.size && now > this.idleUntil && !this.hover) { this.cam.yaw += dt * 0.12; this.dirty = true; }
    if (this.camTo) {
      const a = 1 - Math.exp(-dt * 7), c = this.cam, to = this.camTo;
      c.yaw = lerp(c.yaw, to.yaw, a); c.pitch = lerp(c.pitch, to.pitch, a); c.dist = lerp(c.dist, to.dist, a);
      c.target = c.target.map((v, i) => lerp(v, to.target[i], a));
      if (Math.abs(c.dist - to.dist) < 0.05 && Math.abs(c.yaw - to.yaw) < 0.001 && Math.abs(c.pitch - to.pitch) < 0.001 && Math.hypot(...sub(c.target, to.target)) < 0.02) this.camTo = null;
      this.dirty = true;
    }
    if (this.anim) {
      const a = 1 - Math.exp(-dt * 6); let busy = false;
      for (const [id, it] of this.items) {
        for (const k of Object.keys(it.t)) { const d = it.t[k] - it.s[k]; if (Math.abs(d) > 1e-3) { it.s[k] += d * a; busy = true; } else it.s[k] = it.t[k]; }
        if (it.dying && it.s.a < 0.02 && (it.s.r ?? 0) < 0.02 && (it.s.h ?? 0) < 0.02) this.items.delete(id);
      }
      for (const e of this.edges.values()) { const d = e.tw - e.cw; if (Math.abs(d) > 0.01) { e.cw += d * a; busy = true; } else e.cw = e.tw; }
      if (!busy) this.anim = 0;
      this.dirty = true;
    }
    if (this.dirty) { this.dirty = false; this._draw(); }
  }

  _draw() {
    const g = this.ctx, B = this._basis();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    g.fillStyle = this.o.bg; g.fillRect(0, 0, this.W, this.H);
    this.drawn = []; this.edgeHits = [];
    const kRef = B.F / this.cam.dist;
    const dimA = (id) => (this.hl && !this.hl.has(id) ? 0.16 : 1);

    // floor grid and floor text
    g.lineWidth = 1;
    for (const [p, q] of this.floor.lines) {
      const a = this._proj(B, p), b = this._proj(B, q); if (!a || !b) continue;
      g.strokeStyle = "rgba(139,152,168,0.14)"; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    }
    for (const tx of this.floor.texts) {
      const a = this._proj(B, tx.pos); if (!a) continue;
      g.font = `${tx.weight || 500} ${Math.max(9, Math.min(13, (tx.size || 11) * a.k / kRef))}px ${this.o.font}`;
      g.fillStyle = tx.color || this.o.muted; g.textAlign = tx.align || "center"; g.textBaseline = "middle";
      if (tx.rotate) { g.save(); g.translate(a.x, a.y); g.rotate(tx.rotate); g.fillText(tx.text, 0, 0); g.restore(); }
      else g.fillText(tx.text, a.x, a.y);
    }

    // edges (behind nodes), far first
    const es = [];
    for (const e of this.edges.values()) {
      if (e.cw < 0.05) continue;
      const mid = [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2 + (e.bend || 0), (e.a[2] + e.b[2]) / 2];
      const pts = [];
      for (let i = 0; i <= 18; i++) {
        const s = i / 18, u = 1 - s;
        const p = [0, 1, 2].map((j) => u * u * e.a[j] + 2 * u * s * mid[j] + s * s * e.b[j]);
        const pr = this._proj(B, p); if (pr) pts.push(pr);
      }
      if (pts.length < 2) continue;
      es.push({ e, pts, z: pts.reduce((a, p) => a + p.z, 0) / pts.length });
    }
    es.sort((a, b) => b.z - a.z);
    g.lineCap = "round"; g.lineJoin = "round";
    for (const { e, pts } of es) {
      const k = pts[Math.floor(pts.length / 2)].k / kRef;
      const on = this.hover && this.hover.id === e.id;
      const alpha = (this.hl ? (this.hl.has(e.id) ? 0.85 : 0.05) : 0.38) * (on ? 1.6 : 1);
      const w = Math.max(0.7, e.cw * k);
      g.strokeStyle = shade(e.color, 1, Math.min(1, alpha)); g.lineWidth = w;
      g.beginPath(); g.moveTo(pts[0].x, pts[0].y); for (const p of pts.slice(1)) g.lineTo(p.x, p.y); g.stroke();
      this.edgeHits.push({ item: e, pts, w });
    }

    // solids, far first
    const solids = [];
    for (const it of this.items.values()) {
      const s = it.s;
      if (it.kind === "node") { const c = this._proj(B, [s.x, s.y, s.z]); if (c) solids.push({ it, z: c.z, c }); }
      else { const c = this._proj(B, [s.x, s.h / 2, s.z]); if (c) solids.push({ it, z: c.z, c }); }
    }
    solids.sort((a, b) => b.z - a.z);
    const labels = [];
    for (const { it, c } of solids) {
      const a = dimA(it.id) * (it.s.a ?? 1);
      if (a <= 0.01) continue;
      const isSel = this.sel === it.id, isHov = this.hover && this.hover.id === it.id;
      if (it.kind === "bar") this._drawBox(B, it, [it.s.x, it.s.h / 2, it.s.z], [it.s.w / 2, Math.max(it.s.h, 0.05) / 2, it.s.d / 2], a, isSel || isHov);
      else if (it.shape === "box") this._drawBox(B, it, [it.s.x, it.s.y, it.s.z], [it.s.r, it.s.r, it.s.r], a, isSel || isHov);
      else if (it.shape === "octa") this._drawOcta(B, it, c, a, isSel || isHov);
      else this._drawSphere(it, c, a, isSel || isHov);
      const R = it.kind === "node" ? it.s.r * c.k : 0;
      const showLabel = it.labelAlways || isSel || isHov || (this.hl && this.hl.has(it.id) && it.labelOnFocus !== false) || (it.labelMinPx && R >= it.labelMinPx);
      if (it.label && showLabel && a > 0.5) {
        const top = it.kind === "bar" ? this._proj(B, [it.s.x, it.s.h, it.s.z]) : c;
        if (top) labels.push({ it, x: top.x, y: top.y - (it.kind === "bar" ? 6 : it.s.r * c.k + 6), pri: isSel || isHov ? 3 : it.labelPriority || 1, k: c.k / kRef, strong: isSel || isHov });
      }
    }
    // labels on top, greedy collision avoidance by priority
    labels.sort((a, b) => b.pri - a.pri);
    const boxes = [];
    g.textAlign = "center"; g.textBaseline = "bottom";
    for (const L of labels) {
      const size = Math.max(10, Math.min(13, 11.5 * L.k));
      g.font = `${L.strong ? 600 : 500} ${size}px ${this.o.font}`;
      const w = g.measureText(L.it.label).width + 6, rect = [L.x - w / 2, L.y - size - 2, L.x + w / 2, L.y + 1];
      if (!L.strong && boxes.some((b) => !(rect[2] < b[0] || rect[0] > b[2] || rect[3] < b[1] || rect[1] > b[3]))) continue;
      boxes.push(rect);
      g.lineWidth = 3; g.strokeStyle = this.o.bg; g.strokeText(L.it.label, L.x, L.y);
      g.fillStyle = L.strong ? "#ffffff" : this.o.text; g.fillText(L.it.label, L.x, L.y);
    }
  }

  _drawSphere(it, c, a, strong) {
    const g = this.ctx, R = Math.max(1.5, it.s.r * c.k);
    const grd = g.createRadialGradient(c.x - R * 0.35, c.y - R * 0.4, R * 0.1, c.x, c.y, R);
    grd.addColorStop(0, shade(it.color, 1.35, a)); grd.addColorStop(0.55, shade(it.color, 1, a)); grd.addColorStop(1, shade(it.color, 0.55, a));
    g.fillStyle = grd; g.beginPath(); g.arc(c.x, c.y, R, 0, Math.PI * 2); g.fill();
    if (strong || it.ring) { g.lineWidth = strong ? 2 : 1.2; g.strokeStyle = strong ? `rgba(255,255,255,${a})` : shade(it.ring, 1, a); g.beginPath(); g.arc(c.x, c.y, R + 2.5, 0, Math.PI * 2); g.stroke(); }
    this.drawn.push({ item: it, hit: (x, y) => Math.hypot(x - c.x, y - c.y) <= R + 3 });
  }
  _drawPolys(polys, it, a, strong) {
    const g = this.ctx;
    polys.sort((p, q) => q.z - p.z);
    for (const p of polys) {
      g.fillStyle = shade(it.color, 0.5 + 0.62 * Math.max(0, dot(p.n, LIGHT)), a);
      g.beginPath(); g.moveTo(p.pts[0].x, p.pts[0].y); for (const q of p.pts.slice(1)) g.lineTo(q.x, q.y); g.closePath(); g.fill();
      g.lineWidth = strong ? 1.6 : 0.6; g.strokeStyle = strong ? `rgba(255,255,255,${0.9 * a})` : `rgba(0,0,0,${0.35 * a})`; g.stroke();
    }
    const all = polys.map((p) => p.pts);
    this.drawn.push({ item: it, hit: (x, y) => all.some((pts) => inPoly(x, y, pts)) });
  }
  _drawBox(B, it, center, half, a, strong) {
    const V = CUBE_V.map((v) => this._proj(B, [center[0] + v[0] * half[0], center[1] + v[1] * half[1], center[2] + v[2] * half[2]]));
    if (V.some((v) => !v)) return;
    const polys = [];
    for (const [f, n] of CUBE_F) {
      const fc = [center[0] + n[0] * half[0], center[1] + n[1] * half[1], center[2] + n[2] * half[2]];
      if (dot(n, sub(fc, B.C)) >= 0) continue; // back face
      polys.push({ pts: f.map((i) => V[i]), n, z: f.reduce((s, i) => s + V[i].z, 0) / 4 });
    }
    this._drawPolys(polys, it, a, strong);
  }
  _drawOcta(B, it, c, a, strong) {
    const s = it.s, R = s.r * 1.25;
    const V = OCTA_V.map((v) => this._proj(B, [s.x + v[0] * R, s.y + v[1] * R, s.z + v[2] * R]));
    if (V.some((v) => !v)) return;
    const polys = [];
    for (const [f, n] of OCTA_F) {
      const fc = [s.x + n[0] * R / 2, s.y + n[1] * R / 2, s.z + n[2] * R / 2];
      if (dot(n, sub(fc, B.C)) >= 0) continue;
      polys.push({ pts: f.map((i) => V[i]), n, z: f.reduce((t, i) => t + V[i].z, 0) / 3 });
    }
    this._drawPolys(polys, it, a, strong);
    if (it.ring) { const g = this.ctx; g.lineWidth = 1.5; g.strokeStyle = shade(it.ring, 1, a); g.beginPath(); g.arc(c.x, c.y, R * c.k + 4, 0, Math.PI * 2); g.stroke(); }
  }

  /* ---------- picking ---------- */
  pick(x, y) {
    for (let i = this.drawn.length - 1; i >= 0; i--) {
      const d = this.drawn[i]; if (this.hl && !this.hl.has(d.item.id) && (d.item.s?.a ?? 1) < 2) { /* dimmed items stay pickable */ }
      if (d.item.dying) continue;
      if (d.hit(x, y)) return d.item;
    }
    let best = null, bd = Infinity;
    for (const h of this.edgeHits) {
      for (let i = 1; i < h.pts.length; i++) {
        const dd = segDist(x, y, h.pts[i - 1], h.pts[i]);
        if (dd < Math.max(4, h.w / 2 + 2) && dd < bd) { bd = dd; best = h.item; }
      }
    }
    return best;
  }

  /* ---------- input ---------- */
  _pause() { this.idleUntil = performance.now() + 6000; }
  _bind() {
    const c = this.c;
    c.style.touchAction = "none";
    c.addEventListener("pointerdown", (e) => {
      c.setPointerCapture(e.pointerId); this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, b: e.button, sh: e.shiftKey || e.ctrlKey || e.metaKey });
      this.moved = 0; this.camTo = null; this._pause();
    });
    c.addEventListener("pointermove", (e) => {
      const r = c.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const p = this.ptrs.get(e.pointerId);
      if (!p) {
        const it = this.pick(x, y);
        if ((it?.id ?? null) !== (this.hover?.id ?? null)) { this.hover = it; this.dirty = true; }
        c.style.cursor = it ? "pointer" : "grab";
        this.o.onHover?.(it, e.clientX, e.clientY);
        return;
      }
      const dx = e.clientX - p.x, dy = e.clientY - p.y; this.moved += Math.abs(dx) + Math.abs(dy);
      if (this.ptrs.size === 2) {
        const [a, b] = [...this.ptrs.values()], other = a === p ? b : a;
        const before = Math.hypot(p.x - other.x, p.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        if (before > 0) this.cam.dist = Math.max(25, Math.min(420, this.cam.dist * before / after));
        this._pan(dx / 2, dy / 2);
      } else if (p.b === 2 || p.sh) this._pan(dx, dy);
      else { this.cam.yaw -= dx * 0.006; this.cam.pitch = Math.max(-1.45, Math.min(1.45, this.cam.pitch + dy * 0.006)); }
      p.x = e.clientX; p.y = e.clientY; this.dirty = true; this._pause();
      c.style.cursor = "grabbing"; this.o.onHover?.(null, 0, 0);
    });
    const end = (e) => {
      const had = this.ptrs.has(e.pointerId); this.ptrs.delete(e.pointerId);
      if (had && this.moved < 6 && e.type === "pointerup") {
        const r = c.getBoundingClientRect(); const it = this.pick(e.clientX - r.left, e.clientY - r.top);
        this.o.onClick?.(it);
      }
      c.style.cursor = "grab";
    };
    c.addEventListener("pointerup", end); c.addEventListener("pointercancel", end);
    c.addEventListener("pointerleave", () => { if (!this.ptrs.size) { this.hover = null; this.dirty = true; this.o.onHover?.(null, 0, 0); } });
    c.addEventListener("contextmenu", (e) => e.preventDefault());
    c.addEventListener("wheel", (e) => { e.preventDefault(); this.camTo = null; this.cam.dist = Math.max(25, Math.min(420, this.cam.dist * Math.exp(e.deltaY * 0.0012))); this.dirty = true; this._pause(); }, { passive: false });
    c.addEventListener("dblclick", () => this.resetView());
    c.addEventListener("keydown", (e) => {
      const k = e.key; let used = true;
      if (k === "ArrowLeft") this.cam.yaw += 0.12; else if (k === "ArrowRight") this.cam.yaw -= 0.12;
      else if (k === "ArrowUp") this.cam.pitch = Math.min(1.45, this.cam.pitch + 0.08); else if (k === "ArrowDown") this.cam.pitch = Math.max(-1.45, this.cam.pitch - 0.08);
      else if (k === "+" || k === "=") this.cam.dist = Math.max(25, this.cam.dist * 0.88); else if (k === "-" || k === "_") this.cam.dist = Math.min(420, this.cam.dist * 1.14);
      else if (k === "0") this.resetView(); else used = false;
      if (used) { e.preventDefault(); this.dirty = true; this._pause(); }
    });
  }
  _pan(dx, dy) {
    const B = this._basis(), s = this.cam.dist / B.F;
    this.cam.target = this.cam.target.map((v, i) => v - B.r[i] * dx * s + B.u[i] * dy * s);
  }
  _resize() {
    const box = (this.c.parentElement || this.c).getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(200, Math.floor(box.width)); this.H = Math.max(200, Math.floor(box.height));
    this.c.width = this.W * this.dpr; this.c.height = this.H * this.dpr;
    this.c.style.width = `${this.W}px`; this.c.style.height = `${this.H}px`;
    this.dirty = true;
  }
}

function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function segDist(x, y, a, b) {
  const vx = b.x - a.x, vy = b.y - a.y, l = vx * vx + vy * vy;
  const t = l ? Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / l)) : 0;
  return Math.hypot(x - (a.x + t * vx), y - (a.y + t * vy));
}
