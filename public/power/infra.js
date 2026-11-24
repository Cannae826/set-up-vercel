// @ts-check
/* Infrastructure Map — one shared geospatial workspace with nine modes (§58). Views: Global 3D Earth (Three.js,
 * self-hosted, one WebGL renderer) and US regional 2D (d3 + canvas; also the no-WebGL fallback). Level of detail:
 * grid-cell columns when zoomed out, individual assets when close. Proximity never implies a connection or contract. */
import { CONTRACTS, ANNOUNCED, UNIVERSE } from "./registry.js";
import { dedupeFacilities } from "./equity.js";
import { $, PAL, S, api, badge, esc, f, note, save, src, when, ymd } from "./ui.js";

export const MODES = {
  global: "Global Energy Earth", demand: "Demand & data-center landscape", plants: "Power Plant Atlas", datacenters: "AI Data Center Atlas", prices: "Electricity Price Landscape",
  ownership: "Corporate ownership & contracts", exposure: "Power equity exposure", playback: "Historical development playback", future: "Future development scenarios",
};
const FUEL_COL = { Nuclear: "#9C8BD6", Gas: "#D98B4A", Coal: "#8a7f74", Oil: "#7a5c5c", Hydro: "#5FC4D8", Wind: "#7DBE7A", Solar: "#E2C25B", Storage: "#6FA3D8", Geothermal: "#C77DA8", Biomass: "#8E9C6B", Waste: "#9a8f6b", Other: "#A8B3B8", Cogeneration: "#b38b6d", Petcoke: "#6b5d50", "Wave and Tidal": "#4fa3b8" };
const SHORTCUTS = { "United States": [-98, 39, 2.4], Canada: [-100, 58, 2.6], Europe: [12, 50, 2.3], China: [104, 34, 2.4], Japan: [138, 37, 1.8], "South Korea": [128, 36.3, 1.6], "Southeast Asia": [110, 6, 2.2], "Middle East": [46, 27, 2.3], Australia: [134, -26, 2.4] };
/** NYISO zones placed at a representative city (approximate placement; zone boundaries are not drawn). */
const NY_ZONE_PTS = { WEST: [-78.88, 42.89], GENESE: [-77.61, 43.16], CENTRL: [-76.15, 43.05], NORTH: [-73.45, 44.7], "MHK VL": [-75.23, 43.1], CAPITL: [-73.76, 42.65], "HUD VL": [-73.93, 41.7], MILLWD: [-73.79, 41.2], DUNWOD: [-73.9, 40.93], "N.Y.C.": [-74.01, 40.71], LONGIL: [-73.2, 40.82] };

let DATA = null;
async function load() {
  if (DATA) return DATA;
  const j = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(`${u}: HTTP ${r.status}`); return r.json(); });
  const [dc, pj, pl, us, world, man] = await Promise.all([j("/power/data/dc-existing.json"), j("/power/data/dc-projected.json"), j("/power/data/plants-gppd.json"), j("/power/data/us-states.json"), j("/global-macro/world.geo.json"), j("/power/data/MANIFEST.json")]);
  const F = dc.meta.fields, P = pl.meta.fields;
  DATA = { dc: dc.rows.map((r) => Object.fromEntries(F.map((k, i) => [k, r[i]]))), dcMeta: dc.meta, proj: pj, plants: pl.rows.map((r) => Object.fromEntries(P.map((k, i) => [k, r[i]]))).filter((p) => p.lon != null), plMeta: pl.meta, us, world, man };
  DATA.byId = new Map(DATA.plants.map((p) => [p.id, p]));
  return DATA;
}
/** Current filter state (shared across modes; persisted). */
const F0 = { view: "globe", mode: "global", fuels: ["Nuclear", "Gas", "Coal", "Oil", "Hydro", "Wind", "Solar", "Storage", "Geothermal", "Biomass", "Other"], minMW: 0, country: "", owner: "", year: 2021, scen: "moderate_50", showProj: false, dcType: "all", operator: "", metric: "sqft", ticker: "CEG", log: true, extrude: 1 };
const st = (() => { try { return { ...F0, ...(JSON.parse(localStorage.getItem("simba.power.infra") || "{}")) }; } catch { return { ...F0 }; } })();
const keep = () => { try { localStorage.setItem("simba.power.infra", JSON.stringify(st)); } catch {} };

