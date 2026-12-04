// @ts-check
import { $, badge, esc, f, lineChart, note, src } from "/eqd/ui.js";
import { COMPANIES, RELATIONSHIPS, byId } from "/commerce/entities.js";
import { airports, fred, money } from "/commerce/data.js";
import { AIRLINES, airlineFin } from "./common.js";

export async function mount(root) {
  root.innerHTML = `<section class="card"><header><h2>SIMBA AIR — Aviation & Supply Chain Intelligence</h2><span>${badge("beta")}</span></header><p class="loading">Loading filings, airports and market series…</p></section>`;
  const [fin, ap, F] = await Promise.all([airlineFin(), airports().catch(() => null), fred(["DJFUELUSGULF", "LOADFACTOR", "CUSR0000SETG01"])]);
  const fuel = F.series.DJFUELUSGULF?.data || [], lf = F.series.LOADFACTOR?.data || [], cpi = F.series.CUSR0000SETG01?.data || [];
  const last = (d) => d.at(-1), yoy = (d) => { const l = last(d); if (!l) return null; const t = Date.parse(l[0]) - 365 * 864e5; const p = d.find((x) => Date.parse(x[0]) >= t); return p ? l[1] / p[1] - 1 : null; };
  const rows = AIRLINES.map((a) => { const x = fin.by[a.id], cob = RELATIONSHIPS.filter((r) => r.type === "cobrand_card" && r.a === a.id).map((r) => byId(r.b)?.name.split(" (")[0]).join(", ");
    return `<tr><td><a data-go="airline?co=${a.id}" href="#">${esc(a.name)}</a> <span class="muted">${a.ticker}</span></td><td>${money(x?.revenue?.val)}</td><td>${money(x?.opInc?.val)}</td><td>${x?.revenue && x?.opInc ? f((x.opInc.val / x.revenue.val) * 100, 1) + "%" : "—"}</td><td>${money(x?.net?.val)}</td><td class="muted">${x?.revenue?.end ?? "—"}</td><td>${a.hubs.length}</td><td>${esc(cob)}</td></tr>`; }).join("");
  const dummy = F.mode === "dummy";
  root.innerHTML = `${dummy ? `<div class="beta dummy" style="margin:10px 0 0">BETA · Market series below are dummy data (FRED unreachable) — simulated, not real.</div>` : ""}
  <section class="card"><header><h2>SIMBA AIR — Aviation & Supply Chain Intelligence</h2><span>${badge(fin.ok ? "SEC EDGAR filings" : "SEC unavailable", fin.ok ? "obs" : "warn")}</span></header>
    <div class="tiles">
      <div class="tile"><div class="k">US airlines tracked</div><div class="v">${AIRLINES.length}</div><div class="s">${COMPANIES.filter((c) => c.tier === "upstream" || c.tier === "midstream").length} supply-chain companies</div></div>
      <div class="tile"><div class="k">Airports (scheduled service)</div><div class="v">${ap ? ap.rows.length.toLocaleString() : "—"}</div><div class="s">OurAirports, large + medium</div></div>
      <div class="tile"><div class="k">Jet fuel, US Gulf Coast</div><div class="v">${last(fuel) ? "$" + f(last(fuel)[1], 2) : "—"}</div><div class="s">per gallon · ${last(fuel)?.[0] ?? ""} · ${yoy(fuel) != null ? f(yoy(fuel) * 100, 1) + "% y/y" : ""}</div></div>
      <div class="tile"><div class="k">US load factor</div><div class="v">${last(lf) ? f(last(lf)[1], 1) + "%" : "—"}</div><div class="s">${last(lf)?.[0] ?? ""} · BTS</div></div>
      <div class="tile"><div class="k">CPI airline fares</div><div class="v">${last(cpi) ? f(last(cpi)[1], 1) : "—"}</div><div class="s">${yoy(cpi) != null ? f(yoy(cpi) * 100, 1) + "% y/y" : ""} · BLS</div></div>
    </div>
    <h3>Airlines — latest fiscal year (as filed)</h3>
    ${fin.ok ? "" : `<p class="warn">SEC EDGAR could not be reached (${esc(fin.error)}). Financial columns are empty; figures are never simulated.</p>`}
    <div class="tscroll"><table class="t"><thead><tr><th>Airline</th><th>Revenue</th><th>Operating income</th><th>Op. margin</th><th>Net income</th><th>FY end</th><th>Hubs</th><th>Co-brand card issuer(s)</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${src("SEC EDGAR XBRL company facts (10-K, first-reported values). Co-brand issuers: company 10-K disclosures and public announcements — unverified in this registry.")}
  </section>
  <div class="grid2"><section class="card"><h2>Jet fuel price</h2><div id="c1"></div>${src(`${dummy ? "BETA dummy series" : "EIA via FRED (DJFUELUSGULF)"}`)}</section><section class="card"><h2>Load factor & airline fares</h2><div id="c2"></div><div id="c3"></div>${src(dummy ? "BETA dummy series" : "BTS via FRED (LOADFACTOR); BLS via FRED (CUSR0000SETG01)")}</section></div>
  <section class="card"><h2>Where to go next</h2><div class="routine">
    <a data-go="flights" href="#">3D Flight Tracker<small>Live aircraft (OpenSky) on a 3D globe; click an aircraft to open its airline</small></a>
    <a data-go="supply-chain" href="#">Supply chain<small>Upstream OEMs and engines → lessors, MRO and fuel → airlines, airports, distribution → payments</small></a>
    <a data-go="payments" href="#">Payment opportunities<small>Reported revenue → modeled card volume by channel, cross-border and corporate share</small></a>
    <a href="/terminal/picn">Pricing Intelligence & Contract Negotiation ↗<small>Contracts, pricing engine, deal economics, negotiation and consulting cases</small></a></div></section>`;
  lineChart($("#c1", root), [{ name: "Jet fuel $/gal", data: fuel.slice(-800) }], { yfmt: (v) => "$" + f(v, 2), h: 220 });
  lineChart($("#c2", root), [{ name: "Load factor %", data: lf.slice(-120), color: "#00897B" }], { yfmt: (v) => f(v, 0), h: 150 });
  lineChart($("#c3", root), [{ name: "CPI airline fares", data: cpi.slice(-120), color: "#7B1FA2" }], { yfmt: (v) => f(v, 0), h: 150 });
}
