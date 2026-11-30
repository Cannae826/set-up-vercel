// @ts-check
/* Option-chain analytics: implied forward and carry from put–call parity, implied-vol smile per expiry, ATM term
 * structure, 25-delta risk reversal / butterfly, 90–110 skew, forward vols and static-arbitrage checks.
 * The chain is parsed and analysed in the browser only — nothing is uploaded. */
import { black, impliedVol, strikeForDelta, forwardVol, ols } from "./bs.js";

const DAY = 86400000;
const num = (x) => { const v = Number(String(x ?? "").replace(/[$,%\s]/g, "")); return Number.isFinite(v) ? v : null; };
function csvRows(text) { return text.trim().split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(/[,\t;]/).map((c) => c.trim().replace(/^"|"$/g, ""))); }
/** Normalise an expiry cell to YYYY-MM-DD (accepts ISO, M/D/YYYY, YYYYMMDD). */
export function normDate(s) {
  s = String(s).trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/))) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  if ((m = s.match(/^(\d{4})(\d{2})(\d{2})$/))) return `${m[1]}-${m[2]}-${m[3]}`;
  return null;
}
/** Parse a chain CSV. Long format: expiry,strike,type(C/P),bid,ask. Wide format: expiry,strike,call_bid,call_ask,put_bid,put_ask.
 * Returns {quotes:[{exp,K,cb,ca,pb,pa}], warnings}. */
export function parseChain(text) {
  const rows = csvRows(text); if (rows.length < 2) throw new Error("Chain needs a header row and at least one quote");
  const h = rows[0].map((x) => x.toLowerCase().replace(/[^a-z]/g, ""));
  const col = (...names) => h.findIndex((x) => names.includes(x));
  const iE = col("expiry", "expiration", "expirationdate", "exp", "maturity"), iK = col("strike", "strikeprice", "k");
  if (iE < 0 || iK < 0) throw new Error("Header must include expiry and strike columns");
  const iT = col("type", "right", "cp", "callput", "putcall", "optiontype"), iB = col("bid"), iA = col("ask", "offer");
  const iCB = col("callbid", "cbid"), iCA = col("callask", "cask"), iPB = col("putbid", "pbid"), iPA = col("putask", "pask");
  const wide = iCB >= 0 && iCA >= 0 && iPB >= 0 && iPA >= 0;
  if (!wide && (iT < 0 || iB < 0 || iA < 0)) throw new Error("Use either type,bid,ask (long format) or call_bid,call_ask,put_bid,put_ask (wide format)");
  const map = new Map(), warnings = []; let bad = 0;
  for (const r of rows.slice(1)) {
    const exp = normDate(r[iE]), K = num(r[iK]); if (!exp || !(K > 0)) { bad++; continue; }
    const key = `${exp}|${K}`; let q = map.get(key); if (!q) map.set(key, (q = { exp, K, cb: null, ca: null, pb: null, pa: null }));
    if (wide) { q.cb = num(r[iCB]); q.ca = num(r[iCA]); q.pb = num(r[iPB]); q.pa = num(r[iPA]); }
    else { const t = String(r[iT]).trim().toUpperCase()[0]; if (t === "C") { q.cb = num(r[iB]); q.ca = num(r[iA]); } else if (t === "P") { q.pb = num(r[iB]); q.pa = num(r[iA]); } else bad++; }
  }
  if (bad) warnings.push(`${bad} rows skipped (unreadable expiry, strike or type)`);
  return { quotes: [...map.values()].sort((a, b) => (a.exp < b.exp ? -1 : a.exp > b.exp ? 1 : a.K - b.K)), warnings };
}
const mid = (b, a) => (b != null && a != null && a >= b && a > 0 ? (Math.max(b, 0) + a) / 2 : null);

