// @ts-check
import { $, esc, f, src } from "/eqd/ui.js";
import { FACILITIES, byId } from "/commerce/entities.js";
import { airportIndex, routes } from "/commerce/data.js";
export async function mount(root, q) {
  const [A, R] = await Promise.all([airportIndex(), routes()]); let flt = { q: q.get("q") || "", cc: q.get("cc") || "US", size: "L" };
  const draw = () => {
    const rows = [...A.map.values()].filter((a) => (!flt.cc || a.country === flt.cc) && (!flt.size || a.size === flt.size) && (!flt.q || `${a.iata} ${a.name} ${a.city}`.toLowerCase().includes(flt.q.toLowerCase()))).sort((a, b) => (R.degree[b.iata] || 0) - (R.degree[a.iata] || 0)).slice(0, 300);
    $("#tb", root).innerHTML = rows.map((a) => { const fac = FACILITIES.find((x) => x.iata === a.iata); return `<tr><td><a data-go="airport?iata=${a.iata}" href="#">${a.iata}</a></td><td>${esc(a.name)}</td><td>${esc(a.city)}</td><td>${a.country}</td><td>${a.size === "L" ? "Large" : "Medium"}</td><td>${R.degree[a.iata] || 0}</td><td>${fac ? esc(byId(fac.operator)?.name || "") : ""}</td></tr>`; }).join("");
    $("#cnt", root).textContent = `${rows.length} shown`;
  };
  root.innerHTML = `<section class="card"><header><h2>Airports</h2><span class="muted" id="cnt"></span></header>
    <div class="row"><input id="q" placeholder="Search IATA, name, city" value="${esc(flt.q)}"><label class="muted">Country <input id="cc" value="${esc(flt.cc)}" size="3" placeholder="all"></label><label class="muted">Size <select id="sz"><option value="L">Large</option><option value="M">Medium</option><option value="">All</option></select></label></div>
    <div class="tscroll"><table class="t"><thead><tr><th>IATA</th><th>Name</th><th>City</th><th>Country</th><th>Size</th><th>Nonstop routes (2014)</th><th>Operator (registry)</th></tr></thead><tbody id="tb"></tbody></table></div>
    ${src(`${esc(A.source)} — public domain · route counts: OpenFlights (ODbL, 2014)`)}</section>`;
  root.addEventListener("input", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); if (t.id === "q") flt.q = t.value; if (t.id === "cc") flt.cc = t.value.toUpperCase(); if (t.id === "sz") flt.size = t.value; draw(); });
  draw();
}
