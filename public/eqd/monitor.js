// @ts-check
/* Daily Monitor — pre-open volatility review: implied vol levels and ranks, VIX term structure, implied vs realized
 * (volatility risk premium), cross-asset vol, single-name vs index vol, rates used for pricing, rule-based flags,
 * a factual morning note and the day's routine. Data: FRED daily closes (not live, not intraday). */
import { realizedVol } from "./bs.js";
import { $, api, badge, cls, esc, f, lineChart, note, pctRank, sgn, src, store } from "./ui.js";

const IDS = ["VIXCLS", "VXVCLS", "VXNCLS", "RVXCLS", "VXDCLS", "VXEEMCLS", "VXFXICLS", "VXEWZCLS", "VXGDXCLS", "VXXLECLS", "VXSLVCLS", "GVZCLS", "OVXCLS", "EVZCLS", "VXAPLCLS", "VXAZNCLS", "VXGOGCLS", "VXGSCLS", "VXIBMCLS", "SP500", "NASDAQ100", "DJIA", "DGS3MO", "DGS1", "DGS2", "DGS10", "SOFR"];
const GROUP_LABEL = { index: "Equity index implied vol", etf: "Country & sector ETF implied vol", cross: "Cross-asset implied vol", single: "Single-stock implied vol" };
const DAY = 86400000;
let DATA = null;
/** Live FRED via /api/eqd; if that fails or returns little, the daily snapshot committed by the eqd-data workflow. */
export async function loadMarket() {
  return (DATA ||= (async () => {
    let live = null, err = null;
    const within = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`no answer within ${ms / 1000}s`)), ms))]);
    try { live = await within(api(`/api/eqd/fred?ids=${IDS.join(",")}`), 3500); } catch (e) { err = e; } // never keep the page waiting
    if (live && Object.keys(live.series || {}).length >= IDS.length / 2) return { ...live, mode: "live" };
    try { const r = await within(fetch("/eqd/data/market.json", { cache: "no-cache" }), 2000); if (r.ok) { const j = await r.json(); if (Object.keys(j.series || {}).length) return { ...j, mode: "snapshot", liveError: String(err?.message || (live ? "partial response" : "unavailable")) }; } } catch {}
    if (live && Object.keys(live.series || {}).length) return { ...live, mode: "live" };
    return dummyMarket(); // beta: never leave the terminal empty — simulated, clearly labelled

  })().catch((e) => { DATA = null; throw e; }));
}

const DUMMY_LABEL = { VIXCLS: "Cboe VIX — S&P 500 30-day implied vol", VXVCLS: "Cboe VIX3M — S&P 500 3-month implied vol", VXNCLS: "Cboe Nasdaq-100 volatility (VXN)", RVXCLS: "Cboe Russell 2000 volatility (RVX)", VXDCLS: "Cboe DJIA volatility (VXD)", VXEEMCLS: "Cboe Emerging Markets ETF volatility (VXEEM)", VXFXICLS: "Cboe China ETF volatility (VXFXI)", VXEWZCLS: "Cboe Brazil ETF volatility (VXEWZ)", VXGDXCLS: "Cboe Gold Miners ETF volatility (VXGDX)", VXXLECLS: "Cboe Energy Sector ETF volatility (VXXLE)", VXSLVCLS: "Cboe Silver ETF volatility (VXSLV)", GVZCLS: "Cboe Gold ETF volatility (GVZ)", OVXCLS: "Cboe Crude Oil ETF volatility (OVX)", EVZCLS: "Cboe EuroCurrency ETF volatility (EVZ)", VXAPLCLS: "Cboe Apple volatility (VXAPL)", VXAZNCLS: "Cboe Amazon volatility (VXAZN)", VXGOGCLS: "Cboe Google volatility (VXGOG)", VXGSCLS: "Cboe Goldman Sachs volatility (VXGS)", VXIBMCLS: "Cboe IBM volatility (VXIBM)", SP500: "S&P 500 index (close)", NASDAQ100: "Nasdaq-100 index (close)", DJIA: "Dow Jones Industrial Average (close)", DGS3MO: "US Treasury 3-month (CMT, %)", DGS1: "US Treasury 1-year (CMT, %)", DGS2: "US Treasury 2-year (CMT, %)", DGS10: "US Treasury 10-year (CMT, %)", SOFR: "SOFR (%)" };
const DUMMY_GROUP = (id) => (["SP500", "NASDAQ100", "DJIA"].includes(id) ? "underlying" : /^DGS|SOFR/.test(id) ? "rate" : ["VIXCLS", "VXVCLS", "VXNCLS", "RVXCLS", "VXDCLS"].includes(id) ? "index" : ["GVZCLS", "OVXCLS", "EVZCLS"].includes(id) ? "cross" : /^VX(APL|AZN|GOG|GS|IBM)/.test(id) ? "single" : "etf");
/** Beta dummy market: deterministic simulated history (stochastic-vol index paths, vol indices tied to that vol, flat-ish rates).
 * Shapes are realistic; numbers are NOT market data. Exported for tests. */
