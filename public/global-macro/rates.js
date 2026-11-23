// @ts-check
/* G10 Rates & FX: policy monitor, sovereign curves, cross-market 10Y spreads, FX monitor. Official sources only. */
import { CURVE_MARKETS, EURO_SOVS, FX, G10, SPREAD_PRESETS, Y10_MARKETS } from "/global-macro/registry.js";
import { align, cross, curveChange, curveOn, lastChange, lastYears, latest, onOrBefore, pctChangeDays, slopes, spreadBp } from "/global-macro/calc.js";
import * as D from "/global-macro/data.js";
import { PALETTE, legend, lineChart } from "/global-macro/charts.js";
import { $, S, esc, fmt, save, srcLink, unavailable, when } from "/global-macro/util.js";

const TENORS = ["3M", "6M", "1Y", "2Y", "3Y", "5Y", "7Y", "10Y", "20Y", "30Y", "Long"];
const CMP = { "1W": 7, "1M": 30, "3M": 91, "6M": 182, "1Y": 365 };
let R = {};

export async function mountRates(root) {
  root.innerHTML = `<p class="banner">Research view. Policy rates, money-market rates and government bond yields are different instruments and are labelled separately. Nothing here is real-time or a trading signal.</p>
    <section class="card"><header class="row"><h2>G10 central-bank monitor</h2></header><div class="tscroll" id="pol"><p class="loading">Loading…</p></div></section>
    <section class="card"><header class="row"><h2>Government bond yield curves</h2>
      <div class="row"><span class="seg" id="cv-mk">${Object.entries(CURVE_MARKETS).map(([k, l]) => `<button data-mk="${k}">${esc(l)}</button>`).join("")}</span>
      <label>Compare with <select id="cv-cmp">${Object.keys(CMP).map((k) => `<option ${S.curveCmp === k ? "selected" : ""}>${k}</option>`).join("")}<option value="date" ${S.curveCmp === "date" ? "selected" : ""}>date…</option></select></label><input type="date" id="cv-date" hidden></div></header>
      <div id="cv-chart"></div><div class="tscroll" id="cv-table"></div></section>
    <section class="card"><header class="row"><h2>Cross-market 10Y spreads</h2>
      <div class="row"><select id="sp-a" aria-label="Market A">${opts(S.spread[0])}</select><span>−</span><select id="sp-b" aria-label="Market B">${opts(S.spread[1])}</select>
      <span class="presets">${SPREAD_PRESETS.map(([a, b]) => `<button class="btn ghost" data-sp="${a},${b}">${esc(short(a))}−${esc(short(b))}</button>`).join("")}</span></div></header>
      <div id="sp-out"></div></section>
    <section class="card"><header class="row"><h2>10Y yields by market</h2><span class="muted">Tick markets to chart them; markets added from the globe appear here.</span></header><div class="tscroll" id="y10"></div><div id="y10-legend"></div><div id="y10-chart"></div></section>
    <section class="card"><header class="row"><h2>G10 FX monitor</h2><span class="muted">Click a pair for history.</span></header><div class="tscroll" id="fx"></div><div id="fx-chart"></div></section>`;
  $("#cv-mk").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(S.curves.includes(b.getAttribute("data-mk")))));
  root.addEventListener("click", onClick);
  $("#cv-cmp").addEventListener("change", (e) => { S.curveCmp = /** @type {HTMLSelectElement} */ (e.target).value; save(); curves(); });
  $("#cv-date").addEventListener("change", () => curves());
  ["#sp-a", "#sp-b"].forEach((id, j) => $(id).addEventListener("change", (e) => { S.spread[j] = /** @type {HTMLSelectElement} */ (e.target).value; save(); spreads(); }));
  if (!S.rateSel.length) S.rateSel = ["IRLTLT01USM156N", "IRLTLT01DEM156N", "IRLTLT01GBM156N", "IRLTLT01JPM156N"];
  const fxIds = [...new Set(FX.flatMap((p) => (p.fred ? [p.fred] : [p.cross[0], p.cross[2]])))];
  const [bis, fred, infl, gdp, ...cv] = await Promise.all([D.settle(D.bis()), D.settle(D.fred([...Y10_MARKETS.map((m) => m.key), ...fxIds, "DFEDTARU", "DFEDTARL", "ECBDFR"])), D.settle(D.wb("FP.CPI.TOTL.ZG")), D.settle(D.wb("NY.GDP.MKTP.KD.ZG")), ...Object.keys(CURVE_MARKETS).map((m) => D.settle(D.curve(m)))]);
  R = { bis, fred, infl, gdp, curves: Object.fromEntries(Object.keys(CURVE_MARKETS).map((m, i) => [m, cv[i]])) };
  policy(); curves(); spreads(); y10(); fx();
}
const short = (key) => Y10_MARKETS.find((m) => m.key === key)?.label.replace("United States", "US").replace("United Kingdom", "UK").replace("Euro area", "EA") || key;
const opts = (sel) => Y10_MARKETS.map((m) => `<option value="${m.key}" ${m.key === sel ? "selected" : ""}>${esc(m.label)}</option>`).join("");
const fs = (id) => R.fred?.ok?.series[id]?.data || null;
function onClick(e) {
  const t = /** @type {HTMLElement} */ (e.target);
  const mk = t.closest("[data-mk]"); if (mk) { const k = mk.getAttribute("data-mk"); S.curves = S.curves.includes(k) ? S.curves.filter((x) => x !== k) : [...S.curves, k]; save(); mk.setAttribute("aria-pressed", String(S.curves.includes(k))); return curves(); }
  const sp = t.closest("[data-sp]"); if (sp) { S.spread = sp.getAttribute("data-sp").split(","); save(); /** @type {HTMLSelectElement} */ ($("#sp-a")).value = S.spread[0]; /** @type {HTMLSelectElement} */ ($("#sp-b")).value = S.spread[1]; return spreads(); }
  const ys = t.closest("[data-y10]"); if (ys) { const k = ys.getAttribute("data-y10"); S.rateSel = S.rateSel.includes(k) ? S.rateSel.filter((x) => x !== k) : [...S.rateSel, k]; save(); return y10(); }
  const tg = t.closest("#y10-legend [data-toggle]"); if (tg) { S.rateSel = S.rateSel.filter((x) => x !== tg.getAttribute("data-toggle")); save(); return y10(); }
  const p = t.closest("[data-fx]"); if (p) { S.fx = p.getAttribute("data-fx"); save(); return fx(); }
}

