// @ts-check
/* Market Observation workspaces: Power Market Overview (NYISO live/historical) and US Regional Markets. */
import { stats } from "./models.js";
import { $, PAL, S, ZONES, api, badge, esc, f, kv, lineChart, localHour, note, nyYesterday, save, src, stackChart, unavailable, when, ymd } from "./ui.js";

const MARKETS = [["NYISO", true], ["PJM", false], ["ERCOT", false], ["CAISO", false], ["MISO", false], ["ISO-NE", false], ["SPP", false]];
const FUEL_COL = { Nuclear: "#9C8BD6", Hydro: "#5FC4D8", Wind: "#7DBE7A", "Other Renewables": "#8E9C6B", "Natural Gas": "#D98B4A", "Dual Fuel": "#C96C69", "Other Fossil Fuels": "#7a5c5c" };

export async function mountOverview(root) {
  root.innerHTML = `<section class="card"><header><h2>Power Market Overview</h2>${badge("obs")}<span class="sp"></span>
      <label>Market <select id="mk">${MARKETS.map(([m, ok]) => `<option ${ok ? "" : "disabled"} ${m === "NYISO" ? "selected" : ""}>${m}${ok ? "" : " — not yet integrated"}</option>`).join("")}</select></label>
      <label>Zone <select id="zone">${ZONES.map(([z, l]) => `<option value="${z}" ${S.zone === z ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
      <label>Date <input type="date" id="date" value="${S.date}" max="${new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10)}"></label>
      <label>Compare with <input type="date" id="cmp" value="${S.cmp || ""}"></label></header>
      <p class="note">NYISO is the first validated market (public MIS files, no key). Prices are zonal LBMP in $/MWh; negative prices and zeros are shown as published. Other ISOs appear once their pipelines are validated.</p>
      <div id="kpis" class="kpis"><p class="loading">Loading NYISO…</p></div></section>
    <div class="grid2"><section class="card"><header><h2>Zonal price by hour (local time)</h2></header><div id="c-price"></div><div id="s-price"></div></section>
      <section class="card"><header><h2>NYCA load</h2></header><div id="c-load"></div><div id="s-load"></div></section></div>
    <div class="grid2"><section class="card"><header><h2>Generation by fuel</h2></header><div id="c-fuel"></div><div id="s-fuel"></div></section>
      <section class="card"><header><h2>Last 30 days — daily day-ahead price</h2></header><div id="c-hist"><p class="loading">Loading 30 days of DA files…</p></div><div id="s-hist"></div></section></div>`;
  const reload = () => { S.zone = /** @type {any} */ ($("#zone")).value; S.date = /** @type {any} */ ($("#date")).value || nyYesterday(); S.cmp = /** @type {any} */ ($("#cmp")).value || ""; save(); day(); hist(); };
  ["#zone", "#date", "#cmp"].forEach((id) => $(id).addEventListener("change", reload));
  day(); hist();
}
async function day() {
  const d = ymd(S.date), z = S.zone;
  const [da, rt, load, fuel, gas, cmp] = await Promise.all([api(`nyiso?kind=da&date=${d}`), api(`nyiso?kind=rt&date=${d}`), api(`nyiso?kind=load&date=${d}`), api(`nyiso?kind=fuel&date=${d}`), api("henry-hub"), S.cmp ? api(`nyiso?kind=da&date=${ymd(S.cmp)}`) : Promise.resolve(null)]);
  const zdA = da.ok ? da.ok.records.filter((r) => r.loc === z) : [], zrt = rt.ok ? rt.ok.records.filter((r) => r.loc === z) : [];
  const sd = stats(zdA.map((r) => r.lbmp)), sr = stats(zrt.map((r) => r.lbmp));
  const sysLoad = new Map(); if (load.ok) for (const r of load.ok.records) if (r.mw != null) sysLoad.set(r.local, (sysLoad.get(r.local) || 0) + r.mw);
  const peak = sysLoad.size ? Math.max(...sysLoad.values()) : null;
  const g = gas.ok ? [...gas.ok.data].reverse().find((x) => x[0] <= S.date) : null;
  $("#kpis").innerHTML = `${da.err ? unavailable(`NYISO day-ahead ${S.date}`, da.err) : ""}${rt.err ? unavailable(`NYISO real-time ${S.date}`, rt.err) : ""}
    <div><span>DA average · ${esc(z)}</span><b>${sd ? f(sd.mean, "", 2) : "—"}</b><small>$/MWh · ${sd?.n ?? 0} hours</small></div>
    <div><span>DA min / max</span><b>${sd ? `${f(sd.min, "", 1)} / ${f(sd.max, "", 1)}` : "—"}</b><small>$/MWh</small></div>
    <div><span>RT average (5-min)</span><b>${sr ? f(sr.mean, "", 2) : "—"}</b><small>$/MWh · ${sr?.n ?? 0} intervals</small></div>
    <div><span>RT min / max</span><b>${sr ? `${f(sr.min, "", 1)} / ${f(sr.max, "", 1)}` : "—"}</b><small>$/MWh</small></div>
    <div><span>Negative-price intervals</span><b class="${(sd?.negatives || 0) + (sr?.negatives || 0) ? "neg" : ""}">${sd ? sd.negatives : "—"} DA · ${sr ? sr.negatives : "—"} RT</b><small>zeros: ${sd?.zeros ?? 0} DA · ${sr?.zeros ?? 0} RT</small></div>
    <div><span>NYCA peak load</span><b>${peak ? f(peak, "", 0) : "—"}</b><small>MW (sum of 11 zones)</small></div>
    <div><span>Henry Hub gas</span><b>${g ? `$${g[1].toFixed(2)}` : "—"}</b><small>$/MMBtu · ${g ? esc(g[0]) : gas.err ? "unavailable" : "no obs."}</small></div>
    <div><span>Implied DA spark spread</span><b>${sd && g ? f(sd.mean - 7 * g[1], "", 2) : "—"}</b><small>$/MWh at 7.0 MMBtu/MWh (assumption)</small></div>`;
  // price by local hour; DA is hour-beginning, RT stamps are interval end
  const series = [];
  if (zdA.length) series.push({ label: `DA ${S.date}`, color: PAL[1], step: true, data: [...zdA.map((r) => [localHour(r.local), r.lbmp]), [24, zdA.at(-1).lbmp]] });
  if (zrt.length) series.push({ label: `RT 5-min ${S.date}`, color: PAL[0], width: 1.2, data: zrt.map((r) => [localHour(r.local), r.lbmp]) });
  const zc = cmp?.ok ? cmp.ok.records.filter((r) => r.loc === z) : [];
  if (zc.length) series.push({ label: `DA ${S.cmp}`, color: PAL[2], step: true, dash: true, data: [...zc.map((r) => [localHour(r.local), r.lbmp]), [24, zc.at(-1).lbmp]] });
  if (series.length) lineChart($("#c-price"), { series, zero: true, xDomain: [0, 24], fmtX: (h) => `${String(Math.floor(h)).padStart(2, "0")}:${String(Math.round((h % 1) * 60)).padStart(2, "0")} local`, fmtY: (v) => `$${v.toFixed(2)}/MWh`, yFmt: (v) => `$${v}`, yLabel: "$/MWh" });
  else $("#c-price").innerHTML = unavailable("zonal prices", da.err || rt.err);
  $("#s-price").innerHTML = src(`${da.ok ? `${esc(da.ok.dataset)}, ${esc(da.ok.interval)}; ${esc(da.ok.status)}; via ${esc(da.ok.via)}; retrieved ${when(da.ok.retrieved)}. ` : ""}${rt.ok ? `${esc(rt.ok.dataset)}, ${esc(rt.ok.interval)}. ` : ""}Source: <a href="https://mis.nyiso.com/public/" target="_blank" rel="noopener">NYISO MIS</a>. Congestion component sign-adjusted so LBMP = energy + losses + congestion.${S.cmp && !zc.length ? ` Comparison date unavailable${cmp?.err ? `: ${esc(cmp.err)}` : ""}.` : ""}`);
  if (sysLoad.size) lineChart($("#c-load"), { series: [{ label: "NYCA load (11 zones)", color: PAL[2], data: [...sysLoad].map(([s, v]) => [localHour(s), v]) }], xDomain: [0, 24], fmtX: (h) => `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")} local`, fmtY: (v) => `${Math.round(v).toLocaleString()} MW`, yLabel: "MW" });
  else $("#c-load").innerHTML = unavailable("load", load.err);
  $("#s-load").innerHTML = load.ok ? src(`${esc(load.ok.dataset)} (${esc(load.ok.interval)}), MW, ${esc(load.ok.status)}; retrieved ${when(load.ok.retrieved)}.`) : "";
  if (fuel.ok) {
    const cats = [...new Set(fuel.ok.records.map((r) => r.loc))], stamps = [...new Set(fuel.ok.records.map((r) => r.local))];
    const by = new Map(fuel.ok.records.map((r) => [`${r.loc}|${r.local}`, r.mw]));
    stackChart($("#c-fuel"), { x: stamps.map(localHour), layers: cats.map((c, i) => ({ label: c, color: FUEL_COL[c] || PAL[i % PAL.length], values: stamps.map((s) => by.get(`${c}|${s}`) ?? 0) })), yLabel: "MW" });
    $("#s-fuel").innerHTML = src(`${esc(fuel.ok.dataset)} (${esc(fuel.ok.interval)}), MW by NYISO fuel category; generation, not capacity. Retrieved ${when(fuel.ok.retrieved)}.`);
  } else $("#c-fuel").innerHTML = unavailable("fuel mix", fuel.err);
}
async function hist() {
  const r = await api(`nyiso-history?zone=${encodeURIComponent(S.zone)}&days=30`);
  if (r.err) { $("#c-hist").innerHTML = unavailable("30-day history", r.err); return; }
  const days = r.ok.days, hourly = days.flatMap((d) => d.hours.map((h) => h[1])), s = stats(hourly);
  const mk = (fn) => days.map((d) => [Date.UTC(+d.date.slice(0, 4), +d.date.slice(4, 6) - 1, +d.date.slice(6, 8)), fn(d.hours.map((h) => h[1]))]);
  lineChart($("#c-hist"), { time: true, zero: true, series: [{ label: "Daily max", color: PAL[3], data: mk((a) => Math.max(...a)) }, { label: "Daily average", color: PAL[1], data: mk((a) => a.reduce((x, y) => x + y, 0) / a.length) }, { label: "Daily min", color: PAL[0], data: mk((a) => Math.min(...a)) }], fmtX: (t) => new Date(t).toISOString().slice(0, 10), fmtY: (v) => `$${v.toFixed(2)}`, yFmt: (v) => `$${v}`, yLabel: "$/MWh" });
  $("#s-hist").innerHTML = `${s ? kv([["Hourly observations", s.n], ["Mean / st. dev.", `${f(s.mean, "", 2)} / ${f(s.sd, "", 2)} $/MWh`], ["Min / max", `${f(s.min, "", 2)} / ${f(s.max, "", 2)} $/MWh`], ["Negative hours", s.negatives], ["Skewness", f(s.skew, "", 2)]]) : ""}
    ${note("Volatility is the standard deviation of hourly DA prices in $/MWh (not log returns: prices can be zero or negative).")}${src(`NYISO DAM zonal LBMP, ${esc(S.zone)}; ${days.length} days loaded${r.ok.errors.length ? `, ${r.ok.errors.length} unavailable (${r.ok.errors.map((e) => e.date).join(", ")})` : ""}; retrieved ${when(r.ok.retrieved)}.`)}`;
}

/* ---------------- US regional markets (structure from official ISO materials; verify before relying) ---------------- */
const ISO = [
  { id: "NYISO", url: "https://www.nyiso.com/", area: "New York State (11 load zones, A–K)", structure: "Day-ahead and real-time markets with locational-based marginal prices (LBMP)", capacity: "Installed Capacity (ICAP) market with spot auctions and locational requirements (e.g. New York City, Long Island, G–J Locality)", anc: "Regulation; 10-minute spinning and non-synchronous reserves; 30-minute reserves", themes: "Downstate congestion; offshore wind and transmission (CHPE); peaker retirements; NYC reliability needs", data: "Integrated — public MIS files (DA/RT LBMP, load, fuel mix)" },
  { id: "PJM", url: "https://www.pjm.com/", area: "All or parts of 13 states and the District of Columbia", structure: "Day-ahead and real-time energy markets with LMP", capacity: "Reliability Pricing Model (RPM) capacity auctions", anc: "Regulation; synchronized and non-synchronized reserves", themes: "Data-center load growth (e.g. Northern Virginia); capacity price spikes; interconnection queue reform", data: "Not yet integrated (Data Miner 2 API needs a free key)" },
  { id: "ERCOT", url: "https://www.ercot.com/", area: "Most of Texas", structure: "Energy-only market; day-ahead and real-time (nodal) with an Operating Reserve Demand Curve adder", capacity: "No centralized capacity market", anc: "Regulation up/down; Responsive Reserve; ERCOT Contingency Reserve Service; Non-Spinning Reserve", themes: "Scarcity pricing; large flexible loads; solar and storage growth; winter reliability", data: "Not yet integrated" },
  { id: "CAISO", url: "https://www.caiso.com/", area: "Most of California; Western Energy Imbalance Market participants across the West", structure: "Day-ahead and real-time markets with LMP", capacity: "Resource adequacy via state (CPUC) and LSE bilateral procurement — no centralized capacity auction", anc: "Regulation up/down; spinning and non-spinning reserves; flexible ramping product", themes: "Duck curve and curtailment; storage build-out; extended day-ahead market", data: "Not yet integrated (OASIS, no key)" },
  { id: "MISO", url: "https://www.misoenergy.org/", area: "Parts of 15 US states and the Canadian province of Manitoba", structure: "Day-ahead and real-time markets with LMP", capacity: "Planning Resource Auction (seasonal)", anc: "Regulation; spinning and supplemental reserves; ramp capability", themes: "Coal retirements; wind in the north and west; resource adequacy shortfalls", data: "Not yet integrated" },
  { id: "ISO-NE", url: "https://www.iso-ne.com/", area: "Six New England states", structure: "Day-ahead and real-time markets with LMP", capacity: "Forward Capacity Market (auction redesign under way — check current schedule)", anc: "Regulation; ten- and thirty-minute reserves", themes: "Winter gas constraints; offshore wind; electrification", data: "Not yet integrated" },
  { id: "SPP", url: "https://www.spp.org/", area: "Central US (parts of 14+ states)", structure: "Integrated Marketplace: day-ahead and real-time with LMP", capacity: "No centralized capacity market; planning reserve margin requirements", anc: "Regulation; spinning and supplemental reserves", themes: "Wind penetration; negative prices; western expansion", data: "Not yet integrated" },
];
export async function mountRegions(root) {
  root.innerHTML = `<section class="card"><header><h2>US Regional Power Markets</h2><span class="badge hyp">Reference (structure)</span><span class="sp"></span>
      <label>Compare <select id="ra">${ISO.map((i, k) => `<option ${k === 0 ? "selected" : ""}>${i.id}</option>`).join("")}</select></label><label>with <select id="rb">${ISO.map((i, k) => `<option ${k === 1 ? "selected" : ""}>${i.id}</option>`).join("")}</select></label></header>
      <p class="note">Market structure summaries from each operator's public materials, for orientation only. Rules, price caps, settlement conventions and capacity designs change — always verify in the official ISO tariff and manuals before relying on them. No numerical caps are shown here for that reason.</p>
      <div id="cmp" class="tscroll"></div></section>
    <section class="card"><header><h2>All markets</h2></header><div class="tscroll"><table class="t"><thead><tr><th>ISO / RTO</th><th style="text-align:left">Coverage</th><th style="text-align:left">Capacity / adequacy</th><th style="text-align:left">Data in Simba</th></tr></thead><tbody>${ISO.map((i) => `<tr><td><a href="${i.url}" target="_blank" rel="noopener">${i.id}</a></td><td style="text-align:left;white-space:normal">${esc(i.area)}</td><td style="text-align:left;white-space:normal">${esc(i.capacity)}</td><td style="text-align:left;white-space:normal" class="${i.data.startsWith("Integrated") ? "pos" : "muted"}">${esc(i.data)}</td></tr>`).join("")}</tbody></table></div>
    ${src("Observed prices and load: Power Market Overview (NYISO). Other markets will show observations only after their pipelines are validated.")}</section>`;
  const draw = () => { const a = ISO.find((i) => i.id === /** @type {any} */ ($("#ra")).value), b = ISO.find((i) => i.id === /** @type {any} */ ($("#rb")).value), rows = [["Coverage", "area"], ["Energy market", "structure"], ["Capacity / resource adequacy", "capacity"], ["Ancillary services", "anc"], ["Research themes", "themes"], ["Data in Simba", "data"]];
    $("#cmp").innerHTML = `<table class="t"><thead><tr><th></th><th style="text-align:left">${a.id}</th><th style="text-align:left">${b.id}</th></tr></thead><tbody>${rows.map(([l, k]) => `<tr><td>${l}</td><td style="text-align:left;white-space:normal">${esc(a[k])}</td><td style="text-align:left;white-space:normal">${esc(b[k])}</td></tr>`).join("")}</tbody></table>`; };
  $("#ra").addEventListener("change", draw); $("#rb").addEventListener("change", draw); draw();
}
