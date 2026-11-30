// @ts-check
/* Methods & Sources — what each workspace computes, from which data, under which licence, and what is not modelled. */
import { badge } from "./ui.js";

export async function mount(root) {
  root.innerHTML = `<section class="card"><header><h2>Methods & Sources</h2><span>${badge("reference", "loc")}</span></header>
  <h3>Data</h3><table class="t"><thead><tr><th>Source</th><th>Used for</th><th>Terms</th></tr></thead><tbody>
    <tr><td>FRED — Cboe volatility indices (VIX, VIX3M, VXN, RVX, VXD, ETF / cross-asset / single-stock vol)</td><td>Daily Monitor, var-swap reference strikes</td><td>Free; Cboe data © Cboe, reprinted by FRED with permission. Daily closes, not live. Some single-stock and ETF vol indices are discontinued — shown as stale.</td></tr>
    <tr><td>FRED — S&P 500, Nasdaq-100, DJIA closes</td><td>Realized vol, VRP, variance-swap marks</td><td>Free to view; © S&P Dow Jones Indices / Nasdaq. FRED limits history to about ten years.</td></tr>
    <tr><td>FRED — US Treasury CMT, SOFR</td><td>Default pricing rates</td><td>Public domain (Federal Reserve H.15 / NY Fed).</td></tr>
    <tr><td>Your option chain (CSV)</td><td>Vol Surface & Skew</td><td>Loaded and analysed in your browser only, never uploaded. Use data you are licensed to use. Free redistribution terms for exchange option quotes are not confirmed, so the terminal does not fetch chains itself.</td></tr>
  </tbody></table>
  <h3>Models</h3><table class="t"><tbody>
    <tr><td>Options</td><td style="white-space:normal;text-align:left">Black–Scholes / Black-76 with continuous carry; implied vol by safeguarded Newton–bisection; Greeks analytic (vega per vol point, theta per calendar day).</td></tr>
    <tr><td>Forward & carry</td><td style="white-space:normal;text-align:left">Put–call parity regression C − P = df·F − df·K on strikes near spot → implied discount factor and forward; implied carry = dividends + borrow.</td></tr>
    <tr><td>Skew metrics</td><td style="white-space:normal;text-align:left">ATM at the forward; 25Δ strikes solved iteratively on the interpolated smile; RR = 25Δ call − 25Δ put; BF = wings average − ATM; 90–110 = vol(90% S) − vol(110% S). Linear interpolation in log-moneyness, no extrapolation.</td></tr>
    <tr><td>Variance</td><td style="white-space:normal;text-align:left">Fair variance strike by static replication over listed OTM options (Cboe VIX discretisation). Vol-swap strike via a second-order convexity adjustment.</td></tr>
    <tr><td>Notes</td><td style="white-space:normal;text-align:left">Monte Carlo, correlated GBM (Cholesky), antithetic paths, common random numbers for bumps; coupon solved exactly because value is linear in the coupon. Discounting at rate + issuer funding spread.</td></tr>
    <tr><td>Checks</td><td style="white-space:normal;text-align:left">Static arbitrage (call prices decreasing and convex in strike), calendar arbitrage (ATM total variance falling with tenor), stale data flags.</td></tr></tbody></table>
  <h3>Not modelled (yet)</h3><p class="note">Live or intraday quotes; local or stochastic volatility and skew dynamics in note pricing (flat vol per name understates the cost of downside barriers); daily (American) barrier monitoring; discrete dividends and dividend risk; correlation skew; issuer credit beyond a flat funding spread; transaction costs and hedge slippage; earnings and event calendars.</p>
  <h3>Workflow reference</h3><p class="note">The workspace layout follows a typical equity-derivatives desk day — pre-open market and surface review, morning alignment, live pricing requests, modelling and scenario work, client explanation of payoffs and trade-offs, end-of-day risk and hedge review, and pipeline planning — as outlined in a third-party sales & trading course deck the owner provided. The deck is used as a reference for workflow only; none of its content is reproduced here.</p>
  <p class="note">Research and education only. Not investment advice, not a quote or an offer. Paper positions only.</p></section>`;
}
