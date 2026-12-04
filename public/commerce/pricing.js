// @ts-check
/* Reusable pricing & negotiation engine (merchant and payment-provider perspectives). Pure functions, unit-tested.
 * Units: volume and money in currency units per year; rates as decimals (0.0215 = 2.15% = 215 bp); per-transaction
 * fees in currency; days as calendar days. All inputs are user assumptions unless sourced from a contract schedule. */

/** Tiered rate: marginal (each slice at its tier's rate) or cliff (whole volume at the tier reached). */
export function tieredFee(volume, tiers, method = "marginal") {
  const t = [...tiers].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity));
  if (method === "cliff") { const hit = t.find((x) => volume <= (x.upTo ?? Infinity)) || t[t.length - 1]; return volume * hit.rate; }
  let fee = 0, lo = 0; for (const x of t) { const hi = x.upTo ?? Infinity, slice = Math.max(0, Math.min(volume, hi) - lo); fee += slice * x.rate; lo = hi; if (volume <= hi) break; } return fee;
}
/**
 * Merchant cost of acceptance for one year.
 * s: {type:"mdr"|"icpp"|"tiered"|"fixed", rate, perTxn, interchange, interchangePerTxn, scheme, schemePerTxn, markup, markupPerTxn, tiers, tierMethod}
 * p: {volume, txns, crossBorderShare, crossBorderFee, fxShare, fxMarkup, gatewayPerTxn, monthlyFee, rebateRate, signingBonus, termYears, marketingFund, settlementDays, costOfCapital}
 */
export function merchantCost(s, p) {
  const V = p.volume, N = p.txns || 0, parts = {};
  if (s.type === "mdr") parts.discount = V * s.rate + N * (s.perTxn || 0);
  else if (s.type === "icpp") { parts.interchange = V * (s.interchange || 0) + N * (s.interchangePerTxn || 0); parts.scheme = V * (s.scheme || 0) + N * (s.schemePerTxn || 0); parts.markup = V * (s.markup || 0) + N * (s.markupPerTxn || 0); }
  else if (s.type === "tiered") parts.discount = tieredFee(V, s.tiers || [], s.tierMethod) + N * (s.perTxn || 0);
  else if (s.type === "fixed") parts.discount = N * (s.perTxn || 0);
  else throw new Error(`unknown structure ${s.type}`);
  parts.crossBorder = V * (p.crossBorderShare || 0) * (p.crossBorderFee || 0);
  parts.fx = V * (p.fxShare || 0) * (p.fxMarkup || 0);
  parts.gateway = N * (p.gatewayPerTxn || 0); parts.fixedFees = 12 * (p.monthlyFee || 0);
  parts.float = V * ((p.settlementDays || 0) / 365) * (p.costOfCapital || 0); // working-capital cost of waiting for settlement
  const gross = Object.values(parts).reduce((a, b) => a + b, 0);
  const incentives = V * (p.rebateRate || 0) + (p.signingBonus || 0) / Math.max(1, p.termYears || 1) + (p.marketingFund || 0);
  const net = gross - incentives;
  return { parts, gross, incentives, net, effRate: V ? net / V : 0, perTxn: N ? net / N : 0 };
}
/**
 * Provider contribution for one year.
 * prov: {passThrough (rate paid to issuers/networks or funding rewards), passThroughPerTxn, processingPerTxn, lossRate, collectDays, costOfFunds, fixedCost}
 */
