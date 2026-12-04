// @ts-check
/* FUEL — jet fuel and crude prices (FRED/EIA), jet-crack spread, and an OpenAP trip-fuel estimator. Definitions keep
 * fuel burn, uplift, purchases and expenditure apart. No dummy series: if FRED is unreachable, prices are unavailable. */
import { esc, lineChart } from "/eqd/ui.js";
import { fredLive, aircraftDb, tag, unavailable, n0 } from "./feed.js";
import { resolveType, fuelFlow, CO2_PER_KG_FUEL } from "./ref.js";

export const JET_KG_PER_GAL = 3.04; // Jet A density ≈ 0.803 kg/L × 3.785 L/gal (assumption; varies with temperature)
/** Simple trip estimate: climb/descent allowance + cruise at OpenAP cruise Mach and altitude. */
export function tripFuel(db, type, km, altFt = null) {
  const code = resolveType(db, type); if (!code) return null; const t = db.types[code], ft = altFt ?? Math.min(39000, (t.cruise?.height || 11000) * 3.28084);
  const T = Math.max(288.15 - 0.0065 * ft * 0.3048, 216.65), tas = (t.cruise?.mach || 0.78) * Math.sqrt(1.4 * 287.05 * T) / 0.514444, r = fuelFlow(db, code, tas, ft); if (!r) return null;
  const hrs = km / (tas * 1.852), cruise = r.kgPerS * 3600 * hrs, climbExtra = r.kgPerS * 3600 * 0.35; // ~20 min at ~2× cruise flow for climb, partly offset by descent
  return { code, ft, tas, hrs, cruiseKgH: r.kgPerS * 3600, kg: cruise + climbExtra, model: r.model };
}
export async function mount(root) {
  const db = await aircraftDb();
  root.innerHTML = `<section class="card"><header><h2><span class="code">FUEL</span>Jet Fuel</h2><span id="st"></span></header><div class="tiles" id="tl"></div><div id="ch" style="margin-top:8px"></div><div id="ch2"></div><p class="src" id="src"></p></section>
    <div class="grid2"><section class="card"><header><h2>Trip fuel estimator</h2>${tag("estimated")}</header><div class="form"><label>Aircraft type<select id="ty">${Object.entries(db.types).map(([k, t]) => `<option value="${k}"${k === "A320" ? " selected" : ""}>${k} — ${esc(t.name)}</option>`).join("")}</select></label><label>Distance km<input id="km" type="number" value="1500" min="100" max="16000"></label><label>Cruise altitude ft<input id="alt" type="number" value="" placeholder="OpenAP cruise"></label><label>Jet fuel $/gal<input id="px" type="number" step="0.01" placeholder="latest FRED"></label></div><div id="out" style="margin-top:8px"></div></section>
    <section class="card"><header><h2>Definitions</h2></header><dl class="kv" style="grid-template-columns:150px 1fr"><dt>Fuel burn</dt><dd style="text-align:left">Fuel consumed in flight. Estimated here from aircraft performance (OpenAP) — never observed directly.</dd><dt>Fuel uplift</dt><dd style="text-align:left">Fuel loaded at an airport. Includes tankering for later sectors; differs from burn. ${unavailable("Airport/supplier data — not public")}</dd><dt>Fuel purchases</dt><dd style="text-align:left">Volume and price an airline contracts with suppliers, including hedges. ${unavailable("Company disclosures — not yet parsed")}</dd><dt>Fuel expenditure</dt><dd style="text-align:left">Fuel cost recognised in the income statement (10-K “aircraft fuel and related taxes”). ${unavailable("10-K line item — not yet parsed")}</dd></dl>
      <p class="note">Spot jet fuel (US Gulf Coast) is a benchmark, not what any airline pays: into-plane prices add transport, storage, fees and taxes, and hedging changes realised cost.</p></section></div>`;
  const $ = (s) => /** @type {HTMLInputElement} */ (root.querySelector(s));
  let lastJet = null;
  try { const j = await fredLive(["DJFUELUSGULF", "DCOILBRENTEU", "DCOILWTICO"]), S = j.series || {}, jet = S.DJFUELUSGULF?.data || [], br = S.DCOILBRENTEU?.data || [], wt = S.DCOILWTICO?.data || [];
    if (!jet.length) throw new Error(Object.values(j.errors || {}).join("; ") || "no data");
    const last = (d) => d[d.length - 1], ago = (d, days) => { const t = Date.parse(last(d)[0]) - days * 864e5; let b = d[0]; for (const p of d) if (Date.parse(p[0]) <= t) b = p; return b; }; lastJet = last(jet)[1];
    const brM = new Map(br.map((p) => [p[0], p[1]])), crack = jet.filter((p) => brM.has(p[0])).map((p) => [p[0], p[1] * 42 - /** @type {number} */ (brM.get(p[0]))]);
    const tile = (k, d, u, dp = 2) => d.length ? `<div class="tile"><div class="k">${k}</div><div class="v">${u}${last(d)[1].toFixed(dp)}</div><div class="s">${last(d)[0]} · 1y ${(((last(d)[1] / ago(d, 365)[1]) - 1) * 100).toFixed(0)}%</div></div>` : "";
    $("#tl").innerHTML = tile("Jet fuel, US Gulf ($/gal)", jet, "$") + tile("Brent ($/bbl)", br, "$") + tile("WTI ($/bbl)", wt, "$") + (crack.length ? `<div class="tile"><div class="k">Jet crack vs Brent ($/bbl)</div><div class="v">$${last(crack)[1].toFixed(1)}</div><div class="s">jet×42 − Brent ${tag("estimated")}</div></div>` : "");
    const since = (d) => d.filter((p) => p[0] >= "2019-01-01");
    lineChart(/** @type {any} */ ($("#ch")), [{ name: "Jet fuel $/bbl (×42)", color: "#38BDF8", data: since(jet).map((p) => [p[0], p[1] * 42]) }, { name: "Brent $/bbl", color: "#94A3B8", data: since(br) }], { h: 230, yfmt: (v) => `$${v.toFixed(0)}` });
    lineChart(/** @type {any} */ ($("#ch2")), [{ name: "Jet crack spread vs Brent $/bbl", color: "#A78BFA", data: since(crack) }], { h: 150, ref: [0], yfmt: (v) => `$${v.toFixed(0)}` });
    root.querySelector("#st").innerHTML = tag("reported", "FRED / EIA");
    root.querySelector("#src").innerHTML = `Source: FRED (Federal Reserve Bank of St. Louis), series DJFUELUSGULF, DCOILBRENTEU, DCOILWTICO — EIA spot prices, daily. Latest observation ${esc(last(jet)[0])}.`;
  } catch (e) { $("#tl").innerHTML = `<p class="warn">FRED unavailable: ${esc(/** @type {any} */ (e).message || e)}. Prices are shown as unavailable rather than simulated.</p>`; root.querySelector("#st").innerHTML = tag("unavailable"); }
  const calc = () => { const r = tripFuel(db, $("#ty").value, +$("#km").value, $("#alt").value ? +$("#alt").value : null), px = $("#px").value ? +$("#px").value : lastJet;
    root.querySelector("#out").innerHTML = r ? `<dl class="kv"><dt>Cruise</dt><dd>${n0(r.ft)} ft · ${n0(r.tas)} kt TAS · ${r.hrs.toFixed(2)} h</dd><dt>Cruise fuel flow</dt><dd>${n0(r.cruiseKgH)} kg/h</dd><dt>Trip fuel (est.)</dt><dd><b>${n0(r.kg)} kg</b> ≈ ${n0(r.kg / JET_KG_PER_GAL)} US gal</dd><dt>CO₂</dt><dd>${n0(r.kg * CO2_PER_KG_FUEL)} kg</dd><dt>Fuel cost at ${px ? `$${px.toFixed(2)}/gal` : "—"}</dt><dd>${px ? `$${n0((r.kg / JET_KG_PER_GAL) * px)}` : unavailable("enter a price")}</dd></dl><p class="src">${esc(r.model)}. Mass OEW + 60% of (MTOW − OEW); ISA, still air; climb approximated as +0.35 h of cruise flow; no taxi, reserves, alternates or tankering. Density ${JET_KG_PER_GAL} kg/gal assumed. Engineering estimate for comparison only.</p>` : `<p class="muted">This type lacks the data for an estimate.</p>`; };
  root.querySelector(".form")?.addEventListener("input", calc); calc();
}
