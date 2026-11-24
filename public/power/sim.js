// @ts-check
/* Simulation workspaces: Generation & Plants, Merit Order & Dispatch, LMP & Congestion, Renewables & Storage. */
import { dispatch, duckCurve, plantEconomics, powerBalance, twoNode } from "./models.js";
import { $, PAL, S, TECH_COL, api, badge, bind, esc, f, field, kv, lineChart, localHour, meritChart, note, save, src, stackChart, unavailable, when, ymd } from "./ui.js";

/* ---------------- Generation & Plants ---------------- */
const STATES = ["NY", "PA", "NJ", "TX", "CA", "VA", "OH", "IL", "MA", "FL"];
export async function mountGeneration(root) {
  root.innerHTML = `<section class="card"><header><h2>Generator inventory</h2>${badge("obs")}<span class="sp"></span><label>State <select id="st">${STATES.map((s) => `<option ${s === (S.state || "NY") ? "selected" : ""}>${s}</option>`).join("")}</select></label><input id="q" placeholder="Search plant or technology" aria-label="Search generators"></header><div id="inv"><p class="loading">Loading EIA-860M…</p></div></section>
    <section class="card"><header><h2>Plant economics — combined-cycle vs simple-cycle gas</h2>${badge("sim")}</header><div class="side"><div id="pe-in">
      <h3>Market inputs (hypothetical)</h3>${field("power", "Power price", 55, -50, 300, 1, "$/MWh")}${field("gas", "Gas price", 3.5, 0, 20, 0.1, "$/MMBtu")}${field("carbon", "Carbon price", 0, 0, 150, 1, "$/tCO2")}${field("ef", "Gas emission factor", 0.0531, 0.05, 0.06, 0.0001, "tCO2/MMBtu", "Natural gas ≈ 53.06 kg CO2/MMBtu (EPA)")}
      <h3>Combined-cycle (CC) assumptions</h3>${field("ccCap", "Capacity", 600, 50, 2000, 10, "MW")}${field("ccHr", "Heat rate", 6.8, 5.5, 9, 0.05, "MMBtu/MWh")}${field("ccVom", "Variable O&M", 2.5, 0, 15, 0.1, "$/MWh")}${field("ccCf", "Capacity factor", 55, 0, 100, 1, "%")}${field("ccFix", "Fixed O&M", 15, 0, 60, 1, "$/kW-yr")}
      <h3>Simple-cycle (CT) assumptions</h3>${field("ctCap", "Capacity", 200, 20, 1000, 10, "MW")}${field("ctHr", "Heat rate", 10.0, 8, 14, 0.05, "MMBtu/MWh")}${field("ctVom", "Variable O&M", 5, 0, 20, 0.1, "$/MWh")}${field("ctCf", "Capacity factor", 8, 0, 100, 1, "%")}${field("ctFix", "Fixed O&M", 10, 0, 60, 1, "$/kW-yr")}
      </div><div><div id="pe-out"></div>${note("Assumption values are illustrative defaults to edit — not data for any specific plant. Heat rate 6.8 MMBtu/MWh = 6,800 Btu/kWh. Capacity factor applies to nameplate capacity; actual availability and dispatch vary by hour.")}</div></div></section>
    <section class="card"><header><h2>Power balance</h2>${badge("sim")}</header><div class="side"><div id="pb-in">${field("generation", "Generation", 20000, 0, 40000, 50, "MW")}${field("demand", "Demand", 19000, 0, 40000, 50, "MW")}${field("imports", "Imports", 1500, 0, 10000, 50, "MW")}${field("exports", "Exports", 800, 0, 10000, 50, "MW")}${field("charge", "Battery charging", 300, 0, 5000, 10, "MW")}${field("discharge", "Battery discharging", 0, 0, 5000, 10, "MW")}${field("losses", "Losses", 600, 0, 3000, 10, "MW")}</div>
      <div><div class="formula">Generation = Demand + (Exports − Imports) + (Charging − Discharging) + Losses</div><div id="pb-out"></div>${note("Static educational balance for one instant (MW). Real grids balance continuously through automatic generation control, reserves and interchange schedules; this is not a grid-control model.")}</div></div></section>`;
  const inv = async () => {
    S.state = /** @type {any} */ ($("#st")).value; save();
    const r = await api(`eia-plants?state=${S.state}`), el = $("#inv");
    if (r.err) { el.innerHTML = `${unavailable("EIA plant inventory", r.err)}${note("The inventory uses the free EIA Open Data API (Form 860M). It activates when the site owner adds an EIA_API_KEY in Vercel — no paid service. Historical generation and fuel consumption (Form 923) and derived heat rates are the next step after that.")}`; return; }
    const q = /** @type {any} */ ($("#q")).value.trim().toLowerCase(), gens = r.ok.generators.filter((g) => !q || `${g.plant} ${g.technology} ${g.fuel}`.toLowerCase().includes(q));
    const byTech = {}; for (const g of r.ok.generators) byTech[g.technology] = (byTech[g.technology] || 0) + (g.nameplateMW || 0);
    el.innerHTML = `<div class="kpis">${Object.entries(byTech).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([t, v]) => `<div><span>${esc(t)}</span><b>${f(v, "", 0)}</b><small>MW nameplate</small></div>`).join("")}</div>
      <div class="tscroll" style="max-height:420px"><table class="t"><thead><tr><th>Plant</th><th>Plant ID</th><th>Gen.</th><th>Technology</th><th>Fuel</th><th>Status</th><th>Nameplate MW</th><th>Net summer MW</th><th>In service</th></tr></thead><tbody>${gens.slice(0, 400).map((g) => `<tr><td>${esc(g.plant)}</td><td>${esc(g.plantId)}</td><td>${esc(g.generator)}</td><td>${esc(g.technology)}</td><td>${esc(g.fuel)}</td><td>${esc(g.status)}</td><td>${f(g.nameplateMW, "", 1)}</td><td>${f(g.summerMW, "", 1)}</td><td>${esc(g.opYearMonth || "—")}</td></tr>`).join("")}</tbody></table></div>
      ${src(`${esc(r.ok.source)} — period ${esc(r.ok.period)}; ${gens.length} of ${r.ok.generators.length} generators shown${gens.length > 400 ? " (first 400)" : ""}; retrieved ${when(r.ok.retrieved)}. Nameplate capacity is not hourly availability.`)}`;
  };
  $("#st").addEventListener("change", inv); $("#q").addEventListener("input", inv); inv();
  bind($("#pe-in"), (v) => {
    const mk = (p) => plantEconomics({ capMW: v[`${p}Cap`], heatRate: v[`${p}Hr`], fuelPrice: v.gas, power: v.power, vom: v[`${p}Vom`], ef: v.ef, carbonPrice: v.carbon, cf: v[`${p}Cf`] / 100, fixedKwYr: v[`${p}Fix`] });
    const cc = mk("cc"), ct = mk("ct"), row = (l, a, b) => `<tr><td>${l}</td><td>${a}</td><td>${b}</td></tr>`;
    $("#pe-out").innerHTML = `<table class="t"><thead><tr><th></th><th>Combined-cycle</th><th>Simple-cycle</th></tr></thead><tbody>
      ${row("Electricity generated", f(cc.gen, "MWh", 0), f(ct.gen, "MWh", 0))}${row("Fuel burned", f(cc.fuelMMBtu, "MMBtu", 0), f(ct.fuelMMBtu, "MMBtu", 0))}${row("Fuel expense", f(cc.fuelCost, "$"), f(ct.fuelCost, "$"))}${row("Carbon cost", f(cc.carbon, "$"), f(ct.carbon, "$"))}${row("Revenue", f(cc.revenue, "$"), f(ct.revenue, "$"))}
      ${row("Gross spark spread", f(cc.grossSpark, "$/MWh", 2), f(ct.grossSpark, "$/MWh", 2))}${row("Break-even power price", f(cc.breakeven, "$/MWh", 2), f(ct.breakeven, "$/MWh", 2))}${row("Variable margin", `<span class="${cc.varMarginPerMWh < 0 ? "neg" : ""}">${f(cc.varMarginPerMWh, "$/MWh", 2)}</span>`, `<span class="${ct.varMarginPerMWh < 0 ? "neg" : ""}">${f(ct.varMarginPerMWh, "$/MWh", 2)}</span>`)}
      ${row("Variable operating margin", f(cc.varMargin, "$"), f(ct.varMargin, "$"))}${row("Fixed O&M", f(-cc.fixed, "$"), f(-ct.fixed, "$"))}${row("<b>Operating contribution</b>", `<b>${f(cc.contribution, "$")}</b>`, `<b>${f(ct.contribution, "$")}</b>`)}</tbody></table>
      <div class="formula">Spark spread = P − HR × G · Break-even = HR × G + VOM + HR × EF × carbon · Contribution = (P − break-even) × MWh − fixed O&M</div>
      ${note(cc.varMarginPerMWh < 0 || ct.varMarginPerMWh < 0 ? "A negative variable margin at a fixed capacity factor is shown as computed; in practice a unit would not run in hours when price is below its marginal cost." : "Annual figures assume the same average power price in every running hour — peakers usually earn higher prices in fewer hours.")}`;
  });
  bind($("#pb-in"), (v) => { const b = powerBalance(v); $("#pb-out").innerHTML = kv([["Required generation", f(b.required, "MW", 0)], ["Balance residual", `<span class="${Math.abs(b.residual) > 0.5 ? "warn" : "pos"}">${f(b.residual, "MW", 0)}</span>`], ["Generation surplus", f(b.surplus, "MW", 0)], ["Generation shortfall", f(b.shortfall, "MW", 0)], ["Required balancing adjustment", `${f(b.adjustment, "MW", 0)} ${b.adjustment > 0 ? "(increase generation / imports)" : b.adjustment < 0 ? "(reduce generation or increase exports / charging)" : ""}`]]); });
}

