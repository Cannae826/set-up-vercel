// @ts-check
/* Monte Carlo pricer for equity-linked notes: autocallable (incl. worst-of, Phoenix / memory), reverse convertible and
 * capital-protected participation notes. Model: correlated geometric Brownian motion, flat vol per underlying,
 * constant continuous carry (dividends + borrow), deterministic rates; note cash flows discounted at the risk-free rate
 * plus the issuer funding spread. Barriers are observed on the observation dates only (European / discrete) — daily
 * (American) knock-in monitoring is NOT modelled and would make capital loss more likely. Indicative values only. */

/** Seeded PRNG (mulberry32) so bumps reuse the same paths (common random numbers). */
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function gauss(u) { let s = null; return () => { if (s != null) { const v = s; s = null; return v; } let a = 0, b = 0; while (a <= 1e-300) a = u(); b = u(); const m = Math.sqrt(-2 * Math.log(a)); s = m * Math.sin(2 * Math.PI * b); return m * Math.cos(2 * Math.PI * b); }; }
/** Cholesky of a correlation matrix; throws if not positive definite. */
export function cholesky(C) {
  const k = C.length, L = C.map(() => new Array(k).fill(0));
  for (let i = 0; i < k; i++) for (let j = 0; j <= i; j++) { let s = C[i][j]; for (let m = 0; m < j; m++) s -= L[i][m] * L[j][m]; if (i === j) { if (s <= 1e-12) throw new Error("Correlation matrix is not positive definite"); L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j]; }
  return L;
}
export const flatCorr = (k, rho) => Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? 1 : rho)));

/**
 * Simulate worst-of performance on observation dates.
 * @param {{assets:{vol:number,q:number,spot?:number}[], rho:number, r:number, drift?:number|null}} m  drift overrides r−q (real-world scenarios)
 * @param {number[]} times observation times in years (ascending)
 * @returns {(cb:(perf:Float64Array)=>void)=>void}
 */
function paths(m, times, nPaths, seed) {
  const k = m.assets.length, L = cholesky(flatCorr(k, m.rho)), z = new Float64Array(k), e = new Float64Array(k);
  const dts = times.map((t, i) => t - (i ? times[i - 1] : 0));
  return (cb) => {
    const g = gauss(rng(seed)), half = nPaths >> 1;
    const logS = new Float64Array(k), perf = new Float64Array(times.length), zs = new Float64Array(times.length * k);
    for (let p = 0; p < half; p++) {
      for (let i = 0; i < zs.length; i++) zs[i] = g();
      for (const sign of [1, -1]) { // antithetic pair
        logS.fill(0);
        for (let s = 0; s < times.length; s++) {
          for (let a = 0; a < k; a++) z[a] = sign * zs[s * k + a];
          for (let a = 0; a < k; a++) { let v = 0; for (let b = 0; b <= a; b++) v += L[a][b] * z[b]; e[a] = v; }
          let w = Infinity;
          for (let a = 0; a < k; a++) { const A = m.assets[a], mu = m.drift != null ? m.drift - A.q : m.r - A.q; logS[a] += (mu - 0.5 * A.vol * A.vol) * dts[s] + A.vol * Math.sqrt(dts[s]) * e[a]; w = Math.min(w, Math.exp(logS[a]) * (A.spot ?? 1)); }
          perf[s] = w;
        }
        cb(perf);
      }
    }
  };
}
/** Observation schedule in years for a tenor and frequency (months). */
export const schedule = (tenorY, freqM) => { const n = Math.max(1, Math.round((tenorY * 12) / freqM)); return Array.from({ length: n }, (_, i) => ((i + 1) * freqM) / 12); };

/**
 * Price a note per 1 of notional, decomposed as PV = A + c·B (coupon-linear) so the fair coupon solves exactly.
 * spec.type: "autocall" | "rc" | "cpn".
 * autocall: acBarrier, stepDown (per observation), cpnBarrier (Phoenix; null = coupon paid only on call / at maturity "snowball"), memory, kiBarrier, nonCallPeriods
 * rc: kiBarrier (null = plain RC struck at 100%), coupons paid every period unconditionally
 * cpn: protection, cap (null = uncapped); participation solved instead of coupon
 */