export function dummyMarket(seed = 11) {
  let a = seed >>> 0; const u = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const g = () => Math.sqrt(-2 * Math.log(u() || 1e-12)) * Math.cos(2 * Math.PI * u());
  const dates = []; for (let t = Date.parse("2018-01-02"), end = Date.now() - DAY; t <= end; t += DAY) { const d = new Date(t).getUTCDay(); if (d && d < 6) dates.push(new Date(t).toISOString().slice(0, 10)); }
  const n = dates.length, sig = new Float64Array(n), ret = new Float64Array(n); let s = 0.16;
  for (let i = 0; i < n; i++) { s = Math.max(0.07, s + 0.04 * (0.16 - s) + 0.012 * g() + (u() < 0.004 ? 0.12 * u() : 0)); sig[i] = s; ret[i] = 0.00035 + (s / Math.sqrt(252)) * g(); }
  const path = (beta, idio, last) => { const lv = []; let x = 0; for (let i = 0; i < n; i++) { x += beta * ret[i] + (sig[i] / Math.sqrt(252)) * idio * g(); lv.push(x); } const k = Math.log(last) - lv[n - 1]; return lv.map((v, i) => [dates[i], +Math.exp(v + k).toFixed(2)]); };
  const volIdx = (mult, add, noise, lo = 8) => { let e = 0; return Array.from(sig, (v, i) => { e = 0.8 * e + noise * g(); return [dates[i], +Math.max(lo, 100 * v * mult + add + e).toFixed(2)]; }); };
  const rate = (start, end, noise) => { let e = 0; return dates.map((d, i) => { e = 0.97 * e + noise * g(); return [d, +Math.max(0.01, start + ((end - start) * i) / (n - 1) + e).toFixed(2)]; }); };
  const series = {
    SP500: path(1, 0, 5960), NASDAQ100: path(1.25, 0.45, 20850), DJIA: path(0.85, 0.35, 44250),
    VIXCLS: volIdx(1.08, 0.5, 0.7, 9), VXVCLS: volIdx(0.75, 6.5, 0.4, 11), VXNCLS: volIdx(1.25, 1, 0.8), RVXCLS: volIdx(1.15, 3.5, 0.9), VXDCLS: volIdx(1.0, 0.8, 0.7),
    VXEEMCLS: volIdx(0.8, 6, 1.1), VXFXICLS: volIdx(0.9, 12, 1.6), VXEWZCLS: volIdx(0.9, 15, 1.6), VXGDXCLS: volIdx(0.7, 22, 1.8), VXXLECLS: volIdx(0.9, 11, 1.5), VXSLVCLS: volIdx(0.6, 18, 1.8),
    GVZCLS: volIdx(0.4, 9, 0.8), OVXCLS: volIdx(0.8, 18, 2), EVZCLS: volIdx(0.25, 3.5, 0.4, 4),
    VXAPLCLS: volIdx(1.1, 8, 1.4), VXAZNCLS: volIdx(1.2, 12, 1.6), VXGOGCLS: volIdx(1.1, 10, 1.5), VXGSCLS: volIdx(1.0, 9, 1.4), VXIBMCLS: volIdx(0.9, 7, 1.3),
    DGS3MO: rate(1.4, 4.1, 0.03), DGS1: rate(1.7, 3.95, 0.03), DGS2: rate(1.9, 3.75, 0.035), DGS10: rate(2.4, 4.3, 0.035), SOFR: rate(1.5, 4.05, 0.02),
  };
  return { mode: "dummy", source: "BETA DUMMY DATA — simulated in the browser, not market data", errors: {}, series: Object.fromEntries(Object.entries(series).map(([id, data]) => [id, { label: DUMMY_LABEL[id], group: DUMMY_GROUP(id), data, url: "" }])) };
}
/** Summary statistics for one daily series. */
export function stats(data, asOf) {
  if (!data?.length) return null; const n = data.length, last = data[n - 1], yr = data.filter((p) => Date.parse(p[0]) > Date.parse(last[0]) - 365 * DAY).map((p) => p[1]);
  const at = (k) => (n - 1 - k >= 0 ? data[n - 1 - k][1] : null), mean = yr.reduce((a, b) => a + b, 0) / yr.length, sd = Math.sqrt(yr.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, yr.length - 1));
  return { last: last[1], date: last[0], d1: at(1) != null ? last[1] - at(1) : null, d5: at(5) != null ? last[1] - at(5) : null, d21: at(21) != null ? last[1] - at(21) : null, pct: pctRank(yr, last[1]), z: sd ? (last[1] - mean) / sd : null, lo: Math.min(...yr), hi: Math.max(...yr), stale: asOf ? (Date.parse(asOf) - Date.parse(last[0])) / DAY > 7 : false };
}
/** Realized-vol series (annualized %, close-to-close, √252) keyed by date. */
export function rvSeries(px, win = 21) { const out = []; for (let i = win + 1; i <= px.length; i++) { const v = realizedVol(px, win, i); if (v != null) out.push([px[i - 1][0], v * 100]); } return out; }
const join = (a, b, fn) => { const m = new Map(b); return a.filter((p) => m.has(p[0])).map((p) => [p[0], fn(p[1], m.get(p[0]))]); };
const since = (d, years) => d.filter((p) => Date.parse(p[0]) >= Date.now() - years * 365 * DAY);