/* ---- policy monitor ---- */
function policy() {
  const el = $("#pol"), b = R.bis;
  const wbv = (r, iso) => { if (r.err) return `<span class="muted">Unavailable</span>`; const o = latest(r.ok.data[iso]); return o ? `${esc(fmt("pct", o[1]))}<small>${o[0]}</small>` : `<span class="muted">No data</span>`; };
  const extra = (g) => {
    if (g.ccy === "USD") { const u = latest(fs("DFEDTARU")), l = latest(fs("DFEDTARL")); return u && l ? `Target range ${esc(fmt("pct2", l[1]))}–${esc(fmt("pct2", u[1]))}<small>${esc(u[0])} · FRED DFEDTARL/U</small>` : `<span class="muted">Unavailable</span>`; }
    if (g.ccy === "EUR") { const d = latest(fs("ECBDFR")); return d ? `Deposit facility ${esc(fmt("pct2", d[1]))}<small>${esc(d[0])} · FRED ECBDFR</small>` : `<span class="muted">Unavailable</span>`; }
    return `<span class="muted">—</span>`;
  };
  el.innerHTML = `<table class="ctable"><thead><tr><th>Market</th><th>Central bank</th><th>Policy rate (BIS)</th><th>Last change</th><th>Official rate detail</th><th>Next meeting</th><th>CPI inflation</th><th>Real GDP growth</th></tr></thead><tbody>${G10.map((g) => {
    const x = b.ok?.rates[g.bis], lc = lastChange(x?.changes);
    return `<tr><th>${esc(g.market)}<small>${g.ccy}${g.union ? " · monetary union" : ""}</small></th><td><a href="${g.url}" target="_blank" rel="noopener">${esc(g.bank)}</a></td>
      <td>${b.err ? `<span class="muted">Unavailable</span>` : x?.last ? `<b>${esc(fmt("pct2", x.last[1]))}</b><small>${esc(x.last[0])}</small>` : `<span class="muted">Data unavailable</span>`}</td>
      <td>${lc ? `${esc(lc.date)}<small>${lc.changeBp != null ? esc(fmt("bp", lc.changeBp)) : "first obs. in window"}</small>` : "—"}</td><td>${extra(g)}</td>
      <td><a href="${g.url}" target="_blank" rel="noopener">Official calendar ↗</a><small>not yet integrated</small></td><td>${wbv(R.infl, g.iso3)}</td><td>${wbv(R.gdp, g.iso3)}</td></tr>`;
  }).join("")}</tbody></table>
  <p class="src">Policy rates: ${srcLink("BIS central bank policy rates (WS_CBPOL)", "https://data.bis.org/topics/CBPOL")} — the BIS documents which official rate it uses for each bank (${srcLink("methodology", "https://www.bis.org/statistics/cbpol/cbpol_doc.pdf")}); "last change" is the latest date that series changed level${b.ok ? `; retrieved ${esc(when(b.ok.retrieved))}` : ""}. Fed target range and ECB deposit facility rate: FRED. Inflation and growth: World Bank annual data (year shown), not monthly releases. Meeting calendars are linked, not scraped.</p>${b.err ? unavailable("BIS policy rates", b.err) : ""}`;
}

