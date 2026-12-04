// @ts-check
/* CARG — air cargo: dedicated cargo operators observed now, BTS freight traffic via FRED, integrator financials (SEC). */
import { esc, lineChart } from "/eqd/ui.js";
import { LIVE, onLive, fredLive, sec, latest, money, tag, unavailable, n0, utc } from "./feed.js";
import { CARGO, manufacturer } from "./ref.js";
import { ref, enrich } from "./tracker.js";

export async function mount(root) {
  const R = await ref();
  root.innerHTML = `<section class="card"><header><h2><span class="code">CARG</span>Air Cargo</h2><span id="st"></span></header><div class="tiles" id="tl"></div><div class="grid2" style="margin-top:8px"><div><h3>Cargo operators observed</h3><div class="tscroll" id="ops"></div></div><div><h3>Types flown by cargo operators</h3><div class="tscroll" id="tys"></div></div></div>
    <p class="note">Counts cover the ${Object.keys(CARGO).length} dedicated cargo airlines in SIMBA's list (callsign prefix). Belly cargo on passenger flights and freighters operated under passenger-airline callsigns (e.g. airline cargo divisions) are not separable in ADS-B and are not counted.</p></section>
    <div class="grid2"><section class="card"><header><h2>US air freight traffic</h2><span id="fst"></span></header><div id="fch"></div><p class="src" id="fsrc"></p></section>
    <section class="card"><header><h2>Integrators (SEC)</h2></header><div id="sec"><p class="muted">Loading SEC EDGAR…</p></div>
    <h3>Market data</h3><dl class="kv"><dt>Global cargo tonne-km, load factor</dt><dd>${unavailable("IATA Air Cargo Market Analysis (monthly, publication) — not machine-integrated")}</dd><dt>Air freight rates</dt><dd>${unavailable("TAC Index / Baltic Air Freight Index — licensed")}</dd><dt>Airport cargo tonnage</dt><dd>${unavailable("ACI / airport statistics — not yet integrated")}</dd></dl></section></div>`;
  const paint = () => { if (!LIVE.meta) return; for (const a of LIVE.list) enrich(a, R); const L = LIVE.list.filter((a) => a.svc === "cargo"), by = new Map(), ty = new Map(); for (const a of L) { by.set(a.op, (by.get(a.op) || 0) + 1); if (a.type) ty.set(a.type, (ty.get(a.type) || 0) + 1); }
    root.querySelector("#st").innerHTML = `${tag("observed")} <span class="muted">${utc(LIVE.meta.generated)}</span>`;
    root.querySelector("#tl").innerHTML = `<div class="tile"><div class="k">Cargo-operator aircraft observed</div><div class="v">${n0(L.length)}</div><div class="s">${n0(L.filter((a) => !a.ground).length)} airborne</div></div><div class="tile"><div class="k">Share of airline-callsign aircraft</div><div class="v">${(100 * L.length / Math.max(1, LIVE.list.filter((a) => a.op).length)).toFixed(1)}%</div><div class="s">snapshot, coverage-limited</div></div>`;
    root.querySelector("#ops").innerHTML = `<table class="t"><tr><th>ICAO</th><th class="l">Operator</th><th>Aircraft</th></tr>${[...by].sort((a, b) => b[1] - a[1]).map(([k, v]) => `<tr><td><a href="/terminal/air/airl?icao=${k}" data-go="airl?icao=${k}">${k}</a></td><td class="l">${esc(CARGO[k])}</td><td>${v}</td></tr>`).join("") || `<tr><td colspan="3" class="muted">None observed</td></tr>`}</table>`;
    root.querySelector("#tys").innerHTML = `<table class="t"><tr><th>Type</th><th class="l">Manufacturer</th><th>Aircraft</th></tr>${[...ty].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="l">${esc(manufacturer(k))}</td><td>${v}</td></tr>`).join("")}</table>`; };
  const off = onLive(paint);
  fredLive(["AIRRTMFMD11"]).then((j) => { const d = j.series?.AIRRTMFMD11?.data; if (!d?.length) throw new Error(j.errors?.AIRRTMFMD11 || "no data"); lineChart(/** @type {any} */ (root.querySelector("#fch")), [{ name: "Revenue ton-miles, freight & mail (SA)", color: "#A78BFA", data: d }], { h: 210 }); root.querySelector("#fst").innerHTML = tag("reported", "BTS via FRED"); root.querySelector("#fsrc").innerHTML = `Source: FRED series AIRRTMFMD11 (Bureau of Transportation Statistics), monthly, seasonally adjusted, US carriers. Latest ${esc(d[d.length - 1][0])}.`; })
    .catch((e) => { root.querySelector("#fch").innerHTML = `<p class="muted">${unavailable(`FRED AIRRTMFMD11: ${e.message}`)}</p>`; });
  sec(["FDX", "UPS"]).then((j) => { root.querySelector("#sec").innerHTML = `<table class="t"><tr><th class="l">Company</th><th>FY</th><th>Revenue</th><th>Op. income</th></tr>${["FDX", "UPS"].map((t) => { const f = j.companies?.[t], r = latest(f, "revenue"), o = latest(f, "operatingIncome"); return `<tr><td class="l">${t === "FDX" ? "FedEx" : "UPS"}</td><td>${r?.end?.slice(0, 4) || "—"}</td><td>${money(r?.val)}</td><td>${money(o?.val)}</td></tr>`; }).join("")}</table><p class="src">SEC EDGAR, latest 10-K ${tag("reported")} — consolidated (air is one segment; segment revenue is not separated here).</p>`; }).catch((e) => { root.querySelector("#sec").innerHTML = `<p class="warn">SEC EDGAR unavailable: ${esc(e.message)}</p>`; });
  return { dispose: off };
}
