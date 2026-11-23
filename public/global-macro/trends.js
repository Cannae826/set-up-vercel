// @ts-check
/* Macro Trends: rankings, regional GDP (balanced panels), G10 policy-rate history. Source-backed, no forecasts. */
import { G10, IND, REGIONS } from "/global-macro/registry.js";
import { balancedSum, latest, mode, rank, stepSeries } from "/global-macro/calc.js";
import * as D from "/global-macro/data.js";
import { PALETTE, legend, lineChart } from "/global-macro/charts.js";
import { $, CTRY, S, countryCodes, esc, fmt, loadRegistry, nameOf, save, srcLink, unavailable, when } from "/global-macro/util.js";

const RANKS = [["NY.GDP.MKTP.CD", "Largest economies", -1], ["SP.POP.TOTL", "Most populous", -1], ["NY.GDP.MKTP.KD.ZG", "Fastest real GDP growth", -1], ["FP.CPI.TOTL.ZG", "Highest CPI inflation", -1]];
let res = {}, bis = null, hidden = new Set();

export async function mountTrends(root) {
  if (!CTRY.size) await loadRegistry().catch(() => {});
  root.innerHTML = `<section class="card"><header class="row"><h2>Macro trends</h2><div class="seg" id="tr-reg">${Object.entries(REGIONS).map(([k, r]) => `<button data-reg="${k}">${esc(r.label)}</button>`).join("")}</div></header>
    <p class="muted">Rankings use each country's latest available World Bank year (shown); country-level data only — World Bank regional aggregates are excluded.</p><div class="grid2" id="ranks"><p class="loading">Loading…</p></div></section>
    <section class="card"><header class="row"><h2>Regional nominal GDP</h2></header><div id="reg-legend"></div><div id="reg-chart"></div></section>
    <section class="card"><header class="row"><h2>G10 policy rates since 2000</h2></header><div id="pol-legend"></div><div id="pol-chart"></div></section>`;
  root.addEventListener("click", (e) => {
    const t = /** @type {HTMLElement} */ (e.target), b = t.closest("[data-reg]");
    if (b) { S.trendRegion = b.getAttribute("data-reg"); save(); ranks(); return; }
    const tg = t.closest("[data-toggle]"); if (tg) { const k = tg.getAttribute("data-toggle"); hidden.has(k) ? hidden.delete(k) : hidden.add(k); regional(); policy(); }
  });
  const [pairs, b] = await Promise.all([Promise.all(RANKS.map(async ([i]) => [i, await D.settle(D.wb(i))])), D.settle(D.bis())]);
  res = Object.fromEntries(pairs); bis = b;
  ranks(); regional(); policy();
}
const inRegion = (k) => countryCodes().filter((c) => REGIONS[k].has(CTRY.get(c).geo, c));
function ranks() {
  document.querySelectorAll("#tr-reg button").forEach((x) => x.setAttribute("aria-pressed", String(x.getAttribute("data-reg") === S.trendRegion)));
  const codes = inRegion(S.trendRegion);
  $("#ranks").innerHTML = RANKS.map(([i, title, dir]) => {
    const r = res[i]; if (r?.err) return `<div><h3>${esc(title)}</h3>${unavailable(i, r.err)}</div>`;
    const k = rank(r.ok.data, codes, 12, dir);
    return `<div><h3>${esc(title)} <small>${esc(IND[i].unit)}</small></h3><table class="rank"><tbody>${k.rows.map((x, j) => `<tr><td>${j + 1}</td><th>${esc(nameOf(x.code))}</th><td>${esc(fmt(IND[i].f, x.value))}</td><td class="${x.year !== k.modalYear ? "warn" : "muted"}">${x.year}</td></tr>`).join("")}</tbody></table>
      ${k.mixedYears ? `<p class="note warn">Years differ: countries are ranked on their latest available year (most ${k.modalYear}).</p>` : ""}<p class="src">${srcLink("World Bank " + i, r.ok.url)} · retrieved ${esc(when(r.ok.retrieved))}</p></div>`;
  }).join("");
}
function regional() {
  const r = res["NY.GDP.MKTP.CD"]; if (!r) return;
  if (r.err) { $("#reg-chart").innerHTML = unavailable("World Bank GDP", r.err); return; }
  const end = mode(Object.values(r.ok.data).map((s) => latest(s)?.[0])) ?? 2023, from = end - 19;
  const parts = Object.entries(REGIONS).filter(([k]) => k !== "global").map(([k, reg], j) => { const b = balancedSum(r.ok.data, inRegion(k), from, end); return { key: k, label: `${reg.label} (${b.panel.length} countries)`, color: PALETTE[j], hidden: hidden.has(k), data: b.series.map(([y, v]) => [y, v / 1e12]) }; });
  $("#reg-legend").innerHTML = legend(parts);
  lineChart($("#reg-chart"), { x: "year", series: parts, yFmt: (v) => `$${v.toFixed(1)}tn`, height: 260, note: `Sum of current-US$ GDP over a balanced panel (countries reporting every year ${from}–${end}), so totals do not jump when coverage changes. Gulf states belong to both All Asia and Middle East & Africa; the regions are separate views and must not be added together. Source: World Bank NY.GDP.MKTP.CD.` });
}
function policy() {
  if (!bis) return; if (bis.err) { $("#pol-chart").innerHTML = unavailable("BIS policy rates", bis.err); return; }
  const series = G10.filter((g) => !g.optional).map((g, j) => { const x = bis.ok.rates[g.bis]; return { key: g.bis, label: `${g.ccy} · ${g.bank}`, color: PALETTE[j % 10], hidden: hidden.has(g.bis), step: true, data: x ? stepSeries(x.changes, x.last) : [] }; });
  $("#pol-legend").innerHTML = legend(series);
  lineChart($("#pol-chart"), { x: "date", series, yFmt: (v) => `${v.toFixed(2)}%`, zero: true, height: 280, note: `Step chart of policy-rate levels from BIS WS_CBPOL (retrieved ${when(bis.ok.retrieved)}). Historical observations only; no forecasts.` });
}
