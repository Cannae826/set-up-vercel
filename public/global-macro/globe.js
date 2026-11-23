// @ts-check
/* Rotatable 3D Earth: D3 orthographic projection rendered to SVG (vendored d3 7.9.0, ISC licence).
 * Implemented independently for Simba Fund — no World Monitor (AGPL-3.0) code is used.
 * SVG needs no WebGL, so the same renderer serves every browser; if it cannot load, the page shows the
 * country search instead. Boundaries: Natural Earth-derived world.geo.json (public domain / Unlicense). */
const REDUCED = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const C = { ocean0: "#12283c", ocean1: "#0A1C2B", land: "#23413C", landSel: "#3f6a60", border: "#49615E", text: "#E5ECEF" };

/**
 * @param {HTMLElement} stage
 * @param {{features:any[], onSelect:(code:string)=>void, onDouble?:(code:string)=>void, onHover:(code:string|null, e?:PointerEvent)=>void, landFill?:(code:string)=>string|null}} o
 */
export function createGlobe(stage, o) {
  // @ts-ignore
  const d3 = window.d3;
  let W = 0, H = 0, R0 = 0, k = 1, rot = [10, -20, 0], sel = null, marks = [], hi = new Set(), spin = false, idle = 0, lastT = 0;
  const proj = d3.geoOrthographic().clipAngle(90).precision(0.4), path = d3.geoPath(proj);
  const svg = d3.create("svg").attr("role", "img").attr("aria-label", "Rotatable globe").attr("class", "globe-svg").style("touch-action", "none");
  const defs = svg.append("defs");
  const g1 = defs.append("radialGradient").attr("id", "gm-ocean").attr("cx", "38%").attr("cy", "32%").attr("r", "75%");
  g1.append("stop").attr("offset", 0).attr("stop-color", C.ocean0); g1.append("stop").attr("offset", 1).attr("stop-color", C.ocean1);
  const g2 = defs.append("radialGradient").attr("id", "gm-shade").attr("cx", "38%").attr("cy", "32%").attr("r", "72%");
  g2.append("stop").attr("offset", 0.55).attr("stop-color", "#000").attr("stop-opacity", 0); g2.append("stop").attr("offset", 1).attr("stop-color", "#000").attr("stop-opacity", 0.42);
  const g3 = defs.append("radialGradient").attr("id", "gm-atmo");
  g3.append("stop").attr("offset", 0.86).attr("stop-color", "#5fa8c8").attr("stop-opacity", 0.14); g3.append("stop").attr("offset", 1).attr("stop-color", "#5fa8c8").attr("stop-opacity", 0);
  const atmo = svg.append("circle").attr("fill", "url(#gm-atmo)");
  const sphere = svg.append("path").attr("fill", "url(#gm-ocean)");
  const grat = svg.append("path").attr("fill", "none").attr("stroke", "#6b8494").attr("stroke-opacity", 0.1).attr("stroke-width", 0.6);
  const land = svg.append("g").selectAll("path").data(o.features).join("path").attr("data-code", (d) => d.id).attr("stroke-width", 0.5).style("cursor", "pointer");
  const shade = svg.append("circle").attr("fill", "url(#gm-shade)").style("pointer-events", "none");
  const gm = svg.append("g");
  stage.prepend(svg.node());

  let start = null;
  svg.call(d3.drag().on("start", (e) => { stop(); start = { x: e.x, y: e.y, rot: rot.slice() }; })
    .on("drag", (e) => { if (!start || (e.sourceEvent?.touches?.length ?? 1) > 1) return; const s = 75 / (R0 * k); rot = [start.rot[0] + (e.x - start.x) * s, Math.max(-85, Math.min(85, start.rot[1] - (e.y - start.y) * s)), 0]; render(); })
    .on("end", () => { start = null; later(); }));
  svg.on("wheel", (e) => { e.preventDefault(); stop(); k = clampK(k * Math.exp(-e.deltaY * 0.0015)); render(); later(); }, { passive: false });
  let pinch = null; const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  svg.on("touchstart", (e) => { if (e.touches.length === 2) pinch = { d: dist(e.touches), k }; }, { passive: true })
    .on("touchmove", (e) => { if (pinch && e.touches.length === 2) { k = clampK(pinch.k * dist(e.touches) / pinch.d); render(); } }, { passive: true })
    .on("touchend", () => { pinch = null; });
  svg.on("pointermove", (e) => o.onHover(e.target.getAttribute?.("data-code") || null, e)).on("pointerleave", () => o.onHover(null));
  svg.on("click", (e) => { const c = e.target.getAttribute?.("data-code"); if (c) o.onSelect(c); });
  svg.on("dblclick", (e) => { const c = e.target.getAttribute?.("data-code"); if (c) { e.preventDefault(); (o.onDouble || o.onSelect)(c); } });
  const clampK = (v) => Math.max(0.8, Math.min(10, v));

  function size() { W = Math.max(300, stage.clientWidth); H = Math.max(320, Math.min(680, Math.round(W * 0.68))); R0 = Math.min(W, H) / 2 - 14; svg.attr("viewBox", `0 0 ${W} ${H}`); proj.translate([W / 2, H / 2]); }
  function render() {
    proj.rotate(rot).scale(R0 * k);
    const r = R0 * k;
    atmo.attr("cx", W / 2).attr("cy", H / 2).attr("r", r * 1.07); shade.attr("cx", W / 2).attr("cy", H / 2).attr("r", r);
    sphere.attr("d", path({ type: "Sphere" })); grat.attr("d", path(d3.geoGraticule10()));
    land.attr("d", path).attr("fill", (d) => (d.id === sel ? C.landSel : o.landFill?.(d.id) || C.land))
      .attr("stroke", (d) => (d.id === sel ? "#fff" : hi.has(d.id) ? "#D6A34D" : C.border)).attr("stroke-width", (d) => (d.id === sel ? 1.6 : hi.has(d.id) ? 1.1 : 0.5));
    // markers: visible hemisphere only, zoom-aware size, greedy declutter (largest first; selected and pinned always shown)
    const center = [-rot[0], -rot[1]], zf = Math.min(1.7, Math.sqrt(k));
    const vis = marks.filter((m) => d3.geoDistance(m.at, center) < Math.PI / 2 - 0.04)
      .map((m) => { const [x, y] = proj(m.at); return { ...m, x, y, rr: m.r * zf }; })
      .sort((a, b) => (b.code === sel) - (a.code === sel) || (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || b.rr - a.rr);
    const kept = [];
    for (const m of vis) if (m.code === sel || m.pin || !kept.some((q) => Math.hypot(q.x - m.x, q.y - m.y) < (q.rr + m.rr) * 0.55)) kept.push(m);
    kept.reverse(); // draw small on top of large
    const g = gm.selectAll("g.mk").data(kept, (d) => d.code).join((en) => { const e = en.append("g").attr("class", "mk"); e.append("circle").attr("class", "hit"); e.append("circle").attr("class", "dot"); return e; });
    g.attr("transform", (d) => `translate(${d.x},${d.y})`);
    g.select(".hit").attr("r", (d) => Math.max(d.rr + 7, 11)).attr("fill", "transparent").attr("data-code", (d) => d.code).style("cursor", "pointer");
    g.select(".dot").attr("r", (d) => d.rr).attr("data-code", (d) => d.code).style("cursor", "pointer").attr("fill", (d) => d.color).attr("fill-opacity", (d) => d.opacity ?? 0.8)
      .attr("stroke", (d) => (d.code === sel ? "#fff" : d.stroke || "#0B1118")).attr("stroke-width", (d) => (d.code === sel ? 3 : 1.4)).attr("stroke-dasharray", (d) => (d.dashed ? "4 3" : null));
  }
  function flyTo(at, kTo) {
    if (!at) return; stop();
    const from = rot.slice(), k0 = k, to = [-at[0], -at[1], 0]; let dl = to[0] - from[0]; dl = ((dl + 540) % 360) - 180;
    if (REDUCED) { rot = to; k = kTo; render(); return; }
    d3.select({}).transition().duration(850).ease(d3.easeCubicInOut).tween("r", () => (t) => { rot = [from[0] + dl * t, from[1] + (to[1] - from[1]) * t, 0]; k = k0 + (kTo - k0) * t; render(); });
  }
  function zoom(f) { stop(); const k0 = k, k1 = clampK(k * f); if (REDUCED) { k = k1; render(); } else d3.select({}).transition().duration(280).tween("k", () => (t) => { k = k0 + (k1 - k0) * t; render(); }); later(); }
  function stop() { clearTimeout(idle); lastT = 0; idle = 0; spinning = false; }
  let spinning = false;
  function later() { clearTimeout(idle); if (spin && !REDUCED) idle = setTimeout(() => { spinning = true; requestAnimationFrame(tick); }, 4000); }
  function tick(t) { if (!spinning || !spin || !svg.node().isConnected) return; const dt = lastT ? Math.min(50, t - lastT) : 16; lastT = t; rot = [rot[0] + dt * 0.006, rot[1], 0]; render(); requestAnimationFrame(tick); }
  size(); render();
  return {
    setMarkers(m) { marks = m; render(); }, setSelected(c) { sel = c; render(); }, setHighlight(codes) { hi = new Set(codes); render(); },
    flyTo, zoom, view(at, kk) { rot = [-at[0], -at[1], 0]; k = kk; render(); }, get k() { return k; },
    setSpin(on) { spin = !!on && !REDUCED; if (spin) later(); else stop(); }, reduced: REDUCED,
    resize() { size(); render(); }, refresh: render,
  };
}
