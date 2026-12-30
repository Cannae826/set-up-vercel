// @ts-check
/* SIMBA Treasury fixed-income maths (pure, unit-tested). Street conventions simplified: settlement on a coupon date
 * (no accrued interest), semi-annual compounding, yields and coupons in percent, prices per 100 face. */
/** Price per 100 of a fixed-coupon bond with `years` to maturity. */
export function price(couponPct, yieldPct, years, freq = 2) {
  const n = Math.max(1, Math.round(years * freq)), c = couponPct / freq, y = yieldPct / 100 / freq;
  if (Math.abs(y) < 1e-12) return c * n + 100;
  const v = (1 + y) ** -n; return c * (1 - v) / y + 100 * v;
}
/** Yield (%) from price per 100, by bisection on [-5%, 50%]. */
export function yieldFromPrice(couponPct, px, years, freq = 2) {
  let lo = -5, hi = 50; for (let i = 0; i < 200; i++) { const mid = (lo + hi) / 2; if (price(couponPct, mid, years, freq) > px) lo = mid; else hi = mid; } return (lo + hi) / 2;
}
/** Risk measures: Macaulay and modified duration (years), convexity, DV01 per 100 face (price change for 1bp). */
export function risk(couponPct, yieldPct, years, freq = 2) {
  const n = Math.max(1, Math.round(years * freq)), c = couponPct / freq, y = yieldPct / 100 / freq, P = price(couponPct, yieldPct, years, freq);
  let mac = 0, cx = 0; for (let k = 1; k <= n; k++) { const cf = c + (k === n ? 100 : 0), df = (1 + y) ** -k; mac += (k / freq) * cf * df; cx += cf * k * (k + 1) * df; }
  mac /= P; const mod = mac / (1 + y), conv = cx / (P * freq * freq * (1 + y) ** 2);
  return { price: P, macaulay: mac, modified: mod, convexity: conv, dv01: (P * mod) / 1e4 };
}
/** Price change (per 100) for a yield move of dyBp using duration + convexity. */
export const approxDelta = (r, dyBp) => { const dy = dyBp / 1e4; return r.price * (-r.modified * dy + 0.5 * r.convexity * dy * dy); };
/** Linear interpolation on a curve [[years, yield%]] sorted by years; flat beyond the ends. */
export function interp(curve, t) {
  const c = curve.filter((p) => Number.isFinite(p[1])); if (!c.length) return null; if (t <= c[0][0]) return c[0][1]; if (t >= c[c.length - 1][0]) return c[c.length - 1][1];
  for (let i = 1; i < c.length; i++) if (t <= c[i][0]) { const [x0, y0] = c[i - 1], [x1, y1] = c[i]; return y0 + ((y1 - y0) * (t - x0)) / (x1 - x0); } return null;
}
/** DV01-neutral curve trade: notional of leg B per 1 notional of leg A so the trade has zero parallel DV01. */
export const hedgeRatio = (dv01A, dv01B) => (dv01B ? dv01A / dv01B : null);
/** Carry and roll-down over `months` for a par bond at tenor T on `curve`, funded at `fundPct` (e.g. SOFR repo).
 * Roll-down assumes the curve is unchanged: yield rolls from y(T) to y(T − h). Carry and roll are both expressed in bp of
 * yield (carry converted by dividing the price carry by modified duration), so total = the yield rise that wipes out the
 * horizon return; priceGain is the horizon return per 100 face. */
export function carryRoll(curve, T, months, fundPct) {
  const h = months / 12, y0 = interp(curve, T), y1 = interp(curve, Math.max(1 / 12, T - h)); if (y0 == null || y1 == null) return null;
  const r = risk(y0, y0, T), carryBp = ((y0 - fundPct) * 100 * h) / r.modified, rollBp = (y0 - y1) * 100; // both in bp of yield
  return { y0, y1, carryBp, rollBp, totalBp: carryBp + rollBp, priceGain: (rollBp / 1e4) * r.modified * 100 + ((y0 - fundPct) / 100) * h * 100, modified: r.modified };
}
/** Spread between two tenors on the same date, in bp. */
export const spreadBp = (a, b) => (a == null || b == null ? null : (b - a) * 100);

/* ---------- auction analytics (pure) ---------- */
/** Normalise a TreasuryDirect security term so reopenings group with their original tenor ("9-Year 10-Month" → "10-Year"). */
export function normTerm(term) {
  const s = String(term || "").trim(), m = /^(\d+)-Year(?:\s+(\d+)-Month)?$/i.exec(s); if (m) { const y = +m[1], mo = +(m[2] || 0); return `${mo ? y + 1 : y}-Year`; }
  return s;
}
/** Bidder shares of competitive accepted: indirect, direct, primary dealer (fractions). */
export function shares(pd, direct, indirect, comp) { const tot = comp || ((pd || 0) + (direct || 0) + (indirect || 0)); if (!tot) return null; return { indirect: (indirect ?? 0) / tot, direct: (direct ?? 0) / tot, dealer: (pd ?? 0) / tot }; }
/** Trailing average of the previous n values (excluding the current), aligned to the input order (oldest first). */
export function trailing(vals, n = 6) { return vals.map((_, i) => { const w = vals.slice(Math.max(0, i - n), i).filter((v) => v != null && Number.isFinite(v)); return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null; }); }