/* ---- curves ---- */
function curves() {
  const el = $("#cv-chart"), tb = $("#cv-table"); if (!el || !R.curves) return;
  $("#cv-date").hidden = S.curveCmp !== "date";
  const series = [], rows = [], notes = [];
  S.curves.forEach((m, j) => {
    const r = R.curves[m]; if (r.err) { rows.push(`<tr><th>${esc(CURVE_MARKETS[m])}</th><td colspan="14">${unavailable(m, r.err)}</td></tr>`); return; }
    const t = r.ok, now = curveOn(t, null); if (!now) return;
    let cmpDate = /** @type {HTMLInputElement} */ ($("#cv-date")).value || null;
    if (S.curveCmp !== "date") { const d = new Date(now.date); d.setUTCDate(d.getUTCDate() - CMP[S.curveCmp]); cmpDate = d.toISOString().slice(0, 10); }
    const then = cmpDate ? curveOn(t, cmpDate) : null, ch = then ? curveChange(then.values, now.values) : {};
    const pts = (v) => TENORS.filter((k) => Number.isFinite(v[k])).map((k) => [k, v[k]]);
    series.push({ key: m, label: `${CURVE_MARKETS[m]} · ${now.date}`, color: PALETTE[j], data: pts(now.values) });
    if (then) series.push({ key: `${m}-c`, label: `${CURVE_MARKETS[m]} · ${then.date}`, color: PALETTE[j], dash: true, data: pts(then.values) });
    const sl = slopes(now.values), sl0 = then ? slopes(then.values) : null;
    const slc = (k) => `${sl[k] == null ? "n/a" : esc(fmt("bp", sl[k]).replace("+", ""))}${sl0 && sl[k] != null && sl0[k] != null ? `<small>Δ ${esc(fmt("bp", sl[k] - sl0[k]))}</small>` : ""}`;
    rows.push(`<tr><th>${esc(CURVE_MARKETS[m])}<small>${esc(now.date)}${then ? ` vs ${esc(then.date)}` : ""}</small></th>${TENORS.map((k) => `<td>${Number.isFinite(now.values[k]) ? `${now.values[k].toFixed(2)}${ch[k] != null ? `<small>${esc(fmt("bp", ch[k]))}</small>` : ""}` : `<span class="muted">—</span>`}</td>`).join("")}<td>${slc("s2s10")}</td><td>${slc("s5s30")}</td><td>${slc("fly2s5s10s")}</td></tr>`);
    notes.push(`${CURVE_MARKETS[m]}: ${t.instrument}; ${srcLink(t.source, t.url)}, retrieved ${esc(when(t.retrieved))}`);
  });
  if (series.length) lineChart(el, { x: "tenor", series, yFmt: (v) => `${v.toFixed(2)}%`, height: 300, note: "Solid = latest available curve, dashed = comparison date (last observation on or before it). Points are published tenors only — no interpolation." }); else el.innerHTML = `<p class="empty">Select at least one market.</p>`;
  tb.innerHTML = `<table class="ctable"><thead><tr><th>Curve (yield %, Δ bp)</th>${TENORS.map((k) => `<th>${k}</th>`).join("")}<th>2s10s</th><th>5s30s</th><th>2s5s10s fly</th></tr></thead><tbody>${rows.join("")}</tbody></table>
    <p class="src">2s10s = 10Y − 2Y; 5s30s = 30Y − 5Y; butterfly = 2×5Y − 2Y − 10Y; all in basis points from the same curve and date; n/a where a tenor is not published. Instruments differ by market (par vs zero-coupon spot vs benchmark bonds), so overlays compare shape, not identical instruments. "Long" is Canada's long-term benchmark (plotted near 25Y). UK, Japan, Switzerland, Australia, New Zealand, Sweden, Norway and Denmark full curves are not yet integrated (10Y monthly yields below).<br>${notes.join("<br>")}</p>`;
}

