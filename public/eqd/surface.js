// @ts-check
/* Vol Surface & Skew — analyse an option chain the user loads (CSV pasted or opened from disk, processed in the
 * browser only). No chain is fetched from the internet: free redistribution terms for option quotes are not confirmed. */
import { analyzeChain, parseChain, smileAt, syntheticChain } from "./chain.js";
import { $, S, badge, esc, f, lineChart, note, src, store, vp } from "./ui.js";

const MONEY = [0.8, 0.9, 0.95, 1, 1.05, 1.1, 1.2];
/** Vol at a tenor (days) and moneyness (K/S) from an analysed surface: linear in total variance across expiries. */
export function surfaceVol(surf, days, mny = 1) {
  if (!surf?.length) return null; const pts = surf.map((e) => { const v = smileAt(e.smile.map((p) => [p[0], p[1]]), Math.log((mny * (S.spot || e.F)) / e.F)) ?? e.atm; return v == null ? null : [e.days, v * v * e.T, e.T]; }).filter(Boolean);
  if (!pts.length) return null; const T = days / 365;
  if (days <= pts[0][0]) return Math.sqrt(pts[0][1] / pts[0][2]); if (days >= pts[pts.length - 1][0]) { const l = pts[pts.length - 1]; return Math.sqrt(l[1] / l[2]); }
  for (let i = 1; i < pts.length; i++) if (days <= pts[i][0]) { const [d0, w0] = pts[i - 1], [d1, w1] = pts[i], w = w0 + ((w1 - w0) * (days - d0)) / (d1 - d0); return Math.sqrt(Math.max(w, 1e-8) / T); }
  return null;
}
const IDXV = { SP500: ["S&P 500", [["VIXCLS", "VIX", 21], ["VXVCLS", "VIX3M", 63]]], NASDAQ100: ["Nasdaq-100", [["VXNCLS", "VXN", 21]]], DJIA: ["Dow Jones Industrial Average", [["VXDCLS", "VXD", 21]]] };
/** Real-data panel (FRED): realized-vol cone by window with the matching Cboe implied vols plotted against it. */
async function marketPanel(el, idx = "SP500") {
  let m, J; try { m = await import("./monitor.js"); J = await m.loadMarket(); } catch (e) { el.innerHTML = `<h2>Market volatility</h2><p class="warn">FRED data unavailable: ${esc(String(/** @type {any} */ (e).message || e))}</p>`; return; }
  const s = J.series, px = s[idx]?.data; if (!px) { el.innerHTML = `<h2>Market volatility</h2><p class="warn">${esc(idx)} not available.</p>`; return; }
  const C = m.cone(px), imp = IDXV[idx][1].map(([id, l, w]) => [l, w, s[id]?.data.at(-1)?.[1] ?? null]).filter((x) => x[2] != null), last = px.at(-1);
  el.innerHTML = `<header><h2>Market volatility — ${esc(IDXV[idx][0])}</h2><span><select id="cidx" aria-label="Index">${Object.entries(IDXV).map(([k, [l]]) => `<option value="${k}" ${k === idx ? "selected" : ""}>${l}</option>`).join("")}</select> ${badge(`FRED close ${esc(last[0])}`, "obs")}</span></header>
    <p class="note">Index close ${f(last[1], 2)}. Realized-volatility cone: for each window, the range of rolling close-to-close realized vol over the last five years, with today's value and the Cboe implied vol for the matching horizon (${imp.map(([l, w, v]) => `${l} ${f(v, 2)} ≈ ${w} trading days`).join(", ") || "no implied index"}).</p>
    <div class="grid2" style="grid-template-columns:minmax(0,3fr) minmax(0,2fr)"><div class="tscroll"><table class="t"><thead><tr><th>Window</th><th>Min</th><th>25th</th><th>Median</th><th>75th</th><th>Max</th><th>Current</th><th>Pctile now</th></tr></thead><tbody>${C.map((c) => { const pos = c.max > c.min ? (c.cur - c.min) / (c.max - c.min) : null; return `<tr><td>${c.w}d</td><td>${f(c.min, 1)}</td><td>${f(c.p25, 1)}</td><td>${f(c.p50, 1)}</td><td>${f(c.p75, 1)}</td><td>${f(c.max, 1)}</td><td><b>${f(c.cur, 1)}</b></td><td>${pos == null ? "—" : `<div class="bar"><i style="left:calc(${(pos * 100).toFixed(0)}% - 1px)"></i></div>`}</td></tr>`; }).join("")}
      ${imp.map(([l, w, v]) => { const c = C.find((x) => x.w === w); return `<tr><td>${l} (implied)</td><td colspan="5" class="muted" style="text-align:left;white-space:normal">vs ${w}d realized median ${f(c?.p50, 1)} → ${v != null && c?.p50 != null ? `implied is ${f(v - c.p50, 1)} pts ${v >= c.p50 ? "above" : "below"} the typical realized` : ""}</td><td><b>${f(v, 1)}</b></td><td></td></tr>`; }).join("")}</tbody></table></div><div id="conech"></div></div>
    ${src("FRED (index closes © S&P Dow Jones Indices / Nasdaq; Cboe volatility indices © Cboe, reprinted by FRED). Daily closes, not intraday. Strike-level skew needs an option chain — load one below.")}`;
  lineChart($("#conech", el), [{ name: "Max", data: C.map((c) => [c.w, c.max]), color: "#9AA2AC", dash: true }, { name: "75th", data: C.map((c) => [c.w, c.p75]), color: "#7AA7DA" }, { name: "Median", data: C.map((c) => [c.w, c.p50]), color: "#1565C0" }, { name: "25th", data: C.map((c) => [c.w, c.p25]), color: "#7AA7DA" }, { name: "Min", data: C.map((c) => [c.w, c.min]), color: "#9AA2AC", dash: true }, { name: "Current realized", data: C.map((c) => [c.w, c.cur]), color: "#C2185B", dots: true }, ...(imp.length ? [{ name: "Cboe implied", data: imp.map(([, w, v]) => [w, v]), color: "#EF6C00", dots: true, w: 0.01 }] : [])], { xfmt: (x) => f(x, 0) + "d", yfmt: (v) => f(v, 0), h: 230, xlab: "window" });
  /** @type {HTMLSelectElement} */ ($("#cidx", el)).onchange = (e) => marketPanel(el, /** @type {HTMLSelectElement} */ (e.target).value);
}
export async function mount(root) {
  const saved = store("simba.eqd.surface.inputs") || {}, today = new Date().toISOString().slice(0, 10);
  let rate = saved.rate ?? 4;
  try { const m = await import("./monitor.js"); const J = await m.loadMarket(); const r = J.series?.DGS1?.data.at(-1)?.[1]; if (r != null && saved.rate == null) rate = r; } catch {}
  root.innerHTML = `<section class="card" id="mkt"><p class="loading">Loading market volatility…</p></section><section class="card"><header><h2>Vol Surface & Skew — option chain</h2><span>${badge("your chain · in-browser", "loc")}</span></header>
    <div class="form">
      <label>Underlying<input id="und" value="${esc(saved.und || "")}" placeholder="e.g. SPX"></label>
      <label>Spot<input id="spot" type="number" step="any" value="${saved.spot ?? ""}"></label>
      <label>Valuation date<input id="vd" type="date" value="${saved.vd || today}"></label>
      <label>Fallback rate (% cc)<input id="rate" type="number" step="0.01" value="${f(rate, 2).replace(/,/g, "")}"></label>
    </div>
    <div class="row"><input type="file" id="file" accept=".csv,.txt,text/csv"><button id="demo">Load simulated example</button><button class="pri" id="run">Analyse chain</button></div>
    <textarea id="csv" rows="6" placeholder="expiry,strike,type,bid,ask   (long)   or   expiry,strike,call_bid,call_ask,put_bid,put_ask   (wide)">${esc(saved.csv || "")}</textarea>
    ${note("Paste or open an option chain exported from a source you are licensed to use (e.g. your broker or a terminal on your machine). It stays in this browser tab — it is never uploaded or stored on the server. Mids use (bid+ask)/2; quotes with no bid or crossed markets are skipped.")}
    <div id="out"></div></section>`;
  marketPanel($("#mkt", root));
  const val = (id) => /** @type {HTMLInputElement} */ ($(`#${id}`, root)).value;
  $("#file", root).addEventListener("change", async (e) => { const fl = /** @type {HTMLInputElement} */ (e.target).files?.[0]; if (fl) { /** @type {HTMLTextAreaElement} */ ($("#csv", root)).value = await fl.text(); } });
  let MK = null; try { MK = await (await import("./monitor.js")).snapshot(); } catch {}
  /** Simulated chain: an SVI-like smile around the latest S&P 500 close and VIX level (FRED) — shape only, not quotes. */
  const demo = () => { const S0 = MK?.spx ?? 100, base = Math.max(0.08, ((MK?.vix ?? 15) - 1) / 100); /** @type {HTMLInputElement} */ ($("#spot", root)).value = String(+S0.toFixed(2)); /** @type {HTMLInputElement} */ ($("#und", root)).value = "SPX (SIMULATED)"; /** @type {HTMLTextAreaElement} */ ($("#csv", root)).value = syntheticChain(S0, val("vd") || today, (MK?.r1 ?? 4) / 100, 0.013, base); run(); };
  $("#demo", root).addEventListener("click", demo);
  $("#run", root).addEventListener("click", run);
  if (S.surface) render(S.surface, S.chainName, []); else if (saved.csv && saved.spot) run(); else demo();
  function run() {
    const out = $("#out", root), spot = Number(val("spot")), r = Number(val("rate")) / 100, vd = val("vd"), csv = val("csv"), und = val("und") || "Underlying";
    if (!(spot > 0)) { out.innerHTML = `<p class="warn">Enter the spot (underlying price at the time of the quotes).</p>`; return; }
    try {
      const { quotes, warnings } = parseChain(csv), surf = analyzeChain(quotes, spot, r, vd);
      if (!surf.length) throw new Error("No expiries after the valuation date");
      S.surface = surf; S.spot = spot; S.chainName = und;
      store("simba.eqd.surface.inputs", { und, spot, vd, rate: r * 100, csv: csv.length < 400000 ? csv : "" });
      render(surf, und, warnings);
    } catch (e) { out.innerHTML = `<p class="warn">${esc(String(/** @type {any} */ (e).message || e))}</p>`; }
  }
  function render(surf, und, warnings) {
    const out = $("#out", root), syn = /synthetic|simulated/i.test(und);
    out.innerHTML = `${syn ? `<p class="warn">Simulated chain — option prices generated by a model around the latest S&P 500 close and VIX level, to show the analytics. Not market quotes. Load your own chain above for real skew.</p>` : ""}${warnings.map((w) => `<p class="note warn">${esc(w)}</p>`).join("")}
      <h3>Term structure — ${esc(und)}</h3><div class="tscroll"><table class="t"><thead><tr><th>Expiry</th><th>Days</th><th>Forward</th><th>Impl. rate</th><th title="dividend yield + borrow implied by put–call parity">Impl. carry</th><th>ATM vol</th><th>25Δ RR</th><th>25Δ BF</th><th>90–110 skew</th><th>Var strike</th><th>Var − ATM</th><th>Fwd vol</th><th>Checks</th><th>Pts</th><th>Med. spread</th></tr></thead><tbody>
      ${surf.map((e) => `<tr><td>${e.exp}</td><td>${e.days}</td><td>${f(e.F, 2)}</td><td>${f(e.rImp * 100, 2)}%</td><td>${f(e.carry * 100, 2)}%</td><td>${vp(e.atm)}</td><td>${vp(e.rr25)}</td><td>${vp(e.bf25)}</td><td>${vp(e.skew90110)}</td><td>${vp(e.varK)}</td><td>${e.varK != null && e.atm != null ? vp(e.varK - e.atm) : "—"}</td><td>${vp(e.fwdVol)}</td><td>${[e.arb ? `<span class="warn" title="call prices not decreasing/convex in strike">${e.arb} strike arb</span>` : "", e.calArb ? `<span class="warn" title="ATM total variance falls vs the previous expiry">calendar</span>` : "", e.parity !== "regression" ? `<span class="muted" title="${e.parity}">parity@rate</span>` : ""].filter(Boolean).join(" ") || "ok"}</td><td>${e.n}</td><td>${e.spreadMed != null ? f(e.spreadMed * 100, 1) + "%" : "—"}</td></tr>`).join("")}</tbody></table></div>
      ${note("Vols in points. Forward and discount factor are regressed from C − P across the 8 strikes nearest spot; implied carry = implied rate − ln(F/S)/T (dividends + stock borrow). 25Δ RR = vol(25Δ call) − vol(25Δ put); BF = average of the two minus ATM. Var strike = static replication over listed OTM options (Cboe VIX method) — with negative skew it sits above ATM. Fwd vol = √((σ₂²T₂ − σ₁²T₁)/(T₂ − T₁)).")}
      <h3>Vol grid (% of spot)</h3><div class="tscroll"><table class="t"><thead><tr><th>Expiry</th>${MONEY.map((m) => `<th>${Math.round(m * 100)}%</th>`).join("")}</tr></thead><tbody>${surf.map((e) => `<tr><td>${e.exp}</td>${MONEY.map((m) => { const v = smileAt(e.smile.map((p) => [p[0], p[1]]), Math.log((m * S.spot) / e.F)); const d = v != null && e.atm != null ? v - e.atm : null; return `<td style="${d == null ? "" : `background:rgba(${d > 0 ? "239,68,68" : "56,189,248"},${Math.min(0.5, Math.abs(d) * 6)})`}">${vp(v)}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="note">Shading = difference from that expiry's ATM vol (red richer, blue cheaper). Blank = outside the quoted strikes (no extrapolation).</p>
      <div class="grid2"><div><h3>Smiles</h3><div id="sm"></div></div><div><h3>ATM, var strike and skew by tenor</h3><div id="ts"></div><div id="rr"></div></div></div>
      <div class="row"><button id="csvout">Download metrics CSV</button><a data-go="pricing" href="#">Use this surface in the Pricing Lab →</a></div>`;
    const pick = surf.length > 6 ? surf.filter((_, i) => i % Math.ceil(surf.length / 6) === 0) : surf;
    lineChart($("#sm", out), pick.map((e) => ({ name: `${e.exp} (${e.days}d)`, data: e.smile.map((p) => [Math.exp(p[0]) * e.F / S.spot * 100, p[1] * 100]) })), { xfmt: (x) => f(x, 0) + "%", yfmt: (v) => f(v, 0), xlab: "K/S" });
    lineChart($("#ts", out), [{ name: "ATM vol", data: surf.filter((e) => e.atm != null).map((e) => [e.days, e.atm * 100]), dots: true }, { name: "Var strike", data: surf.filter((e) => e.varK != null).map((e) => [e.days, e.varK * 100]), dots: true, dash: true }], { xfmt: (x) => f(x, 0) + "d", yfmt: (v) => f(v, 1), h: 200, xlab: "days" });
    lineChart($("#rr", out), [{ name: "25Δ risk reversal", data: surf.filter((e) => e.rr25 != null).map((e) => [e.days, e.rr25 * 100]), dots: true, color: "#C2185B" }, { name: "25Δ butterfly", data: surf.filter((e) => e.bf25 != null).map((e) => [e.days, e.bf25 * 100]), dots: true, color: "#2E7D32" }], { xfmt: (x) => f(x, 0) + "d", yfmt: (v) => f(v, 1), h: 170, ref: [0], xlab: "days" });
    $("#csvout", out).addEventListener("click", () => {
      const h = "expiry,days,forward,implied_rate,implied_carry,atm_vol,rr25,bf25,skew_90_110,var_strike,fwd_vol,strike_arb,calendar_arb,points";
      const b = surf.map((e) => [e.exp, e.days, e.F, e.rImp, e.carry, e.atm, e.rr25, e.bf25, e.skew90110, e.varK, e.fwdVol, e.arb, e.calArb ? 1 : 0, e.n].map((x) => (x == null ? "" : typeof x === "number" ? +x.toFixed(6) : x)).join(","));
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([[h, ...b].join("\n")], { type: "text/csv" })); a.download = `${und}-surface-metrics.csv`; a.click();
    });
  }
}