export async function mount(root) {
  root.innerHTML = `<section class="card"><header><h2>Daily Monitor</h2><span>${badge("FRED daily closes", "obs")}</span></header><p class="loading">Loading volatility, index and rate data…</p></section>`;
  let J; try { J = await loadMarket(); } catch (e) { root.innerHTML = `<section class="card"><h2>Daily Monitor</h2><p class="warn">Market data unavailable: ${esc(String(/** @type {any} */ (e).message || e))}. The Vol Surface, Pricing Lab, Variance and Book workspaces work without it.</p></section>`; return; }
  const s = J.series, asOf = s.VIXCLS?.data.at(-1)?.[0] || s.SP500?.data.at(-1)?.[0];
  const st = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, stats(v.data, asOf)]));
  const rvSpx = s.SP500 ? rvSeries(s.SP500.data) : [], rvNdx = s.NASDAQ100 ? rvSeries(s.NASDAQ100.data) : [], rvDji = s.DJIA ? rvSeries(s.DJIA.data) : [];
  const rv = (x) => x.at(-1)?.[1] ?? null, vix = st.VIXCLS?.last, v3m = st.VXVCLS?.last, term = vix && v3m ? vix / v3m : null;
  const vrp = vix != null && rv(rvSpx) != null ? vix - rv(rvSpx) : null, vrpN = st.VXNCLS && rv(rvNdx) != null ? st.VXNCLS.last - rv(rvNdx) : null, vrpD = st.VXDCLS && rv(rvDji) != null ? st.VXDCLS.last - rv(rvDji) : null;
  const termHist = s.VIXCLS && s.VXVCLS ? join(s.VIXCLS.data, s.VXVCLS.data, (a, b) => a / b) : [], vrpHist = s.VIXCLS ? join(s.VIXCLS.data, rvSpx, (a, b) => a - b) : [];
  const termPct = termHist.length && term != null ? pctRank(since(termHist, 1).map((p) => p[1]), term) : null, vrpPct = vrpHist.length && vrp != null ? pctRank(since(vrpHist, 1).map((p) => p[1]), vrp) : null;
  // rule-based flags — thresholds are stated so they can be challenged
  const flags = [];
  if (term != null) flags.push(term >= 1 ? ["hi", "Term", `VIX term structure inverted: VIX/VIX3M = ${f(term, 3)} (≥ 1). Front-end stress; short-dated hedges are expensive relative to 3-month.`] : term > 0.95 ? ["md", "Term", `VIX term structure flat: VIX/VIX3M = ${f(term, 3)} (0.95–1).`] : ["lo", "Term", `VIX term structure in contango: VIX/VIX3M = ${f(term, 3)}.`]);
  if (vrp != null) flags.push(vrp < 0 ? ["hi", "VRP", `S&P 500 implied below realized: VIX − 21d realized = ${sgn(vrp, 1)} pts. Options are cheap to realized; selling vol carries little cushion.`] : vrp > 6 ? ["md", "VRP", `Wide risk premium: VIX − 21d realized = ${sgn(vrp, 1)} pts (${Math.round((vrpPct ?? 0) * 100)}th pct, 1y).`] : ["lo", "VRP", `VIX − 21d realized = ${sgn(vrp, 1)} pts.`]);
  for (const [id, x] of Object.entries(st)) { if (!x || x.stale || !GROUP_LABEL[s[id]?.group]) continue; if (x.pct >= 0.9) flags.push(["md", "Rank", `${esc(s[id].label)} at ${f(x.last, 1)} — ${Math.round(x.pct * 100)}th percentile of the past year.`]); if (x.d1 != null && Math.abs(x.d1) >= Math.max(2, 0.12 * (x.last - x.d1))) flags.push(["hi", "Move", `${esc(s[id].label)} moved ${sgn(x.d1, 1)} pts on the day.`]); }
  const book = store("simba.eqd.book") || { notes: [] }, near = (book.notes || []).filter((n) => n.lastPerf != null && n.kiBarrier != null && n.lastPerf - n.kiBarrier < 0.1);
  for (const n of near) flags.push(["hi", "Book", `${esc(n.name)}: worst performance ${f(n.lastPerf * 100, 1)}% is within 10 pts of the ${f(n.kiBarrier * 100, 0)}% barrier.`]);
  const r1 = st.DGS1?.last, r3m = st.DGS3MO?.last;
  const noteTxt = [`Equity vol — ${asOf}`, vix != null ? `VIX ${f(vix, 2)} (${sgn(st.VIXCLS.d1, 2)} d/d, ${Math.round((st.VIXCLS.pct ?? 0) * 100)}th pct 1y); VIX3M ${f(v3m, 2)}; VIX/VIX3M ${f(term, 3)} (${term >= 1 ? "inverted" : "contango"}).` : "", vrp != null ? `S&P 500 21d realized ${f(rv(rvSpx), 1)} → implied minus realized ${sgn(vrp, 1)} pts.` : "", st.VXNCLS ? `VXN ${f(st.VXNCLS.last, 1)}, RVX ${f(st.RVXCLS?.last, 1)}; VXN − VIX spread ${sgn(st.VXNCLS.last - (vix ?? 0), 1)}.` : "", `Cross-asset: GVZ ${f(st.GVZCLS?.last, 1)}, OVX ${f(st.OVXCLS?.last, 1)}${st.EVZCLS && !st.EVZCLS.stale ? `, EVZ ${f(st.EVZCLS.last, 1)}` : ""}.`, r1 != null ? `UST 3m ${f(r3m, 2)}%, 1y ${f(r1, 2)}%, 2y ${f(st.DGS2?.last, 2)}%, 10y ${f(st.DGS10?.last, 2)}%.` : "", J.mode === "dummy" ? "BETA DUMMY DATA — simulated numbers, not market data." : "Source: FRED daily closes; not intraday."].filter(Boolean).join("\n");
  const row = (id) => { const x = st[id], m = s[id]; if (!x) return ""; const pos = x.hi > x.lo ? (x.last - x.lo) / (x.hi - x.lo) : 0.5; return `<tr><td>${esc(m.label)}${x.stale ? ` ${badge("stale", "warn")}` : ""}</td><td>${f(x.last, 2)}</td><td class="${cls(x.d1)}">${sgn(x.d1, 2)}</td><td class="${cls(x.d5)}">${sgn(x.d5, 2)}</td><td class="${cls(x.d21)}">${sgn(x.d21, 2)}</td><td>${x.pct != null ? Math.round(x.pct * 100) + "%" : "—"}</td><td>${f(x.z, 2)}</td><td><div class="bar" title="1y range ${f(x.lo, 1)}–${f(x.hi, 1)}"><i style="left:calc(${(pos * 100).toFixed(1)}% - 1px)"></i></div></td><td>${f(x.lo, 1)}–${f(x.hi, 1)}</td><td class="muted">${x.date}</td></tr>`; };
  const groups = Object.keys(GROUP_LABEL).map((g) => [g, IDS.filter((id) => s[id]?.group === g)]).filter(([, a]) => a.length);
  const ssRatio = ["VXAPLCLS", "VXAZNCLS", "VXGOGCLS", "VXGSCLS", "VXIBMCLS"].filter((id) => st[id] && !st[id].stale && vix);
  root.innerHTML = `
  <section class="card"><header><h2>Daily Monitor <span class="muted" style="font-weight:400">· as of ${esc(asOf)} close</span></h2><span>${J.mode === "dummy" ? `<b class="warn">BETA · DUMMY DATA (simulated, not market data)</b>` : ""} ${J.mode === "dummy" ? "" : badge(J.mode === "snapshot" ? `FRED snapshot ${esc(String(J.snapshot).slice(0, 16).replace("T", " "))} UTC` : "FRED daily closes · live", "obs")} ${Object.keys(J.errors || {}).length ? badge(`${Object.keys(J.errors).length} series unavailable`, "warn") : ""}</span></header>
    <div class="tiles">
      <div class="tile"><div class="k">VIX (30d)</div><div class="v">${f(vix, 2)}</div><div class="s"><span class="${cls(st.VIXCLS?.d1)}">${sgn(st.VIXCLS?.d1, 2)}</span> · ${Math.round((st.VIXCLS?.pct ?? 0) * 100)}th pct 1y</div></div>
      <div class="tile"><div class="k">VIX / VIX3M</div><div class="v ${term >= 1 ? "dn" : ""}">${f(term, 3)}</div><div class="s">${term == null ? "—" : term >= 1 ? "Inverted (backwardation)" : "Contango"} · ${termPct != null ? Math.round(termPct * 100) + "th pct" : ""}</div></div>
      <div class="tile"><div class="k">S&P 500 realized 21d</div><div class="v">${f(rv(rvSpx), 1)}</div><div class="s">63d ${f(s.SP500 ? (realizedVol(s.SP500.data, 63) ?? NaN) * 100 : null, 1)} · close-to-close</div></div>
      <div class="tile"><div class="k">VIX − realized (VRP)</div><div class="v ${cls(vrp)}">${sgn(vrp, 1)}</div><div class="s">${vrpPct != null ? Math.round(vrpPct * 100) + "th pct 1y" : ""} · NDX ${sgn(vrpN, 1)} · DJIA ${sgn(vrpD, 1)}</div></div>
      <div class="tile"><div class="k">VXN − VIX</div><div class="v">${st.VXNCLS && vix ? sgn(st.VXNCLS.last - vix, 1) : "—"}</div><div class="s">RVX − VIX ${st.RVXCLS && vix ? sgn(st.RVXCLS.last - vix, 1) : "—"}</div></div>
      <div class="tile"><div class="k">Pricing rate (UST 1y)</div><div class="v">${f(r1, 2)}%</div><div class="s">3m ${f(r3m, 2)}% · SOFR ${f(st.SOFR?.last, 2)}%</div></div>
    </div>
    ${note("Implied vol is the market's price for future movement; realized is what the index actually did. The difference (VRP) is the premium option sellers earn on average — and lose when realized jumps. Ranks use the trailing 252 observations.")}
  </section>
  <section class="card"><header><h2>Flags</h2><span>${badge("rule-based", "loc")}</span></header>
    ${flags.map(([lvl, k, t]) => `<div class="sig ${lvl}"><b>${k}</b><span>${t}</span></div>`).join("") || `<p class="muted">No flags.</p>`}
    ${note("Rules: term inverted ≥ 1.00, flat 0.95–1.00; VRP < 0 or > 6 pts; any vol index ≥ 90th 1y percentile; one-day move ≥ max(2 pts, 12%); positions in your Book within 10 pts of a knock-in barrier.")}
  </section>
  <div class="grid2">
    <section class="card"><h2>VIX term structure</h2><div id="ch1"></div><div id="ch1b"></div></section>
    <section class="card"><h2>Implied vs realized — S&P 500</h2><div id="ch2"></div><div id="ch2b"></div></section>
  </div>
  <section class="card"><header><h2>Implied volatility board</h2></header><div class="tscroll"><table class="t"><thead><tr><th>Index</th><th>Last</th><th>1d</th><th>5d</th><th>21d</th><th>1y pct</th><th>1y z</th><th>1y range</th><th></th><th>Date</th></tr></thead>
    <tbody>${groups.map(([g, ids]) => `<tr><td colspan="10" style="color:var(--acc);font-weight:700;padding-top:12px">${GROUP_LABEL[g]}</td></tr>${ids.map(row).join("")}`).join("")}</tbody></table></div>
    ${ssRatio.length ? `<h3>Single-stock vs index vol</h3><p class="note">${ssRatio.map((id) => `${esc(s[id].label.replace(/^Cboe /, "").replace(/ volatility.*/, ""))} ${f(st[id].last / vix, 2)}× VIX`).join(" · ")}. Single-name vol well above index vol means stocks are expected to move more than the index — i.e. low implied diversification (a rough, not rigorous, correlation read).</p>` : ""}
    ${Object.keys(J.errors || {}).length ? `<p class="note warn">Unavailable: ${Object.entries(J.errors).map(([k, v]) => `${k} (${esc(v)})`).join("; ")}</p>` : ""}
    ${src(`${esc(J.source)}. “stale” = last observation more than 7 days before the latest VIX date (some Cboe indices have been discontinued).`)}
  </section>
  <div class="grid2">
    <section class="card"><header><h2>Morning note</h2><button id="copy">Copy</button></header><textarea id="mn" rows="8" readonly>${esc(noteTxt)}</textarea>${note("Generated from the numbers above only — no news, no opinions. Edit before sending.")}</section>
    <section class="card"><h2>Today</h2><div class="routine">
      <a data-go="" href="#">Pre-open review<small>Vol levels, term structure, implied vs realized, cross-asset, rates (this page)</small></a>
      <a data-go="surface" href="#">Surfaces & skew<small>Load a chain: forwards, carry, ATM term structure, risk reversals, var strikes</small></a>
      <a data-go="pricing" href="#">Price requests<small>Indicative coupons and participation; base / up / stressed outcomes</small></a>
      <a data-go="requests" href="#">Log requests<small>Side, size, tenor, quote, validity, outcome, follow-ups</small></a>
      <a data-go="book" href="#">Risk review<small>Greeks, spot × vol grid, distance to barriers and call dates</small></a>
      <a data-go="variance" href="#">Vol trades<small>Variance / vol swap strikes, realized variance and P&L</small></a>
    </div>${note("Routine adapted from a sales & trading course outline (equity derivatives desk day). Times are guidance only.")}</section>
  </div>`;
  lineChart($("#ch1", root), [{ name: "VIX", data: since(s.VIXCLS?.data || [], 2) }, { name: "VIX3M", data: since(s.VXVCLS?.data || [], 2) }], { yfmt: (v) => f(v, 0) });
  lineChart($("#ch1b", root), [{ name: "VIX / VIX3M", data: since(termHist, 2), color: "#7B1FA2" }], { ref: [1], h: 150, yfmt: (v) => f(v, 2) });
  lineChart($("#ch2", root), [{ name: "VIX", data: since(s.VIXCLS?.data || [], 2) }, { name: "S&P 500 realized 21d", data: since(rvSpx, 2), color: "#2E7D32" }], { yfmt: (v) => f(v, 0) });
  lineChart($("#ch2b", root), [{ name: "VIX − realized 21d", data: since(vrpHist, 2), color: "#C2185B" }], { ref: [0], h: 150, yfmt: (v) => f(v, 0) });
  $("#copy", root).addEventListener("click", () => { navigator.clipboard?.writeText(noteTxt); $("#copy", root).textContent = "Copied"; });
}

