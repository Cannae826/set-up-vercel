// @ts-check
/* Global Macro shell: router (pushState), Global Earth and Country Intelligence pages. */
import { ASIA_VIEWS, EUROZONE, EURO_SOVS, G10, HISTORY, IND, MARKER_METRICS, MAX_COMPARE, PROFILE, REGIONS, SMALL_PLACES } from "/global-macro/registry.js";
import { addCountry, lastChange, lastYears, latest, mode, percentile, radius } from "/global-macro/calc.js";
import * as D from "/global-macro/data.js";
import { createGlobe } from "/global-macro/globe.js";
import { PALETTE, lineChart } from "/global-macro/charts.js";
import { $, CENTER, CTRY, FEATURES, S, countryMeta, esc, fmt, loadRegistry, nameOf, save, srcLink, unavailable, when } from "/global-macro/util.js";
import { mountCompare } from "/global-macro/compare.js";
import { mountRates } from "/global-macro/rates.js";
import { mountTrends } from "/global-macro/trends.js";
import { destroyLive, mountLive } from "/global-macro/live.js";

const PAGES = { earth: "Global Macro Earth", live: "3D Live Earth", country: "Country Intelligence", compare: "Compare Economies", rates: "G10 Rates & FX", trends: "Macro Trends" };
/** Terminal sub-routes (served by next.config rewrites to this page). */
export const SLUG = { earth: "global-macro", live: "live-earth", country: "countries", compare: "compare", rates: "g10-rates", trends: "macro-trends" };
const view = $("#view");
const pageFromPath = () => { const p = location.pathname.split("/")[2]; return Object.keys(SLUG).find((k) => SLUG[k] === p) || "earth"; };
export function go(page, push = true) {
  if (push) history.pushState({}, "", `/terminal/${SLUG[page]}`);
  destroyLive();
  document.querySelectorAll("#gm-tabs a").forEach((a) => a.setAttribute("aria-current", String(a.getAttribute("data-page") === page)));
  document.title = `${PAGES[page]} · Simba Fund Terminal`;
  globe = null; view.innerHTML = `<p class="loading">Loading…</p>`;
  loadRegistry().catch(() => {}).then(() => ({ earth: mountEarth, live: mountLive, country: mountCountry, compare: mountCompare, rates: mountRates, trends: mountTrends })[page](view));
}
document.addEventListener("click", (e) => {
  const a = /** @type {HTMLElement} */ (e.target).closest("a[data-page]");
  if (a && !(/** @type {MouseEvent} */ (e).metaKey || /** @type {MouseEvent} */ (e).ctrlKey)) { e.preventDefault(); go(a.getAttribute("data-page")); }
});
addEventListener("popstate", () => go(pageFromPath(), false));

/* ---------------- Global Earth ---------------- */
let globe = null;
const tip = Object.assign(document.createElement("div"), { className: "gtip", hidden: true });
document.body.append(tip);
const G10_BY = new Map([...G10.map((g) => [g.iso3, g]), ...EURO_SOVS.map((s) => [s.iso3, s])]);

