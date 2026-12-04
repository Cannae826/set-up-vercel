// @ts-check
/* RISK — scenario tools on sourced inputs: (1) jet-fuel price shock on the user's fuel volume vs reported operating
 * income; (2) engine single-source exposure of each operator's observed fleet (OpenAP engine options); (3) hub
 * concentration in the 2014 network. Outputs are hypothetical/estimated and labelled so. */
import { esc } from "/eqd/ui.js";
import { LIVE, onLive, aircraftDb, fredLive, routes, sec, latest, money, tag, unavailable, n0, utc } from "./feed.js";
import { resolveType } from "./ref.js";
import { ref, enrich } from "./tracker.js";
import { SEC_AIRLINES, engineOem, byId } from "./registry.js";

/** Engine OEMs offered on a type (distinct). */
export const engineFamilies = (t) => [...new Set((t?.engine?.options || []).map((e) => engineOem(e) || e.split(/[-\s]/)[0]))];
export const shock = (gallons, price, pct) => gallons * price * pct;
export async function mount(root) {
  const [db, R, rt] = await Promise.all([aircraftDb(), ref(), routes().catch(() => null)]);
  root.innerHTML = `<section class="card"><header><h2><span class="code">RISK</span>Fuel price shock</h2>${tag("simulated", "Hypothetical scenario on your inputs")}</header>
    <div class="form"><label>Airline<select id="al">${SEC_AIRLINES.map((c) => `<option value="${c.ticker}">${esc(c.name)}</option>`).join("")}</select></label><label>Annual fuel consumption (m gal)<input id="g" type="number" placeholder="from the 10-K"></label><label>Base price $/gal<input id="p" type="number" step="0.01"></label><label>Shock %<input id="s" type="number" value="20"></label><label>Hedged %<input id="h" type="number" value="0"></label></div><div id="o" style="margin-top:8px"></div>
    <p class="note">Enter gallons from the airline's 10-K (“aircraft fuel gallons consumed”) — SIMBA does not parse that table yet, so it is not pre-filled. Base price defaults to the latest FRED US Gulf Coast jet fuel spot price.</p></section>
    <section class="card"><header><h2>Engine single-source exposure</h2>${tag("estimated")}</header><div class="tscroll" id="eng"></div><p class="note">Share of each operator's observed, OpenAP-modelled aircraft whose type is offered with only one engine maker (e.g. a type with a single engine option). A supply or grounding issue at that maker hits those aircraft with no alternative. Based on type-level options, not the engines actually fitted.</p></section>
    <section class="card"><header><h2>Hub concentration</h2>${tag("historical")}</header><div class="tscroll" id="hub"></div><p class="src">OpenFlights routes, June 2014: share of each airline's routes touching its largest airport — a disruption-exposure proxy.</p></section>`;
  const $ = (s) => /** @type {HTMLInputElement} */ (root.querySelector(s)); let secJ = null;
  fredLive(["DJFUELUSGULF"]).then((j) => { const d = j.series?.DJFUELUSGULF?.data; if (d?.length && !$("#p").value) { $("#p").value = d[d.length - 1][1].toFixed(2); $("#p").title = `FRED DJFUELUSGULF ${d[d.length - 1][0]}`; calc(); } }).catch(() => {});
  sec(SEC_AIRLINES.map((c) => c.ticker)).then((j) => { secJ = j; calc(); }).catch(() => {});
  function calc() { const g = +$("#g").value * 1e6, p = +$("#p").value, s = +$("#s").value / 100, h = Math.min(1, Math.max(0, +$("#h").value / 100)), oi = latest(secJ?.companies?.[$("#al").value], "operatingIncome");
    if (!g || !p) { root.querySelector("#o").innerHTML = `<p class="muted">Enter annual gallons and a base price.</p>`; return; }
    const d = shock(g, p, s) * (1 - h); root.querySelector("#o").innerHTML = `<dl class="kv" style="max-width:520px"><dt>Base annual fuel cost</dt><dd>${money(g * p)}</dd><dt>Unhedged cost change</dt><dd><b>${money(d)}</b></dd><dt>Reported operating income</dt><dd>${oi ? `${money(oi.val)} (FY ${oi.end.slice(0, 4)}) ${tag("reported")}` : unavailable("SEC data not loaded")}</dd><dt>Change as % of operating income</dt><dd>${oi && oi.val ? ((100 * d) / oi.val).toFixed(0) + "%" : "—"}</dd></dl><p class="src">Static first-order impact: no fare pass-through, capacity response, hedge-timing or crack-spread change.</p>`; }
  root.querySelector(".form")?.addEventListener("input", calc); calc();
  if (rt) { const rows = Object.entries(rt.airlines).map(([k, ps]) => { const deg = new Map(); for (const [x, y] of ps) { deg.set(x, (deg.get(x) || 0) + 1); deg.set(y, (deg.get(y) || 0) + 1); } const [hub, n] = [...deg].sort((a, b) => b[1] - a[1])[0] || ["—", 0]; return [k, hub, n / Math.max(1, ps.length), ps.length]; }).sort((a, b) => b[2] - a[2]).slice(0, 25);
    root.querySelector("#hub").innerHTML = `<table class="t"><tr><th>Airline (IATA)</th><th>Largest airport</th><th>Share of routes</th><th>Routes</th></tr>${rows.map((r) => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${(100 * r[2]).toFixed(0)}%</td><td>${r[3]}</td></tr>`).join("")}</table>`; }
  const paint = () => { if (!LIVE.meta) return; const by = new Map(); for (const a of LIVE.list) { enrich(a, R); const k = resolveType(db, a.type); if (!a.op || !k) continue; const fam = engineFamilies(db.types[k]); const x = by.get(a.op) || { n: 0, single: 0, makers: new Map() }; x.n++; if (fam.length === 1) { x.single++; x.makers.set(fam[0], (x.makers.get(fam[0]) || 0) + 1); } by.set(a.op, x); }
    const rows = [...by].filter(([, v]) => v.n >= 5).sort((a, b) => b[1].single / b[1].n - a[1].single / a[1].n).slice(0, 25);
    root.querySelector("#eng").innerHTML = `<table class="t"><tr><th>Operator</th><th class="l">Name</th><th>Observed (modelled)</th><th>Single-source share</th><th class="l">Sole engine maker(s)</th></tr>${rows.map(([k, v]) => `<tr><td>${k}</td><td class="l">${esc(R.al[k]?.[1] || "")}</td><td>${v.n}</td><td>${((100 * v.single) / v.n).toFixed(0)}%</td><td class="w">${[...v.makers].sort((a, b) => b[1] - a[1]).map(([m, c]) => `${esc(byId(m)?.name || m)} (${c})`).join(", ")}</td></tr>`).join("")}</table><p class="src">Operators with ≥5 modelled aircraft in the snapshot ${utc(LIVE.meta.generated)}.</p>`; };
  return { dispose: onLive(paint) };
}