/** Latest market levels from FRED used to pre-fill the other workspaces (null where unavailable). */
export async function snapshot() {
  const J = await loadMarket(), s = J.series || {}, L = (id) => s[id]?.data.at(-1)?.[1] ?? null;
  return { asOf: s.VIXCLS?.data.at(-1)?.[0] || s.SP500?.data.at(-1)?.[0] || null, spx: L("SP500"), ndx: L("NASDAQ100"), dji: L("DJIA"), vix: L("VIXCLS"), v3m: L("VXVCLS"), vxn: L("VXNCLS"), rvx: L("RVXCLS"), vxd: L("VXDCLS"), r3m: L("DGS3MO"), r1: L("DGS1"), r2: L("DGS2"), series: s };
}
/** Realized-vol cone: for each window (trading days) the distribution of rolling realized vol over `years`, plus the current value. */
export function cone(px, wins = [10, 21, 42, 63, 126, 252], years = 5) {
  const start = Math.max(0, px.length - Math.round(252 * years));
  return wins.map((w) => { const xs = []; for (let i = Math.max(start, w + 1); i <= px.length; i++) { const v = realizedVol(px, w, i); if (v != null) xs.push(v * 100); } const cur = xs.at(-1) ?? null; xs.sort((a, b) => a - b); const q = (p) => (xs.length ? xs[Math.min(xs.length - 1, Math.floor(p * xs.length))] : null); return { w, min: xs[0] ?? null, p25: q(0.25), p50: q(0.5), p75: q(0.75), max: xs.at(-1) ?? null, cur, n: xs.length }; });
}
