// @ts-check
/* Minimal SVG line charts on the vendored d3 (window.d3). Gaps in data stay gaps. */
export const PALETTE = ["#45B8A9", "#D6A34D", "#6FA3D8", "#C96C69", "#9C8BD6", "#7DBE7A", "#D98B4A", "#C77DA8", "#5FC4D8", "#A8B3B8"];
const TENOR_YRS = { "3M": 0.25, "6M": 0.5, "1Y": 1, "2Y": 2, "3Y": 3, "5Y": 5, "7Y": 7, "10Y": 10, "20Y": 20, "30Y": 30, Long: 25 };

/**
 * @param {HTMLElement} el
 * @param {{series:{key:string,label:string,color:string,data:any[][],hidden?:boolean,step?:boolean,dash?:boolean}[], x:"year"|"date"|"tenor", yFmt?:(v:number)=>string, height?:number, zero?:boolean, note?:string}} o
 */
export function lineChart(el, o) {
  // @ts-ignore
  const d3 = window.d3;
  const W = Math.max(280, el.clientWidth || 600), H = o.height || 260, M = { t: 12, r: 14, b: 26, l: 54 };
  const vis = o.series.filter((s) => !s.hidden && s.data.length);
  if (!vis.length) { el.innerHTML = `<p class="empty">No observations for this selection.</p>`; return; }
  const px = (x) => (o.x === "date" ? new Date(x) : o.x === "tenor" ? TENOR_YRS[x] : x);
  const all = vis.flatMap((s) => s.data);
  const xs = o.x === "date" ? d3.scaleUtc() : o.x === "tenor" ? d3.scaleSqrt() : d3.scaleLinear();
  xs.domain(o.x === "tenor" ? [0, 30] : d3.extent(all, (d) => px(d[0]))).range([M.l, W - M.r]);
  let [y0, y1] = d3.extent(all, (d) => d[1]); if (o.zero) { y0 = Math.min(0, y0); y1 = Math.max(0, y1); }
  const pad = (y1 - y0) * 0.08 || Math.abs(y1) * 0.1 || 1;
  const ys = d3.scaleLinear().domain([y0 - pad, y1 + pad]).nice().range([H - M.b, M.t]);
  const fmt = o.yFmt || ((v) => d3.format(",.2~f")(v));
  const svg = d3.create("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("class", "chart").attr("role", "img");
  svg.append("g").attr("transform", `translate(0,${H - M.b})`).call(o.x === "tenor" ? d3.axisBottom(xs).tickValues(Object.values(TENOR_YRS).filter((v) => v !== 25)).tickFormat((v) => Object.keys(TENOR_YRS).find((k) => TENOR_YRS[k] === v)) : o.x === "year" ? d3.axisBottom(xs).ticks(Math.min(8, W / 80)).tickFormat(d3.format("d")) : d3.axisBottom(xs).ticks(Math.min(8, W / 90)));
  svg.append("g").attr("transform", `translate(${M.l},0)`).call(d3.axisLeft(ys).ticks(5).tickFormat(fmt).tickSize(-(W - M.l - M.r)))
    .call((g) => g.selectAll(".tick line").attr("stroke-opacity", 0.12)).call((g) => g.select(".domain").remove());
  if (ys.domain()[0] < 0 && ys.domain()[1] > 0) svg.append("line").attr("x1", M.l).attr("x2", W - M.r).attr("y1", ys(0)).attr("y2", ys(0)).attr("stroke", "#E5ECEF").attr("stroke-opacity", 0.35);
  for (const s of vis) {
    const line = d3.line().defined((d) => Number.isFinite(d[1])).x((d) => xs(px(d[0]))).y((d) => ys(d[1]));
    if (s.step) line.curve(d3.curveStepAfter);
    svg.append("path").attr("d", line(s.data)).attr("fill", "none").attr("stroke", s.color).attr("stroke-width", 1.8).attr("stroke-dasharray", s.dash ? "5 4" : null);
    if (o.x === "tenor") svg.append("g").selectAll("circle").data(s.data).join("circle").attr("cx", (d) => xs(px(d[0]))).attr("cy", (d) => ys(d[1])).attr("r", 3).attr("fill", s.color);
  }
  const rule = svg.append("line").attr("y1", M.t).attr("y2", H - M.b).attr("stroke", "#E5ECEF").attr("stroke-opacity", 0).style("pointer-events", "none");
  const tip = document.createElement("div"); tip.className = "ctip"; tip.hidden = true;
  svg.append("rect").attr("x", M.l).attr("y", M.t).attr("width", W - M.l - M.r).attr("height", H - M.t - M.b).attr("fill", "transparent")
    .on("pointermove", (e) => {
      const [mx] = d3.pointer(e); const xv = xs.invert(mx);
      const rows = vis.map((s) => { let best = null, bd = Infinity; for (const d of s.data) { const dd = Math.abs(+px(d[0]) - +xv); if (dd < bd) { bd = dd; best = d; } } return best && { s, d: best }; }).filter(Boolean);
      if (!rows.length) return;
      rule.attr("x1", xs(px(rows[0].d[0]))).attr("x2", xs(px(rows[0].d[0]))).attr("stroke-opacity", 0.3);
      tip.hidden = false; tip.style.left = `${Math.min(mx + 12, W - 180) / W * 100}%`;
      tip.innerHTML = rows.map(({ s, d }) => `<div><i style="background:${s.color}"></i>${esc(s.label)} <b>${esc(fmt(d[1]))}</b> <span>${esc(String(d[0]))}</span></div>`).join("");
    })
    .on("pointerleave", () => { tip.hidden = true; rule.attr("stroke-opacity", 0); });
  el.innerHTML = ""; el.classList.add("chartwrap"); el.append(svg.node(), tip);
  if (o.note) { const n = document.createElement("p"); n.className = "note"; n.textContent = o.note; el.append(n); }
}
/** Toggleable legend chips; calls onToggle(key). */
export const legend = (series) => `<div class="legend">${series.map((s) => `<button type="button" class="chip ${s.hidden ? "off" : ""}" data-toggle="${esc(s.key)}"><i style="background:${s.color}"></i>${esc(s.label)}</button>`).join("")}</div>`;
export function esc(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]); }