/** Items for the current mode: [{kind, lon, lat, value, unit, color, label, ref, dashed, faded}] */
function items() {
  const D = DATA, out = [], fuelOk = (fu) => st.fuels.includes(fu) || (!F0.fuels.includes(fu) && st.fuels.includes("Other"));
  const plants = (yearCap) => { for (const p of D.plants) { if (!fuelOk(p.fuel) || (p.capacityMW ?? 0) < st.minMW || (st.country && p.country !== st.country) || (st.owner && !(p.owner || "").toLowerCase().includes(st.owner.toLowerCase()))) continue; if (yearCap && (p.commissioningYear == null || p.commissioningYear > yearCap)) continue; out.push({ kind: "plant", lon: p.lon, lat: p.lat, value: p.capacityMW, unit: "MW", color: FUEL_COL[p.fuel] || FUEL_COL.Other, label: p.name, ref: p }); } };
  const dcs = () => { for (const d of dedupeFacilities(D.dc)) { if (st.dcType !== "all" && d.type !== st.dcType) continue; if (st.operator && !(d.operator || d.name || "").toLowerCase().includes(st.operator.toLowerCase())) continue; out.push({ kind: "dc", lon: d.lon, lat: d.lat, value: st.metric === "count" ? 1 : d.sqft, unit: st.metric === "count" ? "facilities" : "sq ft", color: "#45B8A9", label: d.name || d.operator || "Unnamed facility", ref: d }); } };
  const proj = () => { for (const [lon, lat] of D.proj.scenarios[st.scen] || []) out.push({ kind: "proj", lon, lat, value: 1, unit: "modelled sites", color: "#D6A34D", label: "Modelled 2035 site (IM3 scenario)", dashed: true, ref: { scen: st.scen } }); };
  if (st.mode === "global") { plants(); dcs(); }
  else if (st.mode === "plants") plants();
  else if (st.mode === "datacenters") { dcs(); if (st.showProj) proj(); }
  else if (st.mode === "demand") { if (st.metric === "nyload") for (const z of PRICE.load) out.push(z); else dcs(); }
  else if (st.mode === "prices") for (const z of PRICE.da) out.push(z);
  else if (st.mode === "playback") plants(st.year);
  else if (st.mode === "future") { proj(); for (const a of ANNOUNCED) { const p = D.byId.get(a.gppd); if (p) out.push({ kind: "announced", lon: p.lon, lat: p.lat, value: null, unit: "", color: "#C96C69", label: `${a.name} — ${a.status}`, dashed: true, ref: a }); } for (const c of CONTRACTS) { const p = c.gppd && D.byId.get(c.gppd); if (p) out.push({ kind: "contract", lon: p.lon, lat: p.lat, value: c.mw, unit: "MW contracted", color: "#9C8BD6", label: `${c.asset} → ${c.buyerName} (from ${c.start})`, dashed: true, ref: c }); } }
  else if (st.mode === "ownership" || st.mode === "exposure") for (const c of CONTRACTS) { if (st.mode === "exposure" && c.seller !== st.ticker && c.buyer !== st.ticker) continue; const p = c.gppd && D.byId.get(c.gppd); if (p) out.push({ kind: "contract", lon: p.lon, lat: p.lat, value: c.mw, unit: "MW contracted", color: PAL[1], label: `${c.sellerName} → ${c.buyerName}: ${c.asset}`, ref: c }); }
  return out;
}
const PRICE = { da: [], load: [], meta: null, err: null };
async function loadNy() {
  const d = ymd(S.date), [da, ld] = await Promise.all([api(`nyiso?kind=da&date=${d}`), api(`nyiso?kind=load&date=${d}`)]);
  PRICE.err = da.err || ld.err; PRICE.meta = da.ok || null; PRICE.da = []; PRICE.load = [];
  if (da.ok) for (const [z, at] of Object.entries(NY_ZONE_PTS)) { const xs = da.ok.records.filter((r) => r.loc === z && r.lbmp != null).map((r) => r.lbmp); if (xs.length) { const m = xs.reduce((a, b) => a + b, 0) / xs.length; PRICE.da.push({ kind: "price", lon: at[0], lat: at[1], value: m, unit: "$/MWh (DA avg)", color: m < 0 ? "#C96C69" : "#D6A34D", label: `NYISO ${z} — ${S.date}`, ref: { zone: z, mean: m, neg: xs.filter((x) => x < 0).length, n: xs.length } }); } }
  if (ld.ok) for (const [z, at] of Object.entries(NY_ZONE_PTS)) { const xs = ld.ok.records.filter((r) => r.loc === z && r.mw != null).map((r) => r.mw); if (xs.length) PRICE.load.push({ kind: "load", lon: at[0], lat: at[1], value: Math.max(...xs), unit: "MW (peak load)", color: "#6FA3D8", label: `NYISO ${z} peak load — ${S.date}`, ref: { zone: z } }); }
}

