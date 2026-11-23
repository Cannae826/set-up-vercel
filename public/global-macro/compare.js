// @ts-check
/* Compare Economies: 2–10 countries, editable presets, sortable table, historical charts with optional base-100. */
import { COMPARE_ROWS, EUROZONE, G10, IND, MAX_COMPARE, PRESETS } from "/global-macro/registry.js";
import { addCountry, at, index100, lastYears, latest, moveCountry, removeCountry } from "/global-macro/calc.js";
import * as D from "/global-macro/data.js";
import { PALETTE, legend, lineChart } from "/global-macro/charts.js";
import { $, CTRY, S, esc, fmt, loadRegistry, nameOf, save, srcLink, unavailable, when } from "/global-macro/util.js";

const CHART_INDS = ["NY.GDP.MKTP.CD", "NY.GDP.MKTP.KD.ZG", "SP.POP.TOTL", "NY.GDP.PCAP.CD", "FP.CPI.TOTL.ZG", "SL.UEM.TOTL.ZS"];
let root = null, res = {}, bisRes = null;

export async function mountCompare(r) {
  root = r;
  if (!CTRY.size) await loadRegistry().catch(() => {});
  r.innerHTML = `<section class="card"><header class="row"><h2>Compare economies <small>2–${MAX_COMPARE} countries</small></h2>
      <div class="row"><input id="cmp-add" list="cmp-list" placeholder="Add a country…" aria-label="Add a country"><datalist id="cmp-list">${[...CTRY.values()].filter((c) => !c.noWb).sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<option value="${esc(c.name)}">`).join("")}</datalist>
      <button class="btn" id="cmp-clear">Clear</button></div></header>
      <div id="chips" class="chips"></div>
      <div class="row presets"><span class="muted">Presets:</span><span id="presets"></span>
        <select id="preset-save" aria-label="Save current selection into a preset"><option value="">Save selection as preset…</option>${Object.keys(S.presets).map((k) => `<option>${esc(k)}</option>`).join("")}</select>
        <button class="btn ghost" id="preset-reset">Reset presets</button></div>
      <p class="muted" id="cmp-msg"></p></section>
    <section class="card"><header class="row"><h2>Comparison table</h2><span class="muted">Click an indicator to sort countries by it.</span></header><div class="tscroll" id="cmp-table"><p class="loading">Loading…</p></div></section>
    <section class="card"><header class="row"><h2>History</h2>
      <div class="row"><select id="cmp-ind" aria-label="Indicator">${CHART_INDS.map((i) => `<option value="${i}" ${S.cmpInd === i ? "selected" : ""}>${esc(IND[i].label)}</option>`).join("")}</select>
      <div class="seg" id="cmp-range">${[[5, "5Y"], [10, "10Y"], [20, "20Y"], [0, "Max"]].map(([v, l]) => `<button data-v="${v}">${l}</button>`).join("")}</div>
      <label class="tog" id="idx-wrap"><input type="checkbox" id="cmp-idx"> Base year = 100</label></div></header>
      <div id="cmp-legend"></div><div id="cmp-chart"></div></section>`;
  r.addEventListener("click", onClick);
  $("#cmp-add").addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target), c = [...CTRY.values()].find((x) => x.name.toLowerCase() === t.value.trim().toLowerCase() && !x.noWb); t.value = ""; if (c) setList(addCountry(S.compare, c.iso3, MAX_COMPARE), c.iso3); });
  $("#cmp-ind").addEventListener("change", (e) => { S.cmpInd = /** @type {HTMLSelectElement} */ (e.target).value; save(); chart(); });
  $("#cmp-idx").addEventListener("change", (e) => { S.cmpIndex = /** @type {HTMLInputElement} */ (e.target).checked; save(); chart(); });
  $("#preset-save").addEventListener("change", (e) => { const k = /** @type {HTMLSelectElement} */ (e.target).value; if (k) { S.presets = { ...S.presets, [k]: S.compare.slice() }; save(); /** @type {HTMLSelectElement} */ (e.target).value = ""; chipsHtml(); msg(`Preset "${k}" updated.`); } });
  chipsHtml();
  const inds = [...new Set([...COMPARE_ROWS, ...CHART_INDS])];
  const [pairs, b] = await Promise.all([Promise.all(inds.map(async (i) => [i, await D.settle(D.wb(i))])), D.settle(D.bis())]);
  res = Object.fromEntries(pairs); bisRes = b;
  table(); chart();
}
const msg = (t) => { const m = $("#cmp-msg"); if (m) m.textContent = t; };
function setList(list, added) {
  if (added && list === S.compare) msg(S.compare.includes(added) ? `${nameOf(added)} is already in the comparison.` : `Maximum ${MAX_COMPARE} countries.`);
  else msg(list.length < 2 ? "Add at least two countries to compare." : "");
  S.compare = list; save(); chipsHtml(); table(); chart();
}
function chipsHtml() {
  $("#chips").innerHTML = S.compare.map((c, i) => `<span class="chip on"><i style="background:${PALETTE[i % 10]}"></i>${esc(nameOf(c))}
    <button data-mv="${c}" data-d="-1" aria-label="Move ${esc(nameOf(c))} left" ${i === 0 ? "disabled" : ""}>‹</button><button data-mv="${c}" data-d="1" aria-label="Move right" ${i === S.compare.length - 1 ? "disabled" : ""}>›</button><button data-rm="${c}" aria-label="Remove ${esc(nameOf(c))}">×</button></span>`).join("") || `<span class="muted">No countries selected.</span>`;
  $("#presets").innerHTML = Object.keys(S.presets).map((k) => `<button class="btn ghost" data-preset="${esc(k)}">${esc(k)}</button>`).join("");
  $("#cmp-range").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.getAttribute("data-v")) === S.cmpRange)));
  /** @type {HTMLInputElement} */ ($("#cmp-idx")).checked = S.cmpIndex;
}
function onClick(e) {
  const t = /** @type {HTMLElement} */ (e.target);
  const rm = t.closest("[data-rm]"); if (rm) return setList(removeCountry(S.compare, rm.getAttribute("data-rm")));
  const mv = t.closest("[data-mv]"); if (mv) return setList(moveCountry(S.compare, mv.getAttribute("data-mv"), Number(mv.getAttribute("data-d"))));
  if (t.closest("#cmp-clear")) return setList([]);
  const p = t.closest("[data-preset]"); if (p) return setList(S.presets[p.getAttribute("data-preset")].slice(0, MAX_COMPARE));
  if (t.closest("#preset-reset")) { S.presets = PRESETS; save(); chipsHtml(); return msg("Presets restored to defaults."); }
  const sb = t.closest("[data-sort]"); if (sb) { const k = sb.getAttribute("data-sort"); S.cmpSort = S.cmpSort?.[0] === k ? [k, -S.cmpSort[1]] : [k, -1]; save(); return table(); }
  const rg = t.closest("#cmp-range button"); if (rg) { S.cmpRange = Number(rg.getAttribute("data-v")); save(); chipsHtml(); return chart(); }
  const tg = t.closest("[data-toggle]"); if (tg) { const k = tg.getAttribute("data-toggle"); S.cmpHidden = S.cmpHidden.includes(k) ? S.cmpHidden.filter((x) => x !== k) : [...S.cmpHidden, k]; save(); return chart(); }
}
/** Policy rate for a country: own central bank (G10) or the ECB for euro-area members; null otherwise. */
function policy(c) {
  if (!bisRes?.ok) return null;
  const g = G10.find((x) => x.iso3 === c), key = g?.bis || (EUROZONE.has(c) ? "XM" : null);
  const last = key ? bisRes.ok.rates[key]?.last : null;
  return last ? { v: last[1], d: last[0], note: !g && key === "XM" ? "ECB" : "" } : null;
}
function table() {
  const el = $("#cmp-table"); if (!el || !Object.keys(res).length) return;
  let cols = S.compare.slice();
  const val = (i, c) => (i === "policy" ? policy(c)?.v : latest(res[i]?.ok?.data[c])?.[1]);
  if (S.cmpSort) { const [k, d] = S.cmpSort; cols.sort((a, b) => { const x = val(k, a), y = val(k, b); return x == null ? 1 : y == null ? -1 : d * (x - y); }); }
  if (!cols.length) { el.innerHTML = `<p class="empty">Add countries to compare.</p>`; return; }
  const arrow = (k) => (S.cmpSort?.[0] === k ? (S.cmpSort[1] < 0 ? " ↓" : " ↑") : "");
  const rows = COMPARE_ROWS.map((i) => {
    const r = res[i], obs = cols.map((c) => (r?.ok ? latest(r.ok.data[c]) : null)), yrs = new Set(obs.filter(Boolean).map((o) => o[0]));
    return `<tr><th><button class="linkbtn" data-sort="${i}">${esc(IND[i].label)}${arrow(i)}</button><small>${esc(IND[i].unit)}${yrs.size > 1 ? ` · <span class="warn" title="Latest available years differ across countries">mixed years</span>` : ""}</small></th>${cols.map((c, j) => `<td>${r?.err ? `<span class="muted">Unavailable</span>` : obs[j] ? `${esc(fmt(IND[i].f, obs[j][1]))}<small>${obs[j][0]}</small>` : `<span class="muted">No data</span>`}</td>`).join("")}</tr>`;
  }).join("");
  const pol = `<tr><th><button class="linkbtn" data-sort="policy">Policy rate${arrow("policy")}</button><small>% · BIS, latest daily obs. (G10 and euro area only)</small></th>${cols.map((c) => { const p = policy(c); return `<td>${p ? `${esc(fmt("pct2", p.v))}<small>${esc(p.d)}${p.note ? ` · ${p.note}` : ""}</small>` : `<span class="muted">${bisRes?.err ? "Unavailable" : "Not covered"}</span>`}</td>`; }).join("")}</tr>`;
  const sample = res[COMPARE_ROWS[0]]?.ok;
  el.innerHTML = `<table class="ctable"><thead><tr><th>Indicator</th>${cols.map((c) => `<th><span class="dot" style="background:${PALETTE[S.compare.indexOf(c) % 10]}"></span>${esc(nameOf(c))}</th>`).join("")}</tr></thead><tbody>${rows}${pol}</tbody></table>
    <p class="src">Latest available annual value per country, with its year. Source: World Bank WDI (CC BY 4.0)${sample ? `, retrieved ${esc(when(sample.retrieved))}` : ""}; policy rates ${srcLink("BIS", "https://data.bis.org/topics/CBPOL")}${bisRes?.ok ? `, retrieved ${esc(when(bisRes.ok.retrieved))}` : ""}.</p>`;
}
function chart() {
  const el = $("#cmp-chart"); if (!el || !res[S.cmpInd]) return;
  const i = S.cmpInd, r = res[i], lvl = IND[i].kind === "level";
  $("#idx-wrap").hidden = !lvl;
  if (r.err) { el.innerHTML = unavailable(`World Bank ${i}`, r.err); $("#cmp-legend").innerHTML = ""; return; }
  let series = S.compare.map((c, j) => ({ key: c, label: nameOf(c), color: PALETTE[j % 10], hidden: S.cmpHidden.includes(c), data: lastYears(r.ok.data[c] || [], 0) }));
  // common window: last N years ending at the latest year any selected country reports
  const end = Math.max(...series.map((s) => latest(s.data)?.[0] ?? -Infinity));
  if (S.cmpRange && Number.isFinite(end)) series = series.map((s) => ({ ...s, data: s.data.filter((o) => o[0] > end - S.cmpRange) }));
  let note = `${IND[i].label}, ${IND[i].unit}. Annual World Bank observations; gaps are left as gaps.`;
  if (lvl && S.cmpIndex) {
    const base = Math.max(...series.filter((s) => s.data.length).map((s) => s.data[0][0]));
    series = series.map((s) => ({ ...s, data: index100(s.data, base) || [] }));
    note = `Indexed: ${base} = 100 (first year all shown countries have data${series.some((s) => !s.data.length) ? `; countries without a ${base} value are omitted` : ""}). ${note}`;
  }
  const missing = series.filter((s) => !s.data.length).map((s) => s.label);
  if (missing.length) note += ` No data in this window: ${missing.join(", ")}.`;
  $("#cmp-legend").innerHTML = legend(series);
  lineChart(el, { x: "year", series, yFmt: (v) => (lvl && S.cmpIndex ? v.toFixed(0) : fmt(IND[i].f, v)), zero: IND[i].f === "pct", note });
}
