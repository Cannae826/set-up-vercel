// @ts-check
/* ESG — estimated CO₂ of aircraft observed airborne now (OpenAP fuel flow × 3.16), cruise efficiency by type, and the
 * methodology. Reported airline emissions, SAF uptake and CORSIA/EU ETS positions are marked unavailable. */
import { esc } from "/eqd/ui.js";
import { LIVE, onLive, aircraftDb, tag, unavailable, n0, utc } from "./feed.js";
import { fuelFlow, resolveType, CO2_PER_KG_FUEL } from "./ref.js";
import { ref, enrich } from "./tracker.js";

export function fleetRate(db, list) { let kg = 0, n = 0, skip = 0; const byReg = new Map(), byType = new Map(); for (const a of list) { if (a.ground || !a.alt || !a.gs) continue; const r = fuelFlow(db, a.type, a.gs, a.alt, a.vs || 0); if (!r) { skip++; continue; } const c = r.kgPerS * 3600 * CO2_PER_KG_FUEL; kg += c; n++; byReg.set(a.region, (byReg.get(a.region) || 0) + c); byType.set(r.code, (byType.get(r.code) || 0) + c); } return { kg, n, skip, byReg, byType }; }
export async function mount(root) {
  const [db, R] = await Promise.all([aircraftDb(), ref()]);
  root.innerHTML = `<section class="card"><header><h2><span class="code">ESG</span>Emissions</h2><span id="st"></span></header><div class="tiles" id="tl"></div><div class="grid2" style="margin-top:8px"><div><h3>By region</h3><div id="reg"></div></div><div><h3>By aircraft type</h3><div class="tscroll" id="ty"></div></div></div></section>
    <div class="grid2"><section class="card"><header><h2>Methodology</h2></header><ol class="note" style="padding-left:18px"><li>Take each airborne aircraft in the live snapshot with an OpenAP-modelled type and reported speed and altitude.</li><li>Estimate fuel flow with OpenAP (drag polar + engine fuel model; ISA; mass OEW + 60% of the MTOW−OEW range; ground speed used as airspeed — wind ignored).</li><li>CO₂ = ${CO2_PER_KG_FUEL} kg per kg of jet fuel (ICAO CORSIA default for Jet A/A-1), tank-to-wake; non-CO₂ effects (contrails, NOx) excluded.</li><li>Sum to an instantaneous rate (t CO₂ per hour). It covers only aircraft in receiver coverage and modelled types, so it is a partial, order-of-magnitude indicator — not an inventory.</li></ol></section>
    <section class="card"><header><h2>Reported data</h2></header><dl class="kv"><dt>Airline Scope 1 emissions</dt><dd>${unavailable("Company sustainability reports / CDP — not yet integrated")}</dd><dt>SAF use</dt><dd>${unavailable("Company reports; IATA estimates — not yet integrated")}</dd><dt>CORSIA / EU ETS positions</dt><dd>${unavailable("ICAO CORSIA CCR, EU Union Registry — not yet integrated")}</dd><dt>Global aviation CO₂</dt><dd>${unavailable("IEA / ICAO annual estimates — not yet integrated")}</dd></dl></section></div>`;
  const paint = () => { if (!LIVE.meta) return; for (const a of LIVE.list) enrich(a, R); const r = fleetRate(db, LIVE.list);
    root.querySelector("#st").innerHTML = `${tag("estimated")} <span class="muted">from snapshot ${utc(LIVE.meta.generated)}</span>`;
    root.querySelector("#tl").innerHTML = `<div class="tile"><div class="k">CO₂ rate, modelled aircraft</div><div class="v">${n0(r.kg / 1000)} t/h</div><div class="s">${n0(r.n)} airborne aircraft</div></div><div class="tile"><div class="k">Average per aircraft</div><div class="v">${r.n ? n0(r.kg / r.n) : "—"} kg/h</div></div><div class="tile"><div class="k">Not modelled</div><div class="v">${n0(r.skip)}</div><div class="s">type missing or not in OpenAP</div></div>`;
    const mx = Math.max(1, ...r.byReg.values()); root.querySelector("#reg").innerHTML = `<table class="t">${[...r.byReg].sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td class="l">${esc(k)}</td><td style="width:45%"><div class="bar"><i style="width:${(100 * v) / mx}%"></i></div></td><td>${n0(v / 1000)} t/h</td></tr>`).join("")}</table>`;
    root.querySelector("#ty").innerHTML = `<table class="t"><tr><th>Type</th><th class="l">Name</th><th>t CO₂/h</th></tr>${[...r.byType].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => `<tr><td>${k}</td><td class="l">${esc(db.types[k].name)}</td><td>${(v / 1000).toFixed(1)}</td></tr>`).join("")}</table>`; };
  return { dispose: onLive(paint) };
}
