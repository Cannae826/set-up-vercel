// @ts-check
/* Black–Scholes / Black-76 analytics used across the Equity Derivatives terminal. Pure functions, unit-tested in Node.
 * Conventions: T in years (ACT/365), rates continuously compounded, vol as a decimal (0.2 = 20%).
 * Vega is per 1 vol point (0.01), theta per calendar day, rho per 1% rate move. */

/** Complementary error function (Numerical Recipes erfcc, |error| < 1.2e-7). */
export function erfc(x) {
  const z = Math.abs(x), t = 1 / (1 + 0.5 * z);
  const r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return x >= 0 ? r : 2 - r;
}
export const N = (x) => 0.5 * erfc(-x / Math.SQRT2);
export const n = (x) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
/** Inverse standard normal CDF (Acklam), relative error < 1.2e-9. */
export function Ninv(p) {
  if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425;
  if (p < pl) { const q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { const q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

/** Black-76 price on a forward F with discount factor df. */
export function black(F, K, T, vol, df, call) {
  if (T <= 0 || vol <= 0) return df * Math.max(call ? F - K : K - F, 0);
  const s = vol * Math.sqrt(T), d1 = (Math.log(F / K) + 0.5 * s * s) / s, d2 = d1 - s;
  return call ? df * (F * N(d1) - K * N(d2)) : df * (K * N(-d2) - F * N(-d1));
}
/** Black–Scholes price and Greeks on spot S with rate r and continuous yield q (dividends + borrow). */
export function bs(S, K, T, r, q, vol, call) {
  const df = Math.exp(-r * T), dq = Math.exp(-q * T), F = S * dq / df;
  if (T <= 0 || vol <= 0) { const iv = Math.max(call ? S - K : K - S, 0); return { price: iv, delta: iv > 0 ? (call ? 1 : -1) : 0, gamma: 0, vega: 0, theta: 0, rho: 0, d1: NaN, d2: NaN }; }
  const s = vol * Math.sqrt(T), d1 = (Math.log(F / K) + 0.5 * s * s) / s, d2 = d1 - s, pdf = n(d1);
  const price = black(F, K, T, vol, df, call);
  const delta = call ? dq * N(d1) : -dq * N(-d1);
  const gamma = dq * pdf / (S * s);
  const vega = S * dq * pdf * Math.sqrt(T) / 100;
  const thetaY = -S * dq * pdf * vol / (2 * Math.sqrt(T)) + (call ? q * S * dq * N(d1) - r * K * df * N(d2) : -q * S * dq * N(-d1) + r * K * df * N(-d2));
  const rho = (call ? K * T * df * N(d2) : -K * T * df * N(-d2)) / 100;
  return { price, delta, gamma, vega, theta: thetaY / 365, rho, d1, d2 };
}
/** Implied volatility from a Black-76 price; null when the price is outside no-arbitrage bounds. */
export function impliedVol(price, F, K, T, df, call) {
  if (!(price > 0) || !(T > 0)) return null;
  const intrinsic = df * Math.max(call ? F - K : K - F, 0), upper = df * (call ? F : K);
  if (price <= intrinsic + 1e-12 || price >= upper) return null;
  let lo = 1e-4, hi = 5, v = 0.25;
  for (let i = 0; i < 100; i++) {
    const p = black(F, K, T, v, df, call), diff = p - price;
    if (Math.abs(diff) < 1e-10 * Math.max(1, price)) return v;
    if (diff > 0) hi = v; else lo = v;
    const s = v * Math.sqrt(T), d1 = (Math.log(F / K) + 0.5 * s * s) / s, vg = df * F * n(d1) * Math.sqrt(T);
    const nv = vg > 1e-12 ? v - diff / vg : NaN;
    v = nv > lo && nv < hi ? nv : 0.5 * (lo + hi);
  }
  return v;
}
/** Strike for a given forward (undiscounted) call delta. */
export const strikeForDelta = (F, T, vol, delta) => F * Math.exp(0.5 * vol * vol * T - vol * Math.sqrt(T) * Ninv(delta));
/** Forward variance between two expiries; negative total-variance increments indicate calendar arbitrage → null. */
export function forwardVol(v1, T1, v2, T2) { const w = v2 * v2 * T2 - v1 * v1 * T1; return T2 > T1 && w > 0 ? Math.sqrt(w / (T2 - T1)) : null; }
/** Close-to-close realized volatility (annualized, √252) of the last `win` log returns of a [[date,value]] series. */
export function realizedVol(series, win, end = series.length) {
  if (end - win - 1 < 0) return null; let s = 0, s2 = 0;
  for (let i = end - win; i < end; i++) { const r = Math.log(series[i][1] / series[i - 1][1]); s += r; s2 += r * r; }
  const m = s / win; return Math.sqrt(Math.max(0, (s2 - win * m * m) / (win - 1)) * 252);
}
/** Ordinary least squares y = a + b x. */
export function ols(xs, ys) {
  const k = xs.length, mx = xs.reduce((a, b) => a + b, 0) / k, my = ys.reduce((a, b) => a + b, 0) / k;
  let sxx = 0, sxy = 0; for (let i = 0; i < k; i++) { sxx += (xs[i] - mx) ** 2; sxy += (xs[i] - mx) * (ys[i] - my); }
  const b = sxx ? sxy / sxx : 0; return { a: my - b * mx, b };
}
