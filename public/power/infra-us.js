// @ts-check
/* US regional analytical view (2D, canvas + vendored d3; no WebGL, no third-party tiles). Also the 3D fallback.
 * Zoomed out: hexagonal aggregation in screen space; zoomed in (×4+): individual assets. */
import { infraState as st, scaleVal } from "./infra.js";

export async function createUs(host, states, onPick) {
  // @ts-ignore
  const d3 = window.d3; host.innerHTML = "";
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d"), tip = document.createElement("div"); tip.className = "ctip"; tip.hidden = true;
  host.append(canvas, tip); host.style.position = "relative";
  let W = 0, H = 0, dpr = Math.min(2, devicePixelRatio), proj = d3.geoAlbersUsa(), path = d3.geoPath(proj, ctx), tr = d3.zoomIdentity, all = [], drawn = [], hexes = [], off = 0;
  const size = () => { W = host.clientWidth; H = Math.max(360, host.clientHeight); canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.width = `${W}px`; canvas.style.height = `${H}px`; proj.fitExtent([[10, 10], [W - 10, H - 10]], { type: "Sphere" }).fitExtent([[10, 10], [W - 10, H - 10]], states); };
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = "#0b1118"; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(tr.x, tr.y); ctx.scale(tr.k, tr.k); ctx.lineWidth = 0.8 / tr.k; ctx.strokeStyle = "rgba(160,180,192,.45)"; ctx.beginPath(); path(states); ctx.stroke(); ctx.restore();
    drawn = []; off = 0;
    for (const it of all) { const p = proj([it.lon, it.lat]); if (!p) { off++; continue; } drawn.push({ it, x: p[0] * tr.k + tr.x, y: p[1] * tr.k + tr.y }); }
    const maxK = {}; for (const x of all) maxK[x.kind] = Math.max(maxK[x.kind] || 1e-9, Math.abs(x.value ?? 0));
    if (tr.k < 4 && drawn.length > 60) {
      const r = 13, dx = r * 2 * Math.sin(Math.PI / 3), dy = r * 1.5, m = new Map();
      for (const d of drawn) { const row = Math.round(d.y / dy), col = Math.round((d.x - (row & 1) * dx / 2) / dx), k = `${d.it.kind}|${row}|${col}`; let h = m.get(k); if (!h) m.set(k, (h = { x: col * dx + (row & 1) * dx / 2, y: row * dy, items: [], sum: 0, by: {} })); h.items.push(d.it); h.sum += d.it.value ?? 1; const key = d.it.ref?.fuel || d.it.kind; h.by[key] = (h.by[key] || 0) + Math.abs(d.it.value ?? 1); }
      hexes = [...m.values()]; const hm = {}; for (const h of hexes) { const kd = h.items[0].kind; hm[kd] = Math.max(hm[kd] || 1e-9, Math.abs(h.sum)); }
      for (const h of hexes) { const dom = Object.entries(h.by).sort((a, b) => b[1] - a[1])[0][0], it = h.items.find((x) => (x.ref?.fuel || x.kind) === dom); const s = scaleVal(h.sum, hm[h.items[0].kind], st.log); ctx.globalAlpha = 0.25 + 0.7 * s; ctx.fillStyle = it.color; ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + (i * Math.PI) / 3; ctx.lineTo(h.x + r * 0.95 * Math.cos(a), h.y + r * 0.95 * Math.sin(a)); } ctx.closePath(); ctx.fill(); }
      ctx.globalAlpha = 1;
    } else {
      hexes = [];
      for (const d of drawn) { const s = d.it.value == null ? 0.25 : scaleVal(d.it.value, maxK[d.it.kind], st.log); ctx.globalAlpha = d.it.dashed ? 0.45 : 0.9; ctx.fillStyle = d.it.color; ctx.beginPath(); ctx.arc(d.x, d.y, 2 + 9 * s * st.extrude, 0, 7); ctx.fill(); if (d.it.dashed) { ctx.setLineDash([2, 2]); ctx.strokeStyle = "#fff"; ctx.stroke(); ctx.setLineDash([]); } }
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = "#8fa0a8"; ctx.font = "11px sans-serif"; ctx.fillText(`${tr.k < 4 && hexes.length ? "Hexagon aggregates — zoom in for assets" : "Individual assets"} · ${off ? `${off} outside this projection (e.g. Puerto Rico, non-US)` : ""}`, 10, H - 10);
  }
  const near = (x, y) => { if (hexes.length) { let b = null, bd = 196; for (const h of hexes) { const d = (h.x - x) ** 2 + (h.y - y) ** 2; if (d < bd) { bd = d; b = h; } } return b && { cluster: b.items }; } let b = null, bd = 144; for (const d of drawn) { const q = (d.x - x) ** 2 + (d.y - y) ** 2; if (q < bd) { bd = q; b = d.it; } } return b && { it: b }; };
  const zoom = d3.zoom().scaleExtent([1, 60]).on("zoom", (e) => { tr = e.transform; draw(); });
  d3.select(canvas).call(zoom).on("click", (e) => { const [x, y] = d3.pointer(e); const n = near(x, y); if (n?.cluster) n.cluster.length === 1 ? onPick(n.cluster[0]) : onPick(null, n.cluster); else if (n?.it) onPick(n.it); })
    .on("mousemove", (e) => { const [x, y] = d3.pointer(e), n = near(x, y); if (!n) { tip.hidden = true; return; } tip.hidden = false; tip.style.left = `${Math.min(x + 12, W - 220)}px`; tip.style.top = `${y + 12}px`; tip.textContent = n.it ? `${n.it.label}${n.it.value != null ? ` — ${Math.round(n.it.value).toLocaleString()} ${n.it.unit}` : ""}` : `${n.cluster.length} items — click for summary`; })
    .on("mouseleave", () => (tip.hidden = true));
  const ro = new ResizeObserver(() => { size(); draw(); }); ro.observe(host); size();
  return {
    update(items) { all = items.filter((x) => x.lon != null); draw(); },
    flyTo(lon, lat, dist = 2) { const p = proj([lon, lat]); if (!p) return; const k = Math.max(1, Math.min(40, 6 / dist)); d3.select(canvas).transition().duration(900).call(zoom.transform, d3.zoomIdentity.translate(W / 2 - p[0] * k, H / 2 - p[1] * k).scale(k)); },
    dispose() { ro.disconnect(); d3.select(canvas).on(".zoom", null); host.innerHTML = ""; },
  };
}