/** Linear interpolation of a smile [[k, iv]] at log-moneyness k; null outside the quoted range (no extrapolation). */
export function smileAt(sm, k) {
  if (!sm.length || k < sm[0][0] || k > sm[sm.length - 1][0]) return null;
  for (let i = 1; i < sm.length; i++) if (k <= sm[i][0]) { const [k0, v0] = sm[i - 1], [k1, v1] = sm[i]; return k1 === k0 ? v0 : v0 + ((v1 - v0) * (k - k0)) / (k1 - k0); }
  return sm[sm.length - 1][1];
}
/** Analyse one expiry. `S` spot, `r` fallback rate, `T` years. */
export function analyzeExpiry(quotes, S, r, T) {
  const qs = quotes.map((q) => ({ ...q, cm: mid(q.cb, q.ca), pm: mid(q.pb, q.pa) }));
  // 1) implied forward + discount factor from put–call parity: C − P = df·F − df·K, on the strikes closest to spot
  const both = qs.filter((q) => q.cm != null && q.pm != null).sort((a, b) => Math.abs(a.K - S) - Math.abs(b.K - S)).slice(0, 8);
  let df = Math.exp(-r * T), F = S * Math.exp(r * T), parity = "fallback";
  if (both.length >= 3) {
    const fit = ols(both.map((q) => q.K), both.map((q) => q.cm - q.pm)), dfi = -fit.b;
    if (dfi > 0.8 && dfi <= 1.005 && fit.a / dfi > 0) { df = Math.min(1, dfi); F = fit.a / dfi; parity = "regression"; }
    else { F = both.reduce((s, q) => s + (q.cm - q.pm) / df + q.K, 0) / both.length; parity = "parity@rate"; }
  } else if (both.length) { F = both.reduce((s, q) => s + (q.cm - q.pm) / df + q.K, 0) / both.length; parity = "parity@rate"; }
  const rImp = -Math.log(df) / T, carry = rImp - Math.log(F / S) / T; // carry = dividend yield + borrow implied by the market
  // 2) OTM implied vols (puts below F, calls at/above F)
  const pts = [], spreads = []; let noIv = 0;
  for (const q of qs) {
    const call = q.K >= F, p = call ? q.cm : q.pm, b = call ? q.cb : q.pb, a = call ? q.ca : q.pa;
    if (p == null) continue; const iv = impliedVol(p, F, q.K, T, df, call);
    if (iv == null) { noIv++; continue; } pts.push([Math.log(q.K / F), iv, q.K]); if (a != null && b != null && p > 0) spreads.push((a - b) / p);
  }
  pts.sort((x, y) => x[0] - y[0]); const sm = pts.map((x) => [x[0], x[1]]);
  const atm = smileAt(sm, 0);
  const deltaVol = (d) => { let v = atm; if (v == null) return null; for (let i = 0; i < 8; i++) { const nv = smileAt(sm, Math.log(strikeForDelta(F, T, v, d) / F)); if (nv == null) return null; v = nv; } return v; };
  const c25 = deltaVol(0.25), p25 = deltaVol(0.75), k90 = smileAt(sm, Math.log(0.9 * S / F)), k110 = smileAt(sm, Math.log(1.1 * S / F));
  // 3) static arbitrage on call prices (puts converted by parity): decreasing and convex in strike
  const calls = qs.map((q) => ({ K: q.K, c: q.K >= F ? q.cm : q.pm != null ? q.pm + df * (F - q.K) : null })).filter((x) => x.c != null);
  let arb = 0; for (let i = 1; i < calls.length; i++) { if (calls[i].c > calls[i - 1].c + 0.005) arb++; if (i > 1) { const [a, b, c] = [calls[i - 2], calls[i - 1], calls[i]]; const lam = (c.K - b.K) / (c.K - a.K); if (b.c > lam * a.c + (1 - lam) * c.c + 0.005) arb++; } /* tolerance = half a minimum tick */ }
  // 4) variance-swap fair strike by static replication (Cboe VIX-style discretisation over listed OTM strikes)
  const otm = qs.map((q) => ({ K: q.K, p: q.K >= F ? q.cm : q.pm, c: q.cm, pp: q.pm })).filter((x) => x.p != null && x.p > 0).sort((a, b) => a.K - b.K);
  let varK = null;
  if (otm.length >= 5) {
    const K0 = [...otm].reverse().find((x) => x.K <= F)?.K ?? otm[0].K; let sum = 0;
    otm.forEach((x, i) => { const dK = i === 0 ? otm[1].K - x.K : i === otm.length - 1 ? x.K - otm[i - 1].K : (otm[i + 1].K - otm[i - 1].K) / 2; const Q = x.K === K0 && x.c != null && x.pp != null ? (x.c + x.pp) / 2 : x.p; sum += (dK / (x.K * x.K)) * Q / df; });
    const v = (2 / T) * sum - (1 / T) * (F / K0 - 1) ** 2; varK = v > 0 ? Math.sqrt(v) : null;
  }
  const spreadMed = spreads.length ? spreads.sort((a, b) => a - b)[Math.floor(spreads.length / 2)] : null;
  return { T, F, df, rImp, carry, parity, smile: pts, atm, c25, p25, rr25: c25 != null && p25 != null ? c25 - p25 : null, bf25: c25 != null && p25 != null && atm != null ? (c25 + p25) / 2 - atm : null, varK, skew90110: k90 != null && k110 != null ? k90 - k110 : null, arb, noIv, n: pts.length, spreadMed };
}
/** Whole-chain analysis: per-expiry metrics plus forward vols between consecutive expiries. */
export function analyzeChain(quotes, S, r, valDate) {
  const t0 = Date.parse(valDate), by = new Map();
  for (const q of quotes) (by.get(q.exp) || by.set(q.exp, []).get(q.exp)).push(q);
  const out = [];
  for (const [exp, qs] of by) { const days = Math.round((Date.parse(exp) - t0) / DAY); if (days < 1) continue; out.push({ exp, days, ...analyzeExpiry(qs, S, r, days / 365) }); }
  out.sort((a, b) => a.days - b.days);
  for (let i = 1; i < out.length; i++) { const a = out[i - 1], b = out[i]; b.fwdVol = a.atm != null && b.atm != null ? forwardVol(a.atm, a.T, b.atm, b.T) : null; b.calArb = a.atm != null && b.atm != null && b.atm * b.atm * b.T < a.atm * a.atm * a.T; }
  return out;
}
/** Synthetic chain for exploring the tools without market data — SVI-shaped smiles. Clearly labelled as not market data. */
export function syntheticChain(S = 100, valDate = new Date().toISOString().slice(0, 10), r = 0.04, q = 0.015, base = 0.15) {
  const lines = ["expiry,strike,call_bid,call_ask,put_bid,put_ask"], t0 = Date.parse(valDate);
  for (const days of [14, 30, 60, 91, 182, 365, 730]) {
    const T = days / 365, exp = new Date(t0 + days * DAY).toISOString().slice(0, 10), F = S * Math.exp((r - q) * T), df = Math.exp(-r * T);
    const atm = base + 0.04 * Math.min(1, T), skew = -0.1 / Math.sqrt(Math.max(T, 0.08)), conv = 0.15 / Math.sqrt(Math.max(T, 0.08));
    const step = S * 0.025; for (let K = Math.round(S * 0.6 / step) * step; K <= S * 1.4; K += step) {
      const k = Math.log(K / F), v = Math.max(0.05, atm + skew * k + conv * k * k), c = black(F, K, T, v, df, true), p = black(F, K, T, v, df, false);
      const sp = (x) => Math.max(0.005, x * 0.02); if (Math.min(c, p) < 0.01) continue;
      lines.push([exp, K.toFixed(2), Math.max(0, c - sp(c)).toFixed(3), (c + sp(c)).toFixed(3), Math.max(0, p - sp(p)).toFixed(3), (p + sp(p)).toFixed(3)].join(","));
    }
  }
  return lines.join("\n");
}