/* ---- spreads ---- */
function spreads() {
  const el = $("#sp-out"); if (!el) return;
  const [a, b] = S.spread; if (R.fred?.err) { el.innerHTML = unavailable("FRED", R.fred.err); return; }
  const A = fs(a), B = fs(b);
  if (!A || !B) { el.innerHTML = unavailable(`${short(!A ? a : b)} 10Y series`, R.fred?.ok?.errors[!A ? a : b]); return; }
  const s = spreadBp(A, B), l = latest(s); if (!l) { el.innerHTML = `<p class="empty">No overlapping months.</p>`; return; }
  const y1 = onOrBefore(s, `${Number(l[0].slice(0, 4)) - 1}${l[0].slice(4)}`);
  const lastA = latest(A), lastB = latest(B), stale = lastA[0] !== lastB[0];
  el.innerHTML = `<div class="kpis"><div><span>Latest spread</span><b>${esc(fmt("bp", l[1]))}</b><small>${esc(l[0].slice(0, 7))} (monthly avg.)</small></div><div><span>Change vs 12M earlier</span><b>${y1 ? esc(fmt("bp", l[1] - y1[1])) : "—"}</b><small>${y1 ? esc(y1[0].slice(0, 7)) : ""}</small></div><div><span>${esc(short(a))} 10Y</span><b>${esc(fmt("pct2", lastA[1]))}</b><small>${esc(lastA[0].slice(0, 7))}</small></div><div><span>${esc(short(b))} 10Y</span><b>${esc(fmt("pct2", lastB[1]))}</b><small>${esc(lastB[0].slice(0, 7))}</small></div></div>
    ${stale ? `<p class="warn">Latest months differ (${esc(lastA[0].slice(0, 7))} vs ${esc(lastB[0].slice(0, 7))}); the spread uses the latest month both report.</p>` : ""}<div id="sp-chart"></div>
    <p class="src">Instruments: OECD long-term (10Y benchmark) government bond yields, monthly averages, FRED ${srcLink(a, `https://fred.stlouisfed.org/series/${a}`)} and ${srcLink(b, `https://fred.stlouisfed.org/series/${b}`)}. Computed only for months both report (non-synchronous months dropped). A nominal yield spread alone does not determine FX returns.</p>`;
  lineChart($("#sp-chart"), { x: "date", series: [{ key: "sp", label: `${short(a)} − ${short(b)}`, color: PALETTE[1], data: lastYears(s, 20) }], yFmt: (v) => `${v.toFixed(0)} bp`, zero: true, height: 230 });
}

/* ---- 10Y table + chart ---- */
function y10() {
  const el = $("#y10"); if (!el) return; if (R.fred?.err) { el.innerHTML = unavailable("FRED", R.fred.err); return; }
  el.innerHTML = `<table class="ctable"><thead><tr><th></th><th>Market</th><th>10Y yield</th><th>Month</th><th>12M change</th><th>Policy rate (BIS)</th></tr></thead><tbody>${Y10_MARKETS.map((m) => {
    const s = fs(m.key), l = latest(s), y = l ? onOrBefore(s, `${Number(l[0].slice(0, 4)) - 1}${l[0].slice(4)}`) : null;
    const g = G10.find((x) => x.y10 === m.key), sov = EURO_SOVS.find((x) => x.y10 === m.key), pr = R.bis?.ok?.rates[g ? g.bis : sov ? "XM" : ""]?.last;
    const stale = l && (Date.now() - new Date(l[0]).getTime()) / 86400000 > 120;
    return `<tr><td><input type="checkbox" data-y10="${m.key}" ${S.rateSel.includes(m.key) ? "checked" : ""} aria-label="Chart ${esc(m.label)}"></td><th>${esc(m.label)}${sov ? "<small>euro-area sovereign</small>" : ""}</th><td>${l ? `<b>${esc(fmt("pct2", l[1]))}</b>` : `<span class="muted">Data unavailable</span>`}</td><td>${l ? esc(l[0].slice(0, 7)) : "—"}${stale ? ` <span class="warn">stale</span>` : ""}</td><td>${y ? esc(fmt("bp", (l[1] - y[1]) * 100)) : "—"}</td><td>${pr ? `${esc(fmt("pct2", pr[1]))}${sov ? "<small>ECB</small>" : ""}` : "—"}</td></tr>`;
  }).join("")}</tbody></table><p class="src">10Y: OECD MEI long-term government bond yields via FRED (monthly averages; one definition across markets). Policy rate is a different instrument, shown for context.</p>`;
  const series = S.rateSel.map((k, j) => ({ key: k, label: short(k), color: PALETTE[j % 10], data: lastYears(fs(k) || [], 20) }));
  $("#y10-legend").innerHTML = legend(series);
  lineChart($("#y10-chart"), { x: "date", series, yFmt: (v) => `${v.toFixed(1)}%`, zero: true, height: 240 });
}