export function providerContribution(s, p, prov) {
  const m = merchantCost(s, { ...p, settlementDays: 0, costOfCapital: 0 }), V = p.volume, N = p.txns || 0;
  const revenue = m.gross; // everything the merchant pays before incentives (settlement float excluded: computed with 0 days)
  const passThrough = s.type === "icpp" ? (m.parts.interchange || 0) + (m.parts.scheme || 0) : V * (prov.passThrough || 0) + N * (prov.passThroughPerTxn || 0);
  const processing = N * (prov.processingPerTxn || 0), losses = V * (prov.lossRate || 0);
  const funding = V * Math.max(0, (prov.collectDays ?? 0) - (p.settlementDays ?? 0)) / 365 * (prov.costOfFunds || 0); // paying merchants before collecting
  const incentives = m.incentives, fixed = prov.fixedCost || 0;
  const contribution = revenue - passThrough - processing - losses - funding - incentives - fixed;
  return { revenue, passThrough, processing, losses, funding, incentives, fixed, contribution, margin: V ? contribution / V : 0 };
}
/** Net present value of a multi-year contract. cash(yearIndex 1..n) → cash flow; year-0 flow optional. */
export function npv(cash, years, rate, cash0 = 0) { let v = cash0; for (let t = 1; t <= years; t++) v += cash(t) / (1 + rate) ** t; return v; }
/** Multi-year deal: volume grows, MDR-type rate steps by `rateStep` per year; returns per-year table and NPVs for both sides. */
export function dealNPV(s, p, prov, o) {
  const rows = [];
  for (let t = 1; t <= o.years; t++) {
    const vol = p.volume * (1 + o.growth) ** (t - 1), txns = (p.txns || 0) * (1 + o.growth) ** (t - 1), st = s.type === "mdr" ? { ...s, rate: s.rate + (o.rateStep || 0) * (t - 1) } : s;
    const pp = { ...p, volume: vol, txns, signingBonus: 0 }, mc = merchantCost(st, pp), pc = providerContribution(st, pp, prov);
    rows.push({ t, vol, merchantCost: mc.net, effRate: mc.effRate, providerContribution: pc.contribution });
  }
  const bonus = p.signingBonus || 0;
  return { rows, merchantNPV: -npv((t) => rows[t - 1].merchantCost, o.years, o.merchantRate ?? o.rate, bonus), providerNPV: npv((t) => rows[t - 1].providerContribution, o.years, o.providerRate ?? o.rate, -bonus) };
}
/** Bisection solve for x in [lo, hi] such that f(x) = 0 (f monotone). */
export function solve(f, lo, hi, tol = 1e-9) { let a = lo, b = hi, fa = f(a); if (fa * f(b) > 0) return null; for (let i = 0; i < 200; i++) { const m = (a + b) / 2, fm = f(m); if (Math.abs(fm) < tol || b - a < tol) return m; if (fa * fm <= 0) b = m; else { a = m; fa = fm; } } return (a + b) / 2; }
/**
 * BATNA / ZOPA on a blended MDR.
 * merchant: {altEffRate (all-in rate of best alternative), switchingCost (one-off), termYears, valueAdd (annual value of this provider's extras, e.g. incremental sales)}
 * provider: {hurdle (minimum annual contribution)} — provider's reservation rate solves contribution(rate) = hurdle.
 */
export function zopa(s, p, prov, merchant, provider) {
  const V = p.volume, other = (rate) => merchantCost({ ...s, type: "mdr", rate }, p).net - V * rate; // non-rate costs net of incentives
  const merchantMax = merchant.altEffRate + ((merchant.switchingCost || 0) / Math.max(1, merchant.termYears || 1) + (merchant.valueAdd || 0) - other(0)) / V;
  const contrib = (rate) => providerContribution({ ...s, type: "mdr", rate }, p, prov).contribution - (provider.hurdle || 0);
  const providerMin = solve(contrib, -0.05, 0.2);
  const exists = providerMin != null && providerMin <= merchantMax;
  return { merchantMax, providerMin, exists, width: exists ? merchantMax - providerMin : null, mid: exists ? (merchantMax + providerMin) / 2 : null,
    surplusAt: (rate) => ({ merchant: (merchantMax - rate) * V, provider: contrib(rate) }) };
}
/** Concession planner: rank trades by value-to-receiver ÷ cost-to-giver (trade cheap-for-you, valuable-for-them first). */
export function rankConcessions(items) { return items.map((x) => ({ ...x, ratio: x.cost > 0 ? x.value / x.cost : Infinity, net: x.value - x.cost })).sort((a, b) => b.ratio - a.ratio); }
/** One-at-a-time sensitivity: f(params) → number; bumps each listed param by ±pct (relative) or ±abs. */
export function tornado(f, base, specs) {
  const b = f(base);
  return specs.map(({ key, label, rel, abs }) => { const d = abs ?? Math.abs(base[key]) * (rel ?? 0.1); const lo = f({ ...base, [key]: base[key] - d }), hi = f({ ...base, [key]: base[key] + d }); return { key, label: label || key, lo: lo - b, hi: hi - b, span: Math.abs(hi - lo) }; }).sort((x, y) => y.span - x.span);
}
export const bp = (r) => r * 10000;