/* ---------------- Merit order & dispatch ---------------- */
/** Illustrative generic fleet by technology class — editable assumptions, not any ISO's actual fleet. */
export const FLEET = [
  { name: "Nuclear", tech: "Nuclear", cap: 3300, avail: 0.92, heatRate: 10.4, fuelPrice: 0.75, vom: 2.5, ef: 0, kind: "thermal" },
  { name: "Hydro", tech: "Hydro", cap: 4500, avail: 0.6, heatRate: 0, fuelPrice: 0, vom: 1, ef: 0, kind: "hydro" },
  { name: "Wind", tech: "Wind", cap: 2500, avail: 0.35, heatRate: 0, fuelPrice: 0, vom: 0, ef: 0, kind: "renew" },
  { name: "Solar", tech: "Solar", cap: 1500, avail: 0.25, heatRate: 0, fuelPrice: 0, vom: 0, ef: 0, kind: "renew" },
  { name: "Gas combined-cycle", tech: "Gas CC", cap: 11000, avail: 0.9, heatRate: 7.0, fuelPrice: 3.5, vom: 2.5, ef: 0.0531, kind: "gas" },
  { name: "Coal steam", tech: "Coal", cap: 1000, avail: 0.85, heatRate: 10.2, fuelPrice: 2.2, vom: 4.5, ef: 0.0953, kind: "coal" },
  { name: "Gas steam / older CT", tech: "Gas CT", cap: 9000, avail: 0.85, heatRate: 10.5, fuelPrice: 3.5, vom: 4, ef: 0.0531, kind: "gas" },
  { name: "Oil-fired peakers", tech: "Oil", cap: 2000, avail: 0.8, heatRate: 11.5, fuelPrice: 18, vom: 6, ef: 0.0739, kind: "thermal" },
];
export function scenarioFleet(v) {
  return FLEET.map((u) => ({ ...u, fuelPrice: u.kind === "gas" ? v.gas : u.kind === "coal" ? v.coal : u.fuelPrice, avail: Math.min(1, u.avail * (u.kind === "renew" ? v.renew / 100 : v.genAvail / 100)), carbonPrice: v.carbon }));
}
export async function mountDispatch(root) {
  root.innerHTML = `<section class="card"><header><h2>Merit-order dispatch</h2>${badge("sim")}<span class="sp"></span><button id="obs" title="Set demand to the observed NYISO peak load for the selected date">Initialise demand from NYISO (${esc(S.date)})</button></header>
    <p class="note">Simplified single-region, single-hour <b>unconstrained</b> economic dispatch: no transmission limits, unit commitment, ramping or reserves. The modelled clearing price is the marginal cost of the last unit dispatched — it is not an ISO price.</p>
    <div class="side"><div id="d-in">${field("demand", "Electricity demand", 22000, 0, 40000, 100, "MW")}${field("imports", "Net imports", 1500, -5000, 8000, 50, "MW")}${field("gas", "Natural gas price", 3.5, 0, 20, 0.1, "$/MMBtu")}${field("coal", "Coal price", 2.2, 0, 8, 0.1, "$/MMBtu")}${field("carbon", "Carbon price", 0, 0, 150, 1, "$/tCO2")}${field("renew", "Renewable availability", 100, 0, 250, 5, "% of base")}${field("genAvail", "Thermal & hydro availability", 100, 0, 110, 1, "% of base")}</div>
      <div><div id="d-k" class="kpis"></div><div id="d-chart"></div></div></div>
    <h3>Fleet assumptions (illustrative generic fleet — not NYISO's actual fleet)</h3><div class="tscroll" id="d-table"></div>
    ${src("Marginal cost = heat rate × fuel price + variable O&M + heat rate × emission factor × carbon price. Emission factors: EPA default CO2 factors per MMBtu (gas 0.0531, bituminous coal ≈ 0.0953, distillate oil ≈ 0.0739 t/MMBtu). Heat rates and costs are editable class-average assumptions.")}</section>`;
  const run = (v) => {
    const fleet = scenarioFleet(v), r = dispatch(fleet, v.demand, v.imports);
    $("#d-k").innerHTML = `<div><span>Modelled clearing price</span><b class="${r.price == null ? "warn" : ""}">${r.price == null ? (r.unserved ? "Shortage" : "n/a") : f(r.price, "", 2)}</b><small>${r.price == null ? (r.unserved ? "insufficient capacity — no cap applied" : r.exportsNeeded ? `net imports exceed demand by ${f(r.exportsNeeded, "MW", 0)}` : "") : "$/MWh"}</small></div>
      <div><span>Marginal resource</span><b style="font-size:15px">${r.marginal ? esc(r.marginal.name) : "—"}</b></div><div><span>Unserved demand</span><b class="${r.unserved ? "neg" : ""}">${f(r.unserved, "", 0)}</b><small>MW</small></div>
      <div><span>Generation cost</span><b>${f(r.cost, "$")}</b><small>per hour</small></div><div><span>Available capacity</span><b>${f(r.capacity, "", 0)}</b><small>MW (after availability)</small></div>
      <div><span>Mix</span><small>${Object.entries(r.mix).map(([t, m]) => `<i style="display:inline-block;width:8px;height:8px;background:${TECH_COL[t]}"></i> ${esc(t)} ${f(m, "", 0)}`).join("<br>")}</small></div>`;
    meritChart($("#d-chart"), r.steps, Math.max(0, r.residual), r.price);
    $("#d-table").innerHTML = `<table class="t"><thead><tr><th>Resource class</th><th>Capacity MW</th><th>Availability</th><th>Available MW</th><th>Heat rate MMBtu/MWh</th><th>Fuel $/MMBtu</th><th>VOM $/MWh</th><th>Marginal cost $/MWh</th><th>Dispatched MW</th></tr></thead><tbody>${[...r.steps].map((s) => { const u = fleet.find((x) => x.name === s.name); return `<tr><td><i style="display:inline-block;width:9px;height:9px;background:${TECH_COL[s.tech]}"></i> ${esc(s.name)}</td><td>${f(u.cap, "", 0)}</td><td>${(u.avail * 100).toFixed(0)}%</td><td>${f(s.available, "", 0)}</td><td>${u.heatRate ? u.heatRate.toFixed(2) : "—"}</td><td>${u.heatRate ? u.fuelPrice.toFixed(2) : "—"}</td><td>${u.vom.toFixed(2)}</td><td>${s.mc.toFixed(2)}</td><td class="${s.dispatched > 0 ? "pos" : "muted"}">${f(s.dispatched, "", 0)}</td></tr>`; }).join("")}</tbody></table>`;
  };
  const read = bind($("#d-in"), run);
  $("#obs").addEventListener("click", async () => {
    const r = await api(`nyiso?kind=load&date=${ymd(S.date)}`); if (r.err) { $("#d-k").insertAdjacentHTML("afterbegin", unavailable("NYISO load", r.err)); return; }
    const sum = new Map(); for (const x of r.ok.records) if (x.mw != null) sum.set(x.local, (sum.get(x.local) || 0) + x.mw);
    const peak = Math.round(Math.max(...sum.values())); root.querySelectorAll('[data-k="demand"]').forEach((/** @type {any} */ e) => (e.value = peak)); run(read());
    $("#obs").textContent = `Demand = observed NYCA peak ${peak.toLocaleString()} MW (${S.date}); fleet remains illustrative`;
  });
}