/* ---- FX ---- */
function fx() {
  const el = $("#fx"); if (!el) return; if (R.fred?.err) { el.innerHTML = unavailable("FRED H.10", R.fred.err); return; }
  const CB = Object.fromEntries(G10.map((g) => [g.ccy, g]));
  const series = (p) => (p.fred ? fs(p.fred) : fs(p.cross[0]) && fs(p.cross[2]) ? cross(fs(p.cross[0]), p.cross[1], fs(p.cross[2])) : null);
  const diff = (p) => { const a = R.bis?.ok?.rates[CB[p.base].bis]?.last, b = R.bis?.ok?.rates[CB[p.quote].bis]?.last; return a && b ? (a[1] - b[1]) * 100 : null; };
  const ydiff = (p) => { const a = fs(CB[p.base].y10), b = fs(CB[p.quote].y10); if (!a || !b) return null; const l = latest(align(a, b)); return l ? { bp: (l[1] - l[2]) * 100, m: l[0].slice(0, 7) } : null; };
  el.innerHTML = `<table class="ctable"><thead><tr><th>Pair</th><th>Latest</th><th>Date</th><th>1M %</th><th>1Y %</th><th>Policy-rate diff.</th><th>10Y yield diff.</th></tr></thead><tbody>${FX.map((p) => {
    const s = series(p), l = latest(s), yd = ydiff(p), pd = diff(p);
    return `<tr class="${S.fx === p.pair ? "sel" : ""}"><th><button class="linkbtn" data-fx="${p.pair}">${p.pair}</button><small>${p.fred ? `${p.quote} per 1 ${p.base} · H.10 ${p.fred}` : `cross: ${p.cross.join(" ")} (derived)`}</small></th>
      <td>${l ? `<b>${esc(fmt("fx", l[1]))}</b>` : `<span class="muted">Data unavailable</span>`}</td><td>${l ? esc(l[0]) : "—"}</td><td>${s ? esc(fmt("pct2", pctChangeDays(s, 30) ?? NaN)) : "—"}</td><td>${s ? esc(fmt("pct2", pctChangeDays(s, 365) ?? NaN)) : "—"}</td>
      <td>${pd != null ? esc(fmt("bp", pd)) : "—"}<small>${p.base} − ${p.quote}</small></td><td>${yd ? `${esc(fmt("bp", yd.bp))}<small>${esc(yd.m)}</small>` : "—"}</td></tr>`;
  }).join("")}</tbody></table>
  <p class="src">FX: Federal Reserve H.10 noon buying rates in New York via FRED (daily, published with a lag — not real-time). EUR/GBP and EUR/JPY are derived from H.10 USD rates on common dates. Differentials are base minus quote: policy rates from BIS, 10Y from OECD monthly averages. Rate differentials are context only — they are not carry returns.</p>`;
  const p = FX.find((x) => x.pair === S.fx) || FX[0], s = series(p);
  lineChart($("#fx-chart"), { x: "date", series: [{ key: p.pair, label: p.pair, color: PALETTE[0], data: lastYears(s || [], 5) }], yFmt: (v) => fmt("fx", v), height: 230, note: `${p.pair}, last 5 years. ${p.fred ? "" : "Derived cross."}` });
}
