// @ts-check
/* Variance & Vol Swaps — strike references, mark-to-market of a running swap from realized variance (FRED closes)
 * plus implied for the remaining period, variance vs volatility swap P&L (convexity), and the vol-swap convexity
 * adjustment (second-order approximation). */
import { realizedVol } from "./bs.js";
import { $, S, badge, esc, f, lineChart, note, store } from "./ui.js";

const IDX = { SP500: ["S&P 500", "VIXCLS"], NASDAQ100: ["Nasdaq-100", "VXNCLS"], DJIA: ["Dow Jones Industrial Average", "VXDCLS"] };
/** Mark a variance swap. K and vols in vol points. nTot = total expected observations (≈ 252 × years). */
export function markVar({ vegaN, K, realized, nObs, nTot, implied }) {
  const varN = vegaN / (2 * K), nRem = Math.max(0, nTot - nObs), expVar = (nObs * realized ** 2 + nRem * implied ** 2) / Math.max(1, nTot);
  return { varN, expVar, expVol: Math.sqrt(expVar), pnlVar: varN * (expVar - K * K), pnlAtRealizedOnly: varN * (realized ** 2 - K * K) * (nObs / Math.max(1, nTot)) };
}
/** Vol-swap strike ≈ √Kvar − Var(σ)/(2√Kvar)/… — second-order (Brockhaus–Long style) with Var(σ²) ≈ 4σ²·sd². */
export const volSwapStrike = (kVar, sdVol) => kVar - (sdVol * sdVol) / (2 * kVar);