export function priceNote(spec, m, nPaths = 20000, seed = 7) {
  const times = schedule(spec.tenorY, spec.freqM), T = times[times.length - 1], dfs = times.map((t) => Math.exp(-(m.r + (m.fund ?? 0)) * t)), per = spec.freqM / 12;
  let A = 0, B = 0, lossN = 0, lossSum = 0, life = 0; const called = new Array(times.length).fill(0), outcomes = [], cashA = [], cashB = [], lives = [];
  paths(m, times, nPaths, seed)((perf) => {
    let a = 0, b = 0, end = times.length - 1, mem = 0, red = null, ua = 0, ub = 0; const ud = (x) => x; /* undiscounted twins for client-outcome statistics */
    if (spec.type === "cpn") { const up = Math.max(0, (spec.cap != null ? Math.min(perf[end], spec.cap) : perf[end]) - 1); a = (spec.protection ?? 1) * dfs[end]; b = up * dfs[end]; red = (spec.protection ?? 1); ua = red; ub = up; }
    else if (spec.type === "rc") { for (let s = 0; s < times.length; s++) b += per * dfs[s]; ub = per * times.length; const ki = spec.kiBarrier ?? 1; red = perf[end] < ki ? perf[end] / (spec.strike ?? 1) : 1; a = Math.min(red, 1) * dfs[end]; ua = Math.min(red, 1); }
    else {
      for (let s = 0; s < times.length; s++) {
        const pf = perf[s], last = s === times.length - 1;
        if (spec.cpnBarrier != null) { if (pf >= spec.cpnBarrier) { const u = per * (1 + (spec.memory ? mem : 0)); b += u * dfs[s]; ub += u; mem = 0; } else mem++; }
        const acb = spec.acBarrier - (spec.stepDown ?? 0) * s;
        if (!last && s + 1 > (spec.nonCallPeriods ?? 0) && pf >= acb) { if (spec.cpnBarrier == null) { b += per * (s + 1) * dfs[s]; ub += per * (s + 1); } a += dfs[s]; ua = 1; end = s; called[s]++; red = 1; break; }
        if (last) { if (spec.cpnBarrier == null && pf >= acb) { b += per * (s + 1) * dfs[s]; ub += per * (s + 1); } red = pf < spec.kiBarrier ? pf / (spec.strike ?? 1) : 1; a += Math.min(red, 1) * dfs[s]; ua = Math.min(red, 1); if (red >= 1 && pf >= acb) called[s]++; }
      }
    }
    A += a; B += b; life += times[end]; if (red != null && red < 1) { lossN++; lossSum += 1 - red; } outcomes.push(red ?? 1); cashA.push(ua); cashB.push(ub); lives.push(times[end]); void ud;
  });
  const P = 2 * (nPaths >> 1); A /= P; B /= P;
  return { A, B, times, T, pCall: called.map((c) => c / P), pLoss: lossN / P, lossGivenLoss: lossN ? lossSum / lossN : 0, expLife: life / P, outcomes, cashA, cashB, lives, paths: P };
}
/** Fair coupon p.a. (or participation for "cpn") so that PV = 1 − margin. */
export function solveNote(spec, m, margin = 0.01, nPaths = 20000, seed = 7) {
  const r = priceNote(spec, m, nPaths, seed), target = 1 - margin;
  const x = r.B > 1e-12 ? (target - r.A) / r.B : NaN; // coupon p.a. or participation
  return { ...r, x, pv: r.A + (Number.isFinite(x) ? x : 0) * r.B, target };
}
/** PV at a given coupon/participation. */
/** Client-outcome statistics at coupon/participation x: simple annualised return per path = (total cash − 1) / life. */
export function outcomesAt(r, x) {
  const k = r.cashA.length, rets = new Float64Array(k); let early = 0;
  for (let i = 0; i < k; i++) { rets[i] = (r.cashA[i] + x * r.cashB[i] - 1) / r.lives[i]; if (r.lives[i] < r.T - 1e-9) early++; }
  const sorted = Array.from(rets).sort((a, b) => a - b), q = (p) => sorted[Math.min(k - 1, Math.floor(p * k))];
  return { mean: sorted.reduce((a, b) => a + b, 0) / k, p5: q(0.05), p50: q(0.5), p95: q(0.95), pEarly: early / k, pLoss: r.pLoss, lossGivenLoss: r.lossGivenLoss, expLife: r.expLife, hist: sorted };
}
export const pvAt = (spec, m, x, nPaths, seed) => { const r = priceNote(spec, m, nPaths, seed); return r.A + x * r.B; };
/** Bump sensitivities of PV (per 1 notional) at fixed coupon, same random numbers. */
export function sensitivities(spec, m, x, nPaths = 20000, seed = 7) {
  const base = pvAt(spec, m, x, nPaths, seed), bump = (mm) => pvAt(spec, mm, x, nPaths, seed) - base;
  const spot = (f) => ({ ...m, assets: m.assets.map((a) => ({ ...a, spot: (a.spot ?? 1) * f })) });
  return {
    pv: base,
    delta1pct: bump(spot(1.01)),
    gamma1pct: bump(spot(1.01)) + bump(spot(0.99)),
    vega1pt: bump({ ...m, assets: m.assets.map((a) => ({ ...a, vol: a.vol + 0.01 })) }),
    corr10: m.assets.length > 1 ? bump({ ...m, rho: Math.min(0.99, m.rho + 0.1) }) : null,
    rate10bp: bump({ ...m, r: m.r + 0.001 }),
    div1pct: bump({ ...m, assets: m.assets.map((a) => ({ ...a, q: a.q + 0.01 })) }),
  };
}