async function mountEarth(root) {
  root.innerHTML = `<div class="earth">
    <aside class="side card">
      <h3>Layer</h3><div class="seg" data-k="layer"><button data-v="econ">Economy</button><button data-v="g10">G10 Rates</button></div>
      <div id="metric-econ"><h3>Marker metric</h3><div class="seg wrap" data-k="metric">${Object.entries(MARKER_METRICS).map(([k, m]) => `<button data-v="${k}">${esc(m.label)}</button>`).join("")}</div></div>
      <div id="metric-g10"><h3>Rates metric</h3><div class="seg" data-k="g10Metric"><button data-v="policy">Policy rate</button><button data-v="y10">10Y gov. yield</button></div></div>
      <h3>Region</h3><div class="seg wrap" id="regions">${Object.entries(REGIONS).map(([k, r]) => `<button data-region="${k}">${esc(r.label)}</button>`).join("")}</div>
      <div class="seg wrap sub" id="asia-sub">${Object.keys(ASIA_VIEWS).map((k) => `<button data-region="${esc(k)}">${esc(k)}</button>`).join("")}</div>
      <h3>Mode</h3>
      <label class="tog"><input type="checkbox" id="cmpmode"> Compare mode — click countries to add (${MAX_COMPARE} max)</label>
      <label class="tog"><input type="checkbox" id="spin"> Slow auto-rotate</label>
      <div id="legend" class="glegend"></div>
    </aside>
    <section class="card stagecard">
      <div class="stage" id="stage">
        <span class="tag" id="stage-tag"></span>
        <div class="zoom"><button data-z="in" aria-label="Zoom in">+</button><button data-z="out" aria-label="Zoom out">−</button><button data-z="reset" aria-label="Reset to global view" title="Reset">⟲</button></div>
        <div class="hint">Drag to rotate · scroll / pinch to zoom · click to select · double-click to centre</div>
      </div>
      <div class="searchrow"><input id="csearch" list="clist" placeholder="Search a country…" aria-label="Search a country"><datalist id="clist"></datalist></div>
    </section>
    <aside class="card panel" id="cpanel" aria-live="polite"></aside>
  </div>`;
  try { if (!FEATURES.length) await loadRegistry(); }
  catch { $("#stage").insertAdjacentHTML("afterbegin", `<p class="empty">The globe could not be loaded. Use the search box below.</p>`); }
  $("#clist").innerHTML = [...CTRY.values()].sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${esc(c.name)}">`).join("");
  if (FEATURES.length) {
    globe = createGlobe($("#stage"), { features: FEATURES, onSelect: pick, onDouble: (c) => { pick(c); globe?.flyTo(CENTER[c] || G10_BY.get(c)?.at, Math.max(globe.k * 1.8, 3)); }, onHover: hover });
    const v = REGIONS[S.region] || ASIA_VIEWS[S.region] || REGIONS.global; globe.view(v.at, v.k); globe.setSelected(S.sel); globe.setSpin(S.spin);
  }
  /** @type {HTMLInputElement} */ ($("#cmpmode")).checked = S.compareMode;
  /** @type {HTMLInputElement} */ ($("#spin")).checked = S.spin; if (globe?.reduced) { /** @type {HTMLInputElement} */ ($("#spin")).disabled = true; $("#spin").parentElement.title = "Disabled: reduced motion is on"; }
  root.querySelector(".earth").addEventListener("click", onEarthClick);
  $("#cmpmode").addEventListener("change", (e) => { S.compareMode = /** @type {HTMLInputElement} */ (e.target).checked; save(); });
  $("#spin").addEventListener("change", (e) => { S.spin = /** @type {HTMLInputElement} */ (e.target).checked; save(); globe?.setSpin(S.spin); });
  $("#csearch").addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); const c = [...CTRY.values()].find((x) => x.name.toLowerCase() === t.value.toLowerCase()); if (c) { pick(c.iso3); t.value = ""; } });
  sync(); await paint(); panel();
}
function sync() {
  document.querySelectorAll(".earth [data-k]").forEach((g) => g.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(S[g.getAttribute("data-k")] === b.getAttribute("data-v")))));
  document.querySelectorAll("#regions button, #asia-sub button").forEach((b) => b.setAttribute("aria-pressed", String(S.region === b.getAttribute("data-region") || (b.getAttribute("data-region") === "asia" && !!ASIA_VIEWS[S.region]))));
  $("#asia-sub").hidden = !(S.region === "asia" || ASIA_VIEWS[S.region]);
  $("#metric-econ").hidden = S.layer !== "econ"; $("#metric-g10").hidden = S.layer !== "g10";
}
let markerData = { values: new Map(), meta: null, err: null };
async function paint() {
  const tag = $("#stage-tag"), lg = $("#legend");
  if (S.layer === "econ") {
    const m = MARKER_METRICS[S.metric], i = IND[m.ind];
    tag.textContent = `${m.label} · World Bank · latest available year`;
    const r = await D.settle(D.wb(m.ind));
    if (r.err) { markerData = { values: new Map(), meta: null, err: r.err }; globe?.setMarkers(smallPins(new Map())); lg.innerHTML = unavailable(`World Bank ${m.ind}`, r.err); return; }
    const values = new Map(); for (const [c, s] of Object.entries(r.ok.data)) if (CTRY.has(c) && !CTRY.get(c).noWb) { const l = latest(s); if (l) values.set(c, l); }
    const vals = [...values.values()].map((o) => o[1]), cap = m.diverging || S.metric === "unemp" ? percentile(vals, 0.95) : S.metric === "gdppc" ? percentile(vals, 0.98) : Math.max(...vals.map(Math.abs));
    const modal = mode([...values.values()].map((o) => o[0]));
    markerData = { values, meta: r.ok, err: null };
    const mk = [...values].filter(([c]) => CENTER[c]).map(([c, [y, v]]) => ({ code: c, at: CENTER[c], r: radius(v, cap, 7, 28), color: m.diverging && v < 0 ? "#C96C69" : "#45B8A9", dashed: y < modal - 1, opacity: y < modal - 1 ? 0.55 : 0.82, pin: !!SMALL_PLACES[c] }));
    globe?.setMarkers([...mk, ...smallPins(values)]); globe?.setHighlight([]);
    const old = [...values.values()].filter((o) => o[0] < modal - 1).length;
    lg.innerHTML = `<h3>Legend</h3><div class="sizes">${[cap, cap / 4, cap / 16].map((v) => `<span><svg width="${radius(v, cap, 7, 28) * 2 + 2}" height="${radius(v, cap, 7, 28) * 2 + 2}"><circle cx="50%" cy="50%" r="${radius(v, cap, 7, 28)}" fill="#45B8A9" fill-opacity=".8"/></svg>${esc(fmt(i.f, v))}</span>`).join("")}</div>
      <p class="note">Marker area ∝ |value|${m.diverging || S.metric === "unemp" || S.metric === "gdppc" ? ` (capped at ${esc(fmt(i.f, cap))})` : ""}${m.diverging ? "; teal ≥ 0, red < 0" : ""}. Unit: ${esc(i.unit)}. Most values are ${modal}; ${old} countries have older data (dashed). Small grey dots: small places, selectable.</p>
      <p class="src">Source: ${srcLink("World Bank WDI", r.ok.url)} (CC BY 4.0) · WB update ${esc(r.ok.lastUpdated || "—")} · retrieved ${esc(when(r.ok.retrieved))}</p>`;
  } else {
    tag.textContent = S.g10Metric === "policy" ? "G10 policy rates · BIS" : "10-year government bond yields · OECD via FRED (monthly avg.)";
    const vals = new Map(); let src = "", err = null;
    if (S.g10Metric === "policy") {
      const r = await D.settle(D.bis()); if (r.err) err = r.err; else { src = `${srcLink("BIS policy rates", r.ok.url)} · retrieved ${esc(when(r.ok.retrieved))}`; for (const g of G10) { const x = r.ok.rates[g.bis]; if (x?.last) vals.set(g.iso3, x.last); } }
    } else {
      const ids = [...G10, ...EURO_SOVS].map((g) => g.y10), r = await D.settle(D.fred(ids));
      if (r.err) err = r.err; else { src = `${srcLink("FRED (OECD MEI)", "https://fred.stlouisfed.org/")}`; for (const g of [...G10, ...EURO_SOVS]) { const s = r.ok.series[g.y10]; if (s) vals.set(g.iso3, latest(s.data)); } }
    }
    markerData = { values: vals, meta: null, err };
    const max = Math.max(1, ...[...vals.values()].map((o) => Math.abs(o[1])));
    const mk = [...G10, ...(S.g10Metric === "y10" ? EURO_SOVS : [])].map((g) => { const o = vals.get(g.iso3); return { code: g.iso3, at: /** @type {any} */ (g).at || CENTER[g.iso3], r: o ? radius(o[1], max, 10, 24) : 8, color: !o ? "#56656b" : o[1] < 0 ? "#C96C69" : "#D6A34D", dashed: !!(/** @type {any} */ (g).union), pin: true, opacity: o ? 0.85 : 0.5 }; });
    globe?.setMarkers(mk); globe?.setHighlight([...G10.map((g) => g.iso3), ...EURO_SOVS.map((s) => s.iso3)]);
    lg.innerHTML = `<h3>Legend</h3><p class="note">${S.g10Metric === "policy" ? "Central-bank policy rates (BIS series; latest daily observation)." : "Long-term (10Y) government bond yields, monthly averages — one definition across markets."} Marker area ∝ |rate|; grey = data unavailable. The euro area (dashed, Frankfurt) is one monetary union, not one sovereign issuer${S.g10Metric === "y10" ? "; Germany, France, Italy and Spain are shown as separate bond markets" : ""}.</p>${err ? unavailable("rates source", err) : `<p class="src">Source: ${src}</p>`}`;
  }
}
const smallPins = (values) => Object.entries(SMALL_PLACES).filter(([c]) => !values.has(c)).map(([c, p]) => ({ code: c, at: p.at, r: 5, color: "#6b7d86", opacity: 0.6, pin: true }));
function hover(code, e) {
  if (!code) { tip.hidden = true; return; }
  const o = markerData.values.get(code), g = G10_BY.get(code);
  const val = S.layer === "econ" ? (o ? `${esc(fmt(IND[MARKER_METRICS[S.metric].ind].f, o[1]))} <span class="muted">(${o[0]})</span>` : `<span class="muted">No data</span>`) : g ? (o ? `${esc(fmt("pct2", o[1]))} <span class="muted">(${esc(o[0])})</span>` : `<span class="muted">Data unavailable</span>`) : `<span class="muted">Not a G10 rates market</span>`;
  tip.innerHTML = `<b>${esc(nameOf(code))}</b><div>${S.layer === "econ" ? esc(MARKER_METRICS[S.metric].label) : S.g10Metric === "policy" ? "Policy rate" : "10Y yield"}: ${val}</div>`;
  tip.hidden = false; tip.style.left = `${Math.min(innerWidth - 240, (e?.clientX ?? 0) + 14)}px`; tip.style.top = `${(e?.clientY ?? 0) + 14}px`;
}
function pick(code) {
  if (S.compareMode && CTRY.has(code) && !CTRY.get(code).noWb) { S.compare = addCountry(S.compare, code, MAX_COMPARE); }
  S.sel = code; save(); globe?.setSelected(code);
  const at = CENTER[code] || G10_BY.get(code)?.at; if (at && globe) globe.flyTo(at, Math.max(globe.k, 1.8));
  panel();
}
function onEarthClick(e) {
  const t = /** @type {HTMLElement} */ (e.target), b = t.closest("[data-k] button");
  if (b) { S[b.parentElement.getAttribute("data-k")] = b.getAttribute("data-v"); save(); sync(); paint(); panel(); return; }
  const r = t.closest("[data-region]"); if (r) { S.region = r.getAttribute("data-region"); save(); sync(); const v = REGIONS[S.region] || ASIA_VIEWS[S.region]; globe?.flyTo(v.at, v.k); return; }
  const z = t.closest("[data-z]"); if (z) { const a = z.getAttribute("data-z"); if (a === "reset") { S.region = "global"; save(); sync(); globe?.flyTo(REGIONS.global.at, 1); } else globe?.zoom(a === "in" ? 1.5 : 1 / 1.5); return; }
  if (t.closest("[data-close]")) { S.sel = null; save(); globe?.setSelected(null); panel(); return; }
  const add = t.closest("[data-add]"); if (add) { S.compare = addCountry(S.compare, add.getAttribute("data-add"), MAX_COMPARE); save(); panel(); return; }
  const rate = t.closest("[data-addrate]"); if (rate) { const k = rate.getAttribute("data-addrate"); if (!S.rateSel.includes(k)) S.rateSel = [...S.rateSel, k]; save(); panel(); }
}
async function panel() {
  const el = $("#cpanel"); if (!el) return;
  const c = S.sel;
  const cmp = `<div class="sec">Comparison set (${S.compare.length}/${MAX_COMPARE})</div><p class="muted">${S.compare.map((x) => esc(nameOf(x))).join(" · ") || "Empty"}</p><a href="/terminal/compare" data-page="compare" class="btn">Open comparison →</a>`;
  if (!c) { el.innerHTML = `<div class="ph"><span class="kicker">Global Macro</span><h2>Select a country</h2></div><p class="muted">Click a country or marker on the globe, or search below it.</p>${cmp}`; return; }
  const info = CTRY.get(c), g = G10_BY.get(c), inEZ = EUROZONE.has(c);
  const head = `<div class="ph"><span class="kicker">${esc(info?.geo?.sub ? `Asia · ${info.geo.sub}` : info?.geo?.continent || (c === "EMU" ? "Monetary union" : ""))}</span><h2>${esc(nameOf(c))}</h2>
    <dl class="kv">${info?.capital ? `<dt>Capital</dt><dd>${esc(info.capital)}</dd>` : ""}${info?.income ? `<dt title="World Bank income classification (source-defined; not a market EM/DM label)">WB income group</dt><dd>${esc(info.income)}</dd>` : ""}</dl>
    <div class="actions"><button class="btn" data-close>Close</button>${info && !info.noWb ? `<a class="btn" href="/terminal/countries" data-page="country">Full profile →</a><button class="btn" data-add="${c}" ${S.compare.includes(c) || S.compare.length >= MAX_COMPARE ? "disabled" : ""}>${S.compare.includes(c) ? "In comparison" : "Add to comparison"}</button>` : ""}</div></div>`;
  let ratesHtml = "";
  if (g || inEZ) {
    const r = await D.settle(D.bis()), bisKey = g && "bis" in g ? g.bis : inEZ ? "XM" : null, lc = r.ok && bisKey ? lastChange(r.ok.rates[bisKey]?.changes) : null, last = r.ok?.rates[bisKey]?.last;
    ratesHtml = `<div class="sec">Rates</div><dl class="kv"><dt>${inEZ && !("bis" in (g || {})) ? "ECB policy rate (euro area)" : `${esc(/** @type {any} */ (g)?.bank || "")} policy rate`}</dt><dd>${last ? `${esc(fmt("pct2", last[1]))} <span class="muted">${esc(last[0])}</span>` : "Data unavailable"}</dd>${lc ? `<dt>Last change</dt><dd>${esc(lc.date)}${lc.changeBp != null ? ` (${esc(fmt("bp", lc.changeBp))})` : ""}</dd>` : ""}</dl>
      ${g?.y10 ? `<button class="btn" data-addrate="${g.y10}" ${S.rateSel.includes(g.y10) ? "disabled" : ""}>${S.rateSel.includes(g.y10) ? "In rates comparison" : "Add 10Y to rates comparison"}</button> ` : ""}<a class="btn" href="/terminal/g10-rates" data-page="rates">G10 Rates & FX →</a>
      <p class="src">Policy rates: ${srcLink("BIS", "https://data.bis.org/topics/CBPOL")}</p>`;
  }
  if (!info || info.noWb) { el.innerHTML = `${head}<p class="empty">No World Bank economic data available for this country${info?.noWb ? `: ${esc(info.noWb)}` : "."}</p>${ratesHtml}${cmp}`; return; }
  el.innerHTML = `${head}<p class="loading">Loading statistics…</p>${ratesHtml}${cmp}`;
  const inds = PROFILE[0][1], res = await Promise.all(inds.map((i) => D.settle(D.wb(i))));
  if (S.sel !== c) return;
  el.querySelector(".loading")?.replaceWith(Object.assign(document.createElement("div"), { innerHTML: statTable(c, inds, res) }));
}
/** Table of indicators for one country: value, unit, observation year, source; explicit missing state. */
export function statTable(c, inds, res) {
  return `<table class="stats"><tbody>${inds.map((i, j) => {
    const r = res[j], o = r.ok ? latest(r.ok.data[c]) : null;
    return `<tr><th title="${esc(i)}">${esc(IND[i].label)}<small>${esc(IND[i].unit)}</small></th><td>${r.err ? `<span class="muted">Source unavailable</span>` : o ? `<b>${esc(fmt(IND[i].f, o[1]))}</b><small>${o[0]}</small>` : `<span class="muted">No data</span>`}</td></tr>`;
  }).join("")}</tbody></table><p class="src">Annual data, not live. Source: World Bank WDI (CC BY 4.0) — ${inds.map((i) => srcLink(i, `https://data.worldbank.org/indicator/${i}`)).join(", ")}.</p>`;
}

