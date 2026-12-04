// @ts-check
import { $, badge, esc, f, note, src } from "/eqd/ui.js";
import { byId, relationsOf } from "/commerce/entities.js";
import { airportIndex, money, routes } from "/commerce/data.js";
import { AIRLINES, airlineFin, picnActions } from "./common.js";
import { networkStats, miniMap } from "./network.js";
export async function mount(root, q) {
  const co = byId(q.get("co") || "") || AIRLINES[0];
  root.innerHTML = `<section class="card"><h2>${esc(co.name)}</h2><p class="loading">Loading…</p></section>`;
  const [fin, R, A] = await Promise.all([airlineFin(), routes(), airportIndex()]);
  const x = fin.by[co.id], ns = networkStats(R, A, co.iata), rel = relationsOf(co.id);
  const finRows = ["revenue", "operatingIncome", "netIncome", "ocf", "capex"].map((k) => [k, x?.raw?.concepts?.[k]?.rows || []]);
  const ends = [...new Set(finRows.flatMap(([, r]) => r.map((y) => y.end)))].sort().slice(-5);
  root.innerHTML = `<section class="card"><header><h2>${esc(co.name)} <span class="muted">${co.ticker} · ${co.iata}/${co.icao}</span></h2><span>${badge("airline · downstream")}</span></header>
    ${picnActions(co)}
    <div class="tiles"><div class="tile"><div class="k">Revenue (latest FY)</div><div class="v">${money(x?.revenue?.val)}</div><div class="s">${x?.revenue?.end ?? "SEC unavailable"}</div></div><div class="tile"><div class="k">Operating margin</div><div class="v">${x?.revenue && x?.opInc ? f((x.opInc.val / x.revenue.val) * 100, 1) + "%" : "—"}</div></div><div class="tile"><div class="k">Hubs / bases</div><div class="v">${co.hubs.length}</div><div class="s">${co.hubs.join(" · ")}</div></div><div class="tile"><div class="k">Nonstop routes (2014)</div><div class="v">${ns.n.toLocaleString()}</div><div class="s">${f(ns.intlShare * 100, 0)}% international · OpenFlights</div></div></div>
    <h3 id="fin">Financial performance (as filed)</h3>
    ${x ? `<div class="tscroll"><table class="t"><thead><tr><th>Item</th>${ends.map((e) => `<th>FY ${e}</th>`).join("")}</tr></thead><tbody>${finRows.map(([k, r]) => `<tr><td>${{ revenue: "Revenue", operatingIncome: "Operating income", netIncome: "Net income", ocf: "Operating cash flow", capex: "Capital expenditure" }[k]}</td>${ends.map((e) => { const y = r.find((z) => z.end === e); return `<td>${money(y?.val)}${y?.revised ? " <span class='warn' title='revised in a later filing'>r</span>" : ""}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>${src(`SEC EDGAR XBRL — <a href="${esc(x.url || "#")}" target="_blank" rel="noopener">filings</a>`)}` : `<p class="warn">SEC data unavailable — nothing is simulated here.</p>`}
    <div class="grid2"><div><h3>Network (OpenFlights, June 2014 — historical)</h3><div id="mm"></div></div><div><h3>Top airports by nonstop routes</h3><table class="t"><thead><tr><th>Airport</th><th>Routes</th><th>Country</th></tr></thead><tbody>${ns.top.slice(0, 10).map(([c, n]) => { const a = A.map.get(c); return `<tr><td><a data-go="airport?iata=${c}" href="#">${c}</a> ${esc(a?.name || "")}</td><td>${n}</td><td>${a?.country || ""}</td></tr>`; }).join("")}</tbody></table></div></div>
    <h3>Relationships</h3>${rel.length ? `<ul>${rel.map((r) => `<li>${esc(r.label)} <span class="cite">— ${esc(r.src)}${r.verified ? "" : " · unverified"}</span></li>`).join("")}</ul>` : `<p class="muted">None recorded.</p>`}
    <div class="actions"><span class="lab">SIMBA AIR:</span><a data-go="network?co=${co.id}" href="#">Routes & network</a><a data-go="supply-chain?co=${co.id}" href="#">Supply chain</a><a data-go="payments?co=${co.id}" href="#">Payment opportunity</a><a data-go="fuel?co=${co.id}" href="#">Fuel sensitivity</a><a data-go="flights?co=${co.id}" href="#">Live aircraft</a></div>
    ${note("Fleet counts, passengers carried and fuel gallons are disclosed in 10-K text tables rather than standard XBRL tags, so they are not extracted automatically yet.")}</section>`;
  miniMap($("#mm", root), R.airlines[co.iata] || [], A, co.hubs);
}