/* ---------------- workspace shell ---------------- */
export async function mountInfra(root, preset, view) {
  if (preset) st.mode = preset; if (view) st.view = view;
  root.innerHTML = `<section class="card"><header><h2>Infrastructure Map</h2><span id="obsbadge"></span><span class="sp"></span>
      <div class="seg"><button data-view="globe">Global 3D</button><button data-view="us">US regional 2D</button></div>
      <select id="mode" aria-label="Visualization mode">${Object.entries(MODES).map(([k, v]) => `<option value="${k}" ${st.mode === k ? "selected" : ""}>${v}</option>`).join("")}</select>
      <input id="find" list="findl" placeholder="Search plant, facility or ticker" aria-label="Search"><datalist id="findl"></datalist><button id="fs" title="Fullscreen map">⛶</button></header>
      <div class="mapgrid"><aside id="lp" class="panelL"></aside><div class="stagewrap"><div id="stage" class="stage3"><p class="loading" style="padding:16px">Loading infrastructure layers…</p></div><div id="legend" class="legend"></div></div><aside id="rp" class="panelR"></aside></div>
      <div id="bottom"></div></section>`;
  try { await load(); } catch (e) { $("#stage").innerHTML = `<p class="warn" style="padding:16px">Layers failed to load: ${esc(String(/** @type {any} */ (e).message || e))}</p>`; return; }
  await loadNy();
  $("#findl").innerHTML = [...UNIVERSE.map((u) => `<option value="${u.ticker} — ${esc(u.name)}">`), ...DATA.plants.filter((p) => p.country === "USA" && p.capacityMW >= 1000).map((p) => `<option value="${esc(p.name)}">`)].join("");
  root.addEventListener("click", onClick); root.addEventListener("input", onInput); root.addEventListener("change", onInput);
  $("#fs").addEventListener("click", () => root.querySelector(".mapgrid")?.requestFullscreen?.());
  render(root);
}
let renderer = null;
function render(root) {
  keep(); root.querySelectorAll("[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.getAttribute("data-view") === st.view)));
  const scenario = st.mode === "future" || (st.mode === "datacenters" && st.showProj);
  $("#obsbadge").innerHTML = badge(scenario ? "sim" : st.mode === "prices" || (st.mode === "demand" && st.metric === "nyload") ? "obs" : "obs") + (scenario ? ` <span class="badge hyp">Includes modelled / announced, not existing</span>` : "");
  left(); const its = items(); legend(its); right(null, its); bottom();
  if (renderer) { renderer.update(its); return; }
  const canGl = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; } })();
  if (st.view === "globe" && !canGl) st.view = "us";
  (st.view === "globe" ? import("./infra-globe.js").then((m) => m.createGlobe($("#stage"), pickCb)) : import("./infra-us.js").then((m) => m.createUs($("#stage"), DATA.us, pickCb)))
    .then((r) => { renderer = r; r.update(items()); if (st.flyTo) { r.flyTo?.(...st.flyTo); st.flyTo = null; } })
    .catch((e) => { $("#stage").innerHTML = `<p class="warn" style="padding:16px">3D view unavailable (${esc(String(e.message || e))}); switching to the 2D US view.</p>`; st.view = "us"; renderer = null; setTimeout(() => render(root), 50); });
}
const pickCb = (it, cluster) => right(it, null, cluster);
function switchView(root, v) { if (v === st.view) return; renderer?.dispose(); renderer = null; $("#stage").innerHTML = ""; st.view = v; render(root); }
function onClick(e) {
  const t = /** @type {HTMLElement} */ (e.target), root = t.closest("section");
  const v = t.closest("[data-view]"); if (v) return switchView(root, v.getAttribute("data-view"));
  const fly = t.closest("[data-fly]"); if (fly) { const s = SHORTCUTS[fly.getAttribute("data-fly")]; if (st.view !== "globe") { st.flyTo = s; switchView(root, "globe"); } else renderer?.flyTo?.(...s); return; }
  const play = t.closest("#play"); if (play) { if (playT) { clearInterval(playT); playT = 0; play.textContent = "▶ Play"; } else { play.textContent = "❚❚ Pause"; playT = setInterval(() => { st.year = st.year >= 2021 ? 1900 : st.year + 1; render(root); if (st.year >= 2021) { clearInterval(playT); playT = 0; } }, Number(/** @type {any} */ ($("#speed"))?.value || 400)); } return; }
}
let playT = 0;
function onInput(e) {
  /** @type {any} */ const t = e.target, root = t.closest("section"), k = t.getAttribute?.("data-f");
  if (t.id === "mode") { st.mode = t.value; return render(root); }
  if (t.id === "find" && e.type === "change") { const q = t.value.trim(); const tk = UNIVERSE.find((u) => q.startsWith(u.ticker + " ")); if (tk) { st.mode = "exposure"; st.ticker = tk.ticker; t.value = ""; return render(root); } const p = DATA.plants.find((x) => x.name === q); if (p) { renderer?.flyTo?.(p.lon, p.lat, 1.25); right({ kind: "plant", ref: p, label: p.name, value: p.capacityMW, unit: "MW" }); t.value = ""; } return; }
  if (!k) return;
  if (k === "fuel") st.fuels = [...root.querySelectorAll("[data-f=fuel]:checked")].map((x) => /** @type {any} */ (x).value);
  else st[k] = t.type === "checkbox" ? t.checked : t.type === "number" || t.type === "range" ? Number(t.value) : t.value;
  if (k === "date") { S.date = t.value; save(); loadNy().then(() => render(root)); return; }
  render(root);
}
function left() {
  const fuels = Object.keys(FUEL_COL).filter((x) => F0.fuels.includes(x));
  const countries = [...new Set(DATA.plants.map((p) => p.country))].sort();
  const plantF = `<h3>Technology</h3>${fuels.map((fu) => `<label class="tog"><input type="checkbox" data-f="fuel" value="${fu}" ${st.fuels.includes(fu) ? "checked" : ""}><i style="background:${FUEL_COL[fu]}"></i>${fu}</label>`).join("")}
    <h3>Capacity ≥ <b>${st.minMW}</b> MW</h3><input type="range" data-f="minMW" min="0" max="2000" step="50" value="${st.minMW}" aria-label="Minimum capacity">
    <h3>Country</h3><select data-f="country"><option value="">All countries</option>${countries.map((c) => `<option ${st.country === c ? "selected" : ""}>${c}</option>`).join("")}</select>
    <h3>Owner text (unverified)</h3><input data-f="owner" value="${esc(st.owner)}" placeholder="e.g. Exelon" aria-label="Owner text">${note("WRI owner strings are historical free text, not verified corporate or ticker links.")}`;
  const dcF = `<h3>Facility type</h3><select data-f="dcType">${["all", "campus", "building", "point"].map((x) => `<option ${st.dcType === x ? "selected" : ""}>${x}</option>`).join("")}</select>
    <h3>Operator / name contains</h3><input data-f="operator" value="${esc(st.operator)}" placeholder="e.g. Google">${note("Operator is the OpenStreetMap tag, not a verified parent company.")}`;
  const projF = `<h3>IM3 2035 scenario</h3><select data-f="scen">${Object.keys(DATA.proj.scenarios).map((k) => { const [g, w] = k.split("_"); return `<option value="${k}" ${st.scen === k ? "selected" : ""}>${g} growth · market gravity ${w}%</option>`; }).join("")}</select>`;
  const by = { global: plantF + dcF, plants: plantF, datacenters: dcF + `<label class="tog"><input type="checkbox" data-f="showProj" ${st.showProj ? "checked" : ""}> Show modelled 2035 sites</label>` + (st.showProj ? projF : ""),
    demand: `<h3>Metric</h3><select data-f="metric"><option value="sqft" ${st.metric === "sqft" ? "selected" : ""}>Existing data-center footprint (sq ft)</option><option value="count" ${st.metric === "count" ? "selected" : ""}>Existing data-center count</option><option value="nyload" ${st.metric === "nyload" ? "selected" : ""}>NYISO zonal peak load (MW, observed)</option></select>${note("National electricity demand (EIA-930) is not integrated yet. Footprint area is not electrical demand: no MW are inferred from sq ft.")}` + dcF,
    prices: `<h3>Date</h3><input type="date" data-f="date" value="${S.date}">${note("NYISO is the only integrated market: zonal DA average, placed at a representative city per zone. No interpolation between zones.")}`,
    playback: plantF + `<h3>Year: <b>${st.year}</b></h3><input type="range" data-f="year" min="1900" max="2021" value="${st.year}"><div class="row"><button id="play">▶ Play</button><label>Speed <select id="speed"><option value="600">slow</option><option value="300" selected>normal</option><option value="100">fast</option></select></label></div>${note("Shows plants with a documented commissioning year ≤ the selected year (WRI). Retirements and ownership changes are not in this dataset, and data centers have no dates — they are not shown in playback.")}`,
    future: projF + note("Translucent = not existing. IM3 sites are modelled feasible locations, not projects. Announced projects and contract start dates come from sponsor statements."),
    ownership: note("Only publicly announced contracts with primary sources are shown. Corporate ownership of the wider fleet requires EIA-860 Schedule 4 (pending)."),
    exposure: `<h3>Company</h3><select data-f="ticker">${UNIVERSE.map((u) => `<option value="${u.ticker}" ${st.ticker === u.ticker ? "selected" : ""}>${u.ticker} — ${esc(u.name)}</option>`).join("")}</select>${note("Shows verified assets only (currently: announced contracts). Attributable capacity by region needs ownership data — not inferred from location or owner text.")}` };
  $("#lp").innerHTML = `${by[st.mode] || ""}<h3>Regions</h3><div class="chips">${Object.keys(SHORTCUTS).map((k) => `<button data-fly="${k}">${k}</button>`).join("")}</div>`;
}
function legend(its) {
  const kinds = [...new Set(its.map((i) => i.kind))], label = { plant: "Power plants (WRI GPPD, capacity MW)", dc: "Existing data centers (IM3 / OSM)", proj: "Modelled 2035 sites (IM3, not projects)", announced: "Announced / under construction", contract: "Plant with a verified public contract", price: "NYISO zonal DA average ($/MWh; red < 0)", load: "NYISO zonal peak load (MW)" };
  const metas = []; if (kinds.includes("plant")) metas.push(DATA.man["plants-gppd.json"]); if (kinds.includes("dc")) metas.push(DATA.man["dc-existing.json"]); if (kinds.includes("proj")) metas.push(DATA.man["dc-projected.json"]);
  $("#legend").innerHTML = `${kinds.map((k) => `<span><i style="background:${k === "plant" ? "#D98B4A" : its.find((x) => x.kind === k).color};${["proj", "announced", "contract"].includes(k) && st.mode === "future" ? "opacity:.5;outline:1px dashed #fff" : ""}"></i>${label[k]} · ${its.filter((x) => x.kind === k).length.toLocaleString()}</span>`).join("")}
    <span class="muted">Column height / marker size ∝ value (${st.log ? "log" : "linear"}), scaled separately per layer — MW, sq ft, $/MWh and counts are never combined; visual height is not elevation. Unknown capacity → fixed size.</span>
    ${metas.map((m) => `<span class="muted">${esc(m.title)} — ${esc(m.license)}; ${esc(m.version || "")}</span>`).join("")}${kinds.includes("dc") ? `<span class="muted">© OpenStreetMap contributors (ODbL)</span>` : ""}${(st.mode === "prices" || st.metric === "nyload") && PRICE.meta ? `<span class="muted">NYISO MIS, ${esc(S.date)}, retrieved ${when(PRICE.meta.retrieved)}</span>` : ""}${(st.mode === "prices" || st.metric === "nyload") && PRICE.err ? `<span class="warn">NYISO data unavailable: ${esc(PRICE.err)}</span>` : ""}`;
}
/** Right panel: selection details or region summary. */
function right(it, its, cluster) {
  const el = $("#rp"); if (!el) return;
  if (cluster) { const tot = cluster.reduce((a, x) => a + (x.value || 0), 0), byK = {}; for (const x of cluster) byK[x.ref.fuel || x.kind] = (byK[x.ref.fuel || x.kind] || 0) + (x.value || 0);
    el.innerHTML = `<div class="ph"><span class="kicker">Area summary</span><h2>${cluster.length.toLocaleString()} items</h2></div><dl class="kv">${Object.entries(byK).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${f(v, "", 0)}</dd>`).join("")}<dt>Total</dt><dd>${f(tot, "", 0)} ${esc(cluster[0]?.unit || "")}</dd></dl>${note("Grid-cell aggregate of the visible layer. Zoom in for individual assets.")}`; return; }
  if (!it) { its = its || items(); const plants = its.filter((x) => x.kind === "plant"), mw = plants.reduce((a, x) => a + (x.value || 0), 0), dcs = its.filter((x) => x.kind === "dc");
    el.innerHTML = `<div class="ph"><span class="kicker">${esc(MODES[st.mode])}</span><h2>Layer summary</h2></div><dl class="kv">${plants.length ? `<dt>Plants</dt><dd>${plants.length.toLocaleString()}</dd><dt>Capacity</dt><dd>${f(mw / 1000, "GW", 1)}</dd>` : ""}${dcs.length ? `<dt>Data-center facilities</dt><dd>${dcs.length.toLocaleString()}</dd><dt>Footprint</dt><dd>${f(dcs.reduce((a, x) => a + (x.ref.sqft || 0), 0) / 1e6, "m sq ft", 1)}</dd>` : ""}</dl>${note("Click an asset or a column for details. Nameplate capacity is not available or accredited capacity, and it is not annual generation.")}`; return; }
  const r = it.ref, rows = [];
  if (it.kind === "plant") {
    const cf = r.gen2019GWh != null && r.capacityMW ? (r.gen2019GWh * 1000) / (r.capacityMW * 8760) : null, c = CONTRACTS.find((x) => x.gppd === r.id);
    el.innerHTML = `<div class="ph"><span class="kicker">${esc(r.fuel)} · ${esc(r.country)}</span><h2>${esc(r.name)}</h2></div><dl class="kv"><dt>Nameplate capacity</dt><dd>${f(r.capacityMW, "MW", 1)} <small>(${r.capYear ?? "—"})</small></dd><dt>Annual generation 2019</dt><dd>${r.gen2019GWh == null ? "Not available" : f(r.gen2019GWh, "GWh", 0)}</dd><dt>Estimated capacity factor</dt><dd>${cf == null ? "—" : f(cf, "%", 1)}</dd><dt>Commissioned</dt><dd>${r.commissioningYear ? Math.round(r.commissioningYear) : "Not available"}</dd><dt>Owner (source text)</dt><dd>${esc(r.owner || "Not available")}</dd><dt>Ownership %, parent, ticker</dt><dd class="muted">Not verified</dd><dt>Source record</dt><dd>${esc(r.source || "—")} · ${esc(r.id)}</dd></dl>
      ${c ? `<h3>Verified public contract</h3><p>${esc(c.sellerName)} → ${esc(c.buyerName)}: ${esc(c.mwNote)}, ${esc(c.term)}, ${esc(c.start)}. Price: not disclosed. <a href="${c.source}" target="_blank" rel="noopener">${esc(c.sourceTitle)}</a></p>` : ""}
      ${note("Owner text in WRI is historical (e.g. pre-2022 Exelon for plants now operated by Constellation) and is never used to link tickers. Capacity factor = 2019 generation ÷ (capacity × 8,760 h), an estimate.")}
      <div class="row"><a data-go="trading" href="#">Spark spread lab</a><a data-go="dispatch" href="#">Merit-order dispatch</a><a data-go="project-finance" href="#">Project finance</a>${c ? `<a data-go="equities/${c.seller}" href="#">${c.seller} research</a>` : ""}</div>`; return;
  }
  if (it.kind === "dc") {
    el.innerHTML = `<div class="ph"><span class="kicker">${esc(r.type)} · ${esc(r.county || "")}, ${esc(r.state || "")}</span><h2>${esc(r.name || "Unnamed facility")}</h2></div><dl class="kv"><dt>Operator (OSM tag)</dt><dd>${esc(r.operator || "Not tagged")}</dd><dt>Parent company / compute customer</dt><dd class="muted">Not verified</dd><dt>Footprint (as published)</dt><dd>${r.sqft ? f(r.sqft, "sq ft", 0) : "Not available"}</dd><dt>IT capacity</dt><dd class="muted">Not published</dd><dt>Facility demand / consumption</dt><dd class="muted">Not estimated (no IT capacity)</dd><dt>Status</dt><dd>Existing (OSM-mapped)</dd><dt>Source</dt><dd>IM3 Atlas / OpenStreetMap, ODbL</dd><dt>Confidence</dt><dd>Location: observed tag · capacity: unknown</dd></dl>
      ${note("Footprint area does not determine electrical capacity, so no MW are inferred. To explore economics, enter an IT capacity you can source in the AI Data Center Economics simulator (facility demand = IT × PUE).")}<a data-go="data-centers" href="#">Open AI Data Center Economics →</a>`; return;
  }
  if (it.kind === "contract") { const c = r; el.innerHTML = `<div class="ph"><span class="kicker">${esc(c.type)}</span><h2>${esc(c.asset)}</h2></div><dl class="kv"><dt>Seller</dt><dd>${esc(c.sellerName)} (${c.seller})</dd><dt>Buyer</dt><dd>${esc(c.buyerName)} (${c.buyer})</dd><dt>Contracted capacity</dt><dd>${esc(c.mwNote)}</dd><dt>Term</dt><dd>${esc(c.term)}</dd><dt>Start</dt><dd>${esc(c.start)}</dd><dt>Price</dt><dd class="muted">Not disclosed</dd><dt>Status</dt><dd>${esc(c.status)}</dd><dt>Announced</dt><dd>${esc(c.announced)}</dd></dl>${src(`<a href="${c.source}" target="_blank" rel="noopener">${esc(c.sourceTitle)}</a>. Plant location from WRI GPPD (location only).`)}<div class="row"><a data-go="equities/${c.seller}" href="#">${c.seller} research</a><a data-go="equities/${c.buyer}" href="#">${c.buyer} research</a></div>`; return; }
  if (it.kind === "proj") { el.innerHTML = `<div class="ph"><span class="kicker">Modelled — not a project</span><h2>IM3 2035 feasible site</h2></div>${note(`${esc(DATA.proj.meta.notes)}`)}${src(`${esc(DATA.proj.meta.attribution)} — ${esc(DATA.proj.meta.license)}, DOI ${esc(DATA.proj.meta.doi)}`)}`; return; }
  if (it.kind === "announced") { el.innerHTML = `<div class="ph"><span class="kicker">${esc(r.status)}</span><h2>${esc(r.name)}</h2></div><dl class="kv"><dt>Announced capacity</dt><dd>${esc(r.mw)}</dd><dt>Expected first power</dt><dd>${r.year}</dd></dl>${note(esc(r.locNote))}${src(`<a href="${r.source}" target="_blank" rel="noopener">Sponsor release</a>`)}`; return; }
  if (it.kind === "price" || it.kind === "load") { el.innerHTML = `<div class="ph"><span class="kicker">Market observation</span><h2>${esc(it.label)}</h2></div><dl class="kv"><dt>Value</dt><dd>${f(it.value, "", 2)} ${esc(it.unit)}</dd>${r.n ? `<dt>Hours</dt><dd>${r.n}</dd><dt>Negative-price hours</dt><dd>${r.neg}</dd>` : ""}</dl>${note("Placed at a representative city in the zone; this is not the zone boundary and not a network model.")}<a data-go="" href="#">Power Market Overview →</a>`; }
}
function bottom() {
  const tl = st.mode === "playback" ? `Timeline ${st.year}` : "";
  $("#bottom").innerHTML = `<div class="row" style="margin-top:8px"><button data-view="${st.view === "globe" ? "us" : "globe"}">${st.view === "globe" ? "Switch to US 2D view" : "Switch to 3D globe"}</button><label class="tog"><input type="checkbox" data-f="log" ${st.log ? "checked" : ""}> Log scale</label><label>Extrusion <input type="range" data-f="extrude" min="0.2" max="3" step="0.1" value="${st.extrude}"></label><span class="muted">${tl}</span>
    <a data-go="equities" href="#">Power Equity Screener →</a><a data-go="equities/scenarios" href="#">Sensitivity Lab →</a></div>
    ${src("Coverage: WRI GPPD is a 2021 snapshot (no later additions or retirements); IM3 existing sites come from OpenStreetMap tags (incomplete, no capacity); NYISO is the only market with observed prices. ISO boundaries, utility territories, interconnection queues and Epoch AI data are not yet integrated.")}`;
}
export const scaleVal = (v, max, log) => (v == null || !max ? 0.15 : log ? Math.log1p(Math.max(0, Math.abs(v))) / Math.log1p(max) : Math.abs(v) / max);
export { st as infraState, FUEL_COL };