/* ---------------- Country Intelligence ---------------- */
async function mountCountry(root) {
  if (!CTRY.size) await loadRegistry().catch(() => {});
  const list = [...CTRY.values()].filter((c) => !c.noWb).sort((a, b) => a.name.localeCompare(b.name));
  if (!S.sel || !CTRY.has(S.sel) || CTRY.get(S.sel).noWb) S.sel = "USA";
  const c = S.sel, info = CTRY.get(c);
  root.innerHTML = `<div class="toolbar card"><label>Country <select id="csel">${list.map((x) => `<option value="${x.iso3}" ${x.iso3 === c ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>
    <span class="muted">${esc(info.geo.sub ? `Asia · ${info.geo.sub}` : info.geo.continent)}${info.capital ? ` · Capital: ${esc(info.capital)}` : ""}${info.income ? ` · WB income group: ${esc(info.income)}` : ""}</span>
    <button class="btn" id="cadd" ${S.compare.includes(c) || S.compare.length >= MAX_COMPARE ? "disabled" : ""}>${S.compare.includes(c) ? "In comparison" : "Add to comparison"}</button>
    <a class="btn" href="/terminal/global-macro" data-page="earth">Show on globe</a><a class="btn" href="/terminal/live-earth" data-page="live">View in 3D Live Earth</a></div>
    <div class="grid3" id="sections">${PROFILE.map(([t]) => `<section class="card"><h2>${esc(t)}</h2><p class="loading">Loading…</p></section>`).join("")}</div>
    <section class="card"><header class="row"><h2>History</h2><div class="seg" id="hrange">${[[5, "5Y"], [10, "10Y"], [20, "20Y"], [0, "Max"]].map(([v, l]) => `<button data-v="${v}" aria-pressed="${S.histRange === v}">${l}</button>`).join("")}</div></header><div class="grid3" id="hist"></div></section>
    <p class="src">${countryMeta?.retrieved ? `Country metadata: World Bank, retrieved ${esc(when(countryMeta.retrieved))}.` : ""} Annual World Bank observations; each value shows its own year. Nothing here is a live market reading.</p>`;
  $("#csel").addEventListener("change", (e) => { S.sel = /** @type {HTMLSelectElement} */ (e.target).value; save(); mountCountry(root); });
  $("#cadd").addEventListener("click", () => { S.compare = addCountry(S.compare, c, MAX_COMPARE); save(); mountCountry(root); });
  const all = [...new Set(PROFILE.flatMap(([, l]) => l))], res = Object.fromEntries(await Promise.all(all.map(async (i) => [i, await D.settle(D.wb(i))])));
  if (S.sel !== c) return;
  root.querySelectorAll("#sections section").forEach((sec, j) => { const l = PROFILE[j][1]; sec.querySelector(".loading").outerHTML = statTable(c, l, l.map((i) => res[i])); });
  const hist = () => {
    $("#hist").innerHTML = HISTORY.map((i) => `<div><h3>${esc(IND[i].label)} <small>${esc(IND[i].unit)}</small></h3><div class="hc" data-ind="${i}"></div></div>`).join("");
    root.querySelectorAll("#hist .hc").forEach((el) => {
      const i = el.getAttribute("data-ind"), r = res[i];
      if (r.err) { el.innerHTML = unavailable(i, r.err); return; }
      const s = lastYears(r.ok.data[c] || [], S.histRange);
      lineChart(/** @type {HTMLElement} */ (el), { x: "year", height: 190, series: [{ key: c, label: nameOf(c), color: PALETTE[0], data: s }], yFmt: (v) => fmt(IND[i].f, v), zero: IND[i].f === "pct" });
    });
  };
  hist();
  $("#hrange").addEventListener("click", (e) => { const b = /** @type {HTMLElement} */ (e.target).closest("button"); if (!b) return; S.histRange = Number(b.getAttribute("data-v")); save(); $("#hrange").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); hist(); });
}

let rz = 0; addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => globe?.resize(), 150); });
go(pageFromPath(), false);