export async function mount(root) {
  const P = { idx: "SP500", vegaN: 100000, K: 20, start: "", tenorD: 365, sd: 5, ...(store("simba.eqd.var") || {}) };
  let J = null; try { J = await (await import("./monitor.js")).loadMarket(); } catch {}
  if (store("simba.eqd.var") == null && J?.series?.VIXCLS) P.K = +J.series.VIXCLS.data.at(-1)[1].toFixed(2);
  const s = J?.series || {}, refVix = s[IDX[P.idx][1]]?.data.at(-1)?.[1];
  if (!P.start) { const d = s[P.idx]?.data; P.start = d ? d[Math.max(0, d.length - 64)][0] : new Date().toISOString().slice(0, 10); }
  const surfK = S.surface?.reduce((a, x) => (x.varK != null && Math.abs(x.days - P.tenorD) < Math.abs((a?.days ?? 1e9) - P.tenorD) ? x : a), null);
  root.innerHTML = `<section class="card"><header><h2>Variance & Vol Swaps</h2><span>${badge("FRED closes", "obs")} ${badge("model", "sim")}</span></header>
    <p class="note">A variance swap pays variance notional × (realized variance − strike²); a volatility swap pays vega notional × (realized vol − strike). Variance notional = vega notional / (2 × strike), so both have the same P&L for small moves around the strike; for large moves the variance swap gains more (convexity) and loses less when realized falls toward zero.</p>
    <div class="form">
      <label>Index<select data-k="idx">${Object.entries(IDX).map(([k, [l]]) => `<option value="${k}" ${P.idx === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      <label>Vega notional ($)<input data-k="vegaN" type="number" value="${P.vegaN}"></label>
      <label>Strike (vol pts)<input data-k="K" type="number" step="0.05" value="${P.K}"></label>
      <label>Start date<input data-k="start" type="date" value="${P.start}"></label>
      <label>Tenor (calendar days)<input data-k="tenorD" type="number" value="${P.tenorD}"></label>
      <label>Vol of realized vol (pts)<input data-k="sd" type="number" step="0.5" value="${P.sd}"></label>
    </div>
    <div class="row">${refVix != null ? `<button data-k2="vix">Strike = latest ${IDX[P.idx][1].replace("CLS", "")} (${f(refVix, 2)})</button>` : ""}${surfK ? `<button data-k2="surf">Strike = ${esc(S.chainName)} var strike ${f(surfK.varK * 100, 2)} (${surfK.exp})</button>` : `<span class="muted">Load a chain in Vol Surface & Skew to get a replication-based var strike.</span>`}</div>
    <div id="vout"></div></section>`;
  root.onchange = (e) => { const t = /** @type {HTMLInputElement} */ (e.target), k = t.getAttribute("data-k"); if (!k) return; P[k] = t.type === "number" ? +t.value : t.value; store("simba.eqd.var", P); if (k === "idx") mount(root); else calc(); };
  root.onclick = (e) => { const b = /** @type {HTMLElement} */ (e.target).closest("[data-k2]"); if (!b) return; P.K = +(b.getAttribute("data-k2") === "vix" ? refVix : surfK.varK * 100).toFixed(2); /** @type {HTMLInputElement} */ ($('[data-k="K"]', root)).value = String(P.K); store("simba.eqd.var", P); calc(); };
  calc();
  function calc() {
    const out = $("#vout", root), px = s[P.idx]?.data || [], i0 = px.findIndex((p) => p[0] >= P.start), nTot = Math.round((P.tenorD / 365) * 252);
    const kVol = volSwapStrike(P.K, P.sd);
    let mark = "";
    if (i0 > 0 && px.length - i0 > 2) {
      const nObs = Math.min(px.length - i0, nTot), rv = (realizedVol(px, nObs, i0 + nObs) ?? 0) * 100, imp = s[IDX[P.idx][1]]?.data.at(-1)?.[1] ?? P.K;
      const m = markVar({ vegaN: P.vegaN, K: P.K, realized: rv, nObs, nTot, implied: imp });
      mark = `<h3>Running swap — ${esc(IDX[P.idx][0])} since ${esc(px[i0][0])}</h3><div class="tiles">
        <div class="tile"><div class="k">Realized to date</div><div class="v">${f(rv, 2)}</div><div class="s">${nObs} of ${nTot} returns, to ${esc(px[i0 + nObs - 1][0])}</div></div>
        <div class="tile"><div class="k">Expected final vol</div><div class="v">${f(m.expVol, 2)}</div><div class="s">realized + implied ${f(imp, 2)} for the rest</div></div>
        <div class="tile"><div class="k">Variance notional</div><div class="v">${f(m.varN, 0)}</div><div class="s">$ per variance point</div></div>
        <div class="tile"><div class="k">Expected P&L (var swap)</div><div class="v ${m.pnlVar >= 0 ? "up" : "dn"}">${f(m.pnlVar, 0)}</div><div class="s">undiscounted, long variance</div></div></div>
        <p class="note">Close-to-close log returns, zero-mean convention not applied (sample variance), ×252. Remaining period marked at the latest index implied vol — a 30-day measure used as a proxy for the remaining tenor. FRED has gaps on holidays; returns span them.</p>`;
    } else mark = `<p class="note">${px.length ? "Start date must be inside the FRED history and before the last observation." : "Index data unavailable — the strike and convexity tools below still work."}</p>`;
    const grid = Array.from({ length: 41 }, (_, i) => { const sr = i * 1.5; return [sr, P.vegaN / (2 * P.K) * (sr * sr - P.K * P.K), P.vegaN * (sr - P.K)]; });
    out.innerHTML = `${mark}<h3>Strikes</h3><table class="t"><tbody><tr><td>Variance swap strike (input)</td><td>${f(P.K, 2)}</td></tr><tr><td>Vol swap strike ≈ var strike − sd²/(2·K)</td><td>${f(kVol, 2)}</td></tr><tr><td>Convexity adjustment</td><td>${f(P.K - kVol, 2)} pts</td></tr></tbody></table>
      <p class="note">The vol swap strike sits below the variance strike by the convexity adjustment, which grows with the uncertainty of realized vol. Second-order approximation; a full model (e.g. stochastic vol) is needed for precise levels.</p>
      <h3>P&L at expiry vs realized vol (vega notional ${f(P.vegaN, 0)})</h3><div id="vpnl"></div>${S.surface ? "" : note("Var strikes from replication appear in Vol Surface & Skew when a chain is loaded.")}`;
    lineChart($("#vpnl", out), [{ name: "Variance swap", data: grid.map((g) => [g[0], g[1]]) }, { name: "Volatility swap", data: grid.map((g) => [g[0], g[2]]), color: "#2E7D32" }], { ref: [0], xfmt: (x) => f(x, 0), yfmt: (v) => f(v / 1000, 0) + "k", xlab: "realized vol" });
  }
}