/* ---------------- LMP & congestion (two nodes) ---------------- */
export async function mountCongestion(root) {
  root.innerHTML = `<section class="card"><header><h2>Two-node LMP & congestion lab</h2>${badge("sim")}</header>
    <p class="note">Synthetic lossless two-node market with one transmission line. It does not represent any actual ISO network.</p>
    <div class="side"><div id="c-in"><h3>Node A (load centre)</h3>${field("dA", "Demand", 900, 0, 3000, 10, "MW")}${field("capA", "Local generation capacity", 700, 0, 3000, 10, "MW")}${field("mcA", "Local marginal cost", 60, -20, 300, 1, "$/MWh")}
      <h3>Node B (export area)</h3>${field("dB", "Demand", 100, 0, 3000, 10, "MW")}${field("capB", "Available generation", 1200, 0, 3000, 10, "MW")}${field("mcB", "Marginal cost", 25, -20, 300, 1, "$/MWh")}
      <h3>Transmission B → A</h3>${field("lineCap", "Transfer capacity", 500, 0, 2000, 10, "MW")}</div>
      <div><div id="c-net" class="net"></div><div id="c-k" class="kpis"></div>
      <div class="formula">LMP at a node = cost of serving one more MW there (upward derivative). Congestion rent = (LMP_A − LMP_B) × flow.</div>
      ${note("Convention at boundaries: when a constraint is exactly binding, the price is the cost of the resource that would serve the <i>next</i> MW. If no resource can serve it, the LMP is shown as unavailable (scarcity) rather than an assumed cap. Losses are ignored.")}</div></div></section>`;
  bind($("#c-in"), (v) => {
    const r = twoNode(v), el = $("#c-net");
    if (!r.feasible) { el.innerHTML = `<p class="warn">Infeasible: demand cannot be met with these capacities and this line limit. Shortfall at node A ≈ ${f(r.shortfallA, "MW", 0)}; total shortfall ${f(r.shortfall, "MW", 0)}. No price is computed for an infeasible case.</p>`; $("#c-k").innerHTML = ""; return; }
    const w = Math.max(2, Math.min(22, (Math.abs(r.f) / Math.max(1, v.lineCap)) * 22)), col = r.binding ? "#C96C69" : "#45B8A9";
    el.innerHTML = `<svg viewBox="0 0 640 180" style="width:100%;max-width:720px" role="img" aria-label="Two-node network">
      <defs><marker id="ar" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="${col}"/></marker></defs>
      <line x1="${r.f >= 0 ? 470 : 170}" y1="90" x2="${r.f >= 0 ? 175 : 465}" y2="90" stroke="${col}" stroke-width="${w}" marker-end="url(#ar)" opacity=".9"/>
      <circle cx="110" cy="90" r="60" fill="#172630" stroke="#D6A34D"/><circle cx="530" cy="90" r="60" fill="#172630" stroke="#45B8A9"/>
      <text x="110" y="70" text-anchor="middle" font-weight="600">Node A</text><text x="110" y="92" text-anchor="middle">LMP ${r.lmpA == null ? "n/a" : "$" + r.lmpA.toFixed(2)}</text><text x="110" y="112" text-anchor="middle" font-size="11">gen ${Math.round(r.gA)} / load ${v.dA} MW</text>
      <text x="530" y="70" text-anchor="middle" font-weight="600">Node B</text><text x="530" y="92" text-anchor="middle">LMP ${r.lmpB == null ? "n/a" : "$" + r.lmpB.toFixed(2)}</text><text x="530" y="112" text-anchor="middle" font-size="11">gen ${Math.round(r.gB)} / load ${v.dB} MW</text>
      <text x="320" y="70" text-anchor="middle">${Math.abs(Math.round(r.f))} MW ${r.f >= 0 ? "B → A" : "A → B"} · limit ${v.lineCap} MW</text><text x="320" y="130" text-anchor="middle" fill="${col}">${r.binding ? "Constraint binding — congested" : "Line not binding"}</text></svg>`;
    $("#c-k").innerHTML = `<div><span>LMP A</span><b>${r.lmpA == null ? "n/a" : f(r.lmpA, "", 2)}</b><small>$/MWh</small></div><div><span>LMP B</span><b>${r.lmpB == null ? "n/a" : f(r.lmpB, "", 2)}</b><small>$/MWh</small></div><div><span>Price spread A − B</span><b class="${r.spread ? "warn" : ""}">${r.spread == null ? "n/a" : f(r.spread, "", 2)}</b><small>$/MWh</small></div>
      <div><span>Flow</span><b>${f(Math.abs(r.f), "", 0)}</b><small>MW ${r.f >= 0 ? "B → A" : "A → B"}</small></div><div><span>Production cost</span><b>${f(r.cost, "$")}</b><small>per hour</small></div><div><span>Congestion rent</span><b>${r.rent == null ? "n/a" : f(r.rent, "$")}</b><small>per hour</small></div>`;
  });
}

