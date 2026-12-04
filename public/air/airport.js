// @ts-check
import { $, esc, f, note, src } from "/eqd/ui.js";
import { COMPANIES, FACILITIES, byId } from "/commerce/entities.js";
import { airportIndex, airlines, money, routes } from "/commerce/data.js";
import { picnActions } from "./common.js";
export async function mount(root, q) {
  const [A, R, AL] = await Promise.all([airportIndex(), routes(), airlines()]); const iata = (q.get("iata") || "JFK").toUpperCase(), a = A.map.get(iata);
  if (!a) { root.innerHTML = `<section class="card"><p class="warn">Unknown airport ${esc(iata)}.</p></section>`; return; }
  const fac = FACILITIES.find((x) => x.iata === iata), op = fac ? byId(fac.operator) : null;
  const byAirline = Object.entries(R.airlines).map(([al, rs]) => [al, rs.filter(([s, d]) => s === iata || d === iata).length]).filter(([, n]) => n).sort((x, y) => y[1] - x[1]);
  const icaoByIata = Object.fromEntries(Object.entries(AL.byIcao).map(([icao, v]) => [v[0], [icao, v[1]]]));
  const tracked = (al) => COMPANIES.find((c) => c.iata === al && c.kind === "airline");
  const P = { enpl: 0, spend: 25, card: 0.9 };
  root.innerHTML = `<section class="card"><header><h2>${esc(a.iata)} — ${esc(a.name)}</h2><span class="muted">${esc(a.city)}, ${a.country} · ${f(a.lat, 3)}, ${f(a.lon, 3)}</span></header>
    ${op ? `<p>Operator: <b>${esc(op.name)}</b> <span class="cite">(${esc(fac.src)})</span></p>${picnActions(op)}` : `<p class="muted">Operator not in the shared registry yet.</p>`}
    <div class="grid2"><div><h3>Airlines serving (nonstop routes touching ${iata}, 2014)</h3><table class="t"><thead><tr><th>Airline</th><th>Routes</th></tr></thead><tbody>${byAirline.slice(0, 15).map(([al, n]) => { const t = tracked(al); return `<tr><td>${t ? `<a data-go="airline?co=${t.id}" href="#">${esc(t.name)}</a>` : esc(icaoByIata[al]?.[1] || al)} <span class="muted">${al}</span></td><td>${n}</td></tr>`; }).join("")}</tbody></table></div>
    <div><h3>Airport commercial activity — model</h3><div class="form"><label>Annual enplanements (passengers)<input id="en" type="number" placeholder="enter from airport statistics"></label><label>Spend per enplanement — concessions, parking ($)<input id="sp" type="number" value="25"></label><label>Card share of that spend<input id="cs" type="number" step="0.05" value="0.9"></label></div><div id="out" class="note">Enter enplanements (published by the airport operator or the FAA CY enplanement report) to estimate concession and parking card volume.</div></div></div>
    ${note("Concession and parking spend per passenger and its card share are user assumptions. Results are modeled, not actual transaction data.")}${src(`${esc(A.source)}; ${esc(R.source)}`)}</section>`;
  const calc = () => { const en = +/** @type {HTMLInputElement} */ ($("#en", root)).value, sp = +/** @type {HTMLInputElement} */ ($("#sp", root)).value, cs = +/** @type {HTMLInputElement} */ ($("#cs", root)).value; if (!en) return; $("#out", root).innerHTML = `Modeled concession & parking spend <b>${money(en * sp)}</b> · card volume <b>${money(en * sp * cs)}</b> <span class="kind k-modeled">Modeled</span> from <span class="kind k-hypothetical">Assumption</span> inputs.`; };
  root.addEventListener("input", calc);
}
