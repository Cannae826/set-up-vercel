// @ts-check
import { $, esc, f, note, src } from "/eqd/ui.js";
import { byId } from "/commerce/entities.js";
import { airportIndex, routes } from "/commerce/data.js";
import { AIRLINES } from "./common.js";
/** Route statistics for an airline IATA code from the OpenFlights snapshot. */
export function networkStats(R, A, iata) {
  const rs = R.airlines[iata] || [], deg = new Map(); let intl = 0;
  for (const [s, d] of rs) { deg.set(s, (deg.get(s) || 0) + 1); deg.set(d, (deg.get(d) || 0) + 1); const cs = A.map.get(s)?.country, cd = A.map.get(d)?.country; if (cs && cd && cs !== cd) intl++; }
  return { n: rs.length, intlShare: rs.length ? intl / rs.length : 0, top: [...deg].sort((a, b) => b[1] - a[1]), countries: new Set(rs.flatMap(([s, d]) => [A.map.get(s)?.country, A.map.get(d)?.country]).filter(Boolean)).size };
}
/** Equirectangular route map (SVG). */
export function miniMap(el, rs, A, hubs = []) {
  const W = 760, H = 380, X = (lon) => ((lon + 180) / 360) * W, Y = (lat) => ((90 - lat) / 180) * H, seen = new Set();
  const lines = rs.slice(0, 2500).map(([s, d]) => { const a = A.map.get(s), b = A.map.get(d); if (!a || !b || Math.abs(a.lon - b.lon) > 180) return ""; seen.add(s); seen.add(d); return `<line x1="${X(a.lon).toFixed(1)}" y1="${Y(a.lat).toFixed(1)}" x2="${X(b.lon).toFixed(1)}" y2="${Y(b.lat).toFixed(1)}"/>`; }).join("");
  const dots = [...seen].map((c) => { const a = A.map.get(c); return `<circle cx="${X(a.lon).toFixed(1)}" cy="${Y(a.lat).toFixed(1)}" r="${hubs.includes(c) ? 3.2 : 1.3}" fill="${hubs.includes(c) ? "#C2185B" : "#1565C0"}"><title>${c} ${esc(a.name)}</title></circle>`; }).join("");
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="mini-map" role="img" aria-label="Route map"><rect width="${W}" height="${H}" fill="#F5F7FA"/>${[-60, -30, 0, 30, 60].map((l) => `<line x1="0" x2="${W}" y1="${Y(l)}" y2="${Y(l)}" stroke="#E3E7EC"/>`).join("")}<g stroke="#1565C0" stroke-opacity=".18" stroke-width=".6">${lines}</g>${dots}</svg><p class="cite">Pink = hubs / bases. Equirectangular projection. ${rs.length > 2500 ? "First 2,500 routes drawn." : ""}</p>`;
}
export async function mount(root, q) {
  const [R, A] = await Promise.all([routes(), airportIndex()]); let co = byId(q.get("co") || "") || AIRLINES[0];
  const draw = () => {
    const ns = networkStats(R, A, co.iata);
    root.innerHTML = `<section class="card"><header><h2>Routes & Network</h2><select id="al">${AIRLINES.map((a) => `<option value="${a.id}" ${a.id === co.id ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></header>
      <p class="warn">OpenFlights route data is a June 2014 snapshot — use it for network shape and airport exposure, not current schedules.</p>
      <div class="tiles"><div class="tile"><div class="k">Nonstop routes</div><div class="v">${ns.n.toLocaleString()}</div></div><div class="tile"><div class="k">International share</div><div class="v">${f(ns.intlShare * 100, 0)}%</div><div class="s">of routes (count-based, not passengers)</div></div><div class="tile"><div class="k">Countries served</div><div class="v">${ns.countries}</div></div><div class="tile"><div class="k">Airports served</div><div class="v">${ns.top.length}</div></div></div>
      <div id="mm"></div>
      <h3>Airport exposure</h3><div class="tscroll"><table class="t"><thead><tr><th>Airport</th><th>City</th><th>Country</th><th>Routes touching</th><th>Share of network</th></tr></thead><tbody>${ns.top.slice(0, 25).map(([c, n]) => { const a = A.map.get(c); return `<tr><td><a data-go="airport?iata=${c}" href="#">${c}</a> ${esc(a?.name || "")}</td><td>${esc(a?.city || "")}</td><td>${a?.country}</td><td>${n}</td><td>${f((n / (2 * ns.n)) * 100, 1)}%</td></tr>`; }).join("")}</tbody></table></div>
      ${note("Route-count exposure is a proxy: it ignores frequency, gauge and fares. Passenger-weighted exposure needs BTS T-100 segment data (public; not yet ingested).")}${src(`${esc(R.source)} · ${esc(A.source)}`)}</section>`;
    miniMap($("#mm", root), R.airlines[co.iata] || [], A, co.hubs);
    /** @type {HTMLSelectElement} */ ($("#al", root)).onchange = (e) => { co = byId(/** @type {HTMLSelectElement} */ (e.target).value); history.replaceState({}, "", `/terminal/air/network?co=${co.id}`); draw(); };
  };
  draw();
}