/* ---------------- Renewables & storage (duck curve) ---------------- */
const synthDemand = (peak) => { const raw = Array.from({ length: 24 }, (_, h) => 0.72 + 0.1 * Math.sin(((h - 6) / 24) * 2 * Math.PI) + 0.18 * Math.exp(-((h - 19) ** 2) / 8)); const m = Math.max(...raw); return raw.map((x) => (x / m) * peak); };
const solarShape = (cap) => Array.from({ length: 24 }, (_, h) => (h >= 6 && h <= 19 ? cap * Math.max(0, Math.sin((Math.PI * (h - 6)) / 13)) : 0));
export async function mountStorage(root) {
  root.innerHTML = `<section class="card"><header><h2>Duck curve & battery storage</h2>${badge("sim")}<span class="sp"></span><label>Demand shape <select data-k="shape" form="none"><option value="synthetic">Synthetic profile</option><option value="nyiso">Observed NYCA load shape (${esc(S.date)})</option></select></label></header>
    <div class="side"><div id="s-in"><select data-k="shape" hidden><option value="synthetic">synthetic</option><option value="nyiso">nyiso</option></select>
      ${field("peak", "Gross demand peak", 25000, 1000, 40000, 100, "MW")}${field("solar", "Solar capacity (clear-sky shape)", 9000, 0, 30000, 100, "MW")}${field("wind", "Average wind output", 1500, 0, 10000, 50, "MW")}
      <h3>Battery</h3>${field("batP", "Power capacity", 3000, 0, 15000, 50, "MW")}${field("batE", "Energy capacity", 12000, 0, 60000, 100, "MWh")}${field("batEff", "Round-trip efficiency", 85, 50, 100, 1, "%")}${field("soc", "Starting state of charge", 50, 0, 100, 1, "%")}
      <h3>Flexible demand</h3>${field("add", "Additional midday load (new)", 0, 0, 20000, 100, "MWh/day")}${field("shift", "Load shifted evening → midday", 0, 0, 20000, 100, "MWh/day")}</div>
      <div><div id="s-k" class="kpis"></div><div id="s-c1"></div><div id="s-c2"></div><div id="s-src"></div></div></div>
    ${note("Rule-based battery: charges from renewable surplus first, then in the lowest net-load hours; discharges in the highest net-load hours. State of charge stays within 0–capacity, charge/discharge within power capacity, efficiency split equally between charging and discharging. Curtailment is renewable output that neither load nor the battery can absorb (no exports modelled). An optimised schedule is a later phase.")}</section>`;
  const top = root.querySelector("header select"), hidden = /** @type {any} */ (root.querySelector("#s-in select"));
  let shape = null;
  top.addEventListener("change", async (e) => { hidden.value = /** @type {any} */ (e.target).value; if (hidden.value === "nyiso" && !shape) { const r = await api(`nyiso?kind=load&date=${ymd(S.date)}`); if (r.ok) { const sum = new Map(); for (const x of r.ok.records) if (x.mw != null) { const h = Math.floor(localHour(x.local) % 24); sum.set(h, [...(sum.get(h) || []), x.mw]); } shape = { vals: Array.from({ length: 24 }, (_, h) => { const a = sum.get(h) || []; return a.length ? a.reduce((p, q) => p + q, 0) / a.length : null; }), meta: r.ok }; } else { shape = { err: r.err }; } } hidden.dispatchEvent(new Event("change", { bubbles: true })); });
  bind($("#s-in"), (v) => {
    let demand = synthDemand(v.peak), srcTxt = "Synthetic demand, solar and wind profiles (illustrative).";
    if (v.shape === "nyiso" && shape?.vals && shape.vals.every((x) => x != null)) { const m = Math.max(...shape.vals); demand = shape.vals.map((x) => (x / m) * v.peak); srcTxt = `Demand shape: observed NYCA hourly-average load on ${S.date} (NYISO, retrieved ${when(shape.meta.retrieved)}), rescaled to the chosen peak; solar and wind remain synthetic.`; }
    else if (v.shape === "nyiso" && shape?.err) srcTxt = `Observed load unavailable (${esc(shape.err)}); using the synthetic profile.`;
    const r = duckCurve({ demand, solar: solarShape(v.solar), wind: Array(24).fill(v.wind), batP: v.batP, batE: v.batE, batEff: v.batEff / 100, socStart: v.soc / 100, addMWh: v.add, shiftMWh: v.shift });
    const base = duckCurve({ demand, solar: solarShape(v.solar), wind: Array(24).fill(v.wind), batP: 0, batE: 0, addMWh: v.add, shiftMWh: v.shift });
    $("#s-k").innerHTML = `<div><span>Peak conventional need</span><b>${f(r.peak, "", 0)}</b><small>MW (without battery ${f(base.peak, "", 0)})</small></div><div><span>Max 3-hour ramp</span><b>${f(r.ramp3h, "", 0)}</b><small>MW ending ${r.rampEnd ?? "—"}:00 (without ${f(base.ramp3h, "", 0)})</small></div>
      <div><span>Curtailment</span><b>${f(r.totalCurtail, "", 0)}</b><small>MWh/day (without ${f(base.totalCurtail, "", 0)})</small></div><div><span>Battery throughput</span><b>${f(r.discharge.reduce((a, b) => a + b, 0), "", 0)}</b><small>MWh discharged</small></div><div><span>End-of-day SOC</span><b>${f(r.soc[23], "", 0)}</b><small>MWh (start ${f(r.socStart, "", 0)})</small></div>`;
    const H = (a) => a.map((y, h) => [h, y]);
    lineChart($("#s-c1"), { height: 260, xDomain: [0, 23], fmtX: (h) => `${h}:00`, fmtY: (y) => `${Math.round(y).toLocaleString()} MW`, yLabel: "MW", series: [{ label: "Gross demand", color: PAL[2], data: H(r.demand) }, { label: "Solar + wind", color: "#E2C25B", data: H(r.ren) }, { label: "Net load", color: PAL[3], dash: true, data: H(r.net) }, { label: "Net load after battery", color: PAL[1], width: 2.4, data: H(r.adj) }] });
    stackChart($("#s-c2"), { height: 190, x: [...Array(24).keys()], layers: [{ label: "Battery charging (MW)", color: PAL[0], values: r.charge }, { label: "Battery discharging (MW)", color: PAL[1], values: r.discharge }, { label: "Curtailment (MW)", color: PAL[3], values: r.curtail }], lines: [{ label: "State of charge (MWh)", color: "#fff", values: r.soc }], yLabel: "MW / MWh" });
    $("#s-src").innerHTML = src(srcTxt);
  });
}
