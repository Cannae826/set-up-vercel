// @ts-check
/* Power Intelligence — deterministic models. Pure functions, unit-tested in tests/power.test.mjs.
 * Units: MW (power), MWh (energy), $/MWh (price), MMBtu/MWh (heat rate; = Btu/kWh ÷ 1000), $/MMBtu (fuel),
 * tCO2/MMBtu (emissions factor), $/tCO2 (carbon). One-hour dispatch intervals unless stated. USD throughout.
 * These are simplified educational models (labelled "Simulation" in the UI), never market observations. */

export const btuKwhToMmbtuMwh = (x) => x / 1000;
export const mmbtuMwhToBtuKwh = (x) => x * 1000;
export const mwhFrom = (mw, hours) => mw * hours;

/* ---------------- plant economics & spreads ---------------- */
/** Short-run marginal cost ($/MWh) = HR×fuel + VOM + HR×EF×carbon. */
export const marginalCost = (u) => u.heatRate * u.fuelPrice + (u.vom || 0) + u.heatRate * (u.ef || 0) * (u.carbonPrice || 0);
/** Gross spark spread ($/MWh) = power − HR × gas. */
export const sparkSpread = (power, hr, gas) => power - hr * gas;
/** Clean spark spread subtracts carbon cost: HR × EF × carbon price. */
export const cleanSparkSpread = (power, hr, gas, ef, carbon) => power - hr * gas - hr * ef * carbon;
/** Dark spread ($/MWh) for coal priced in $/MMBtu. */
export const darkSpread = (power, hr, coal) => power - hr * coal;
export function plantEconomics(p) {
  const hours = p.hours ?? 8760, gen = p.capMW * hours * p.cf; // MWh
  const fuelMMBtu = gen * p.heatRate, fuelCost = fuelMMBtu * p.fuelPrice, carbon = fuelMMBtu * (p.ef || 0) * (p.carbonPrice || 0);
  const vom = gen * (p.vom || 0), revenue = gen * p.power, fixed = p.capMW * 1000 * (p.fixedKwYr || 0);
  const breakeven = p.heatRate * p.fuelPrice + (p.vom || 0) + p.heatRate * (p.ef || 0) * (p.carbonPrice || 0);
  const varMargin = revenue - fuelCost - carbon - vom;
  return { gen, fuelMMBtu, fuelCost, carbon, vom, revenue, fixed, grossSpark: sparkSpread(p.power, p.heatRate, p.fuelPrice), varMarginPerMWh: p.power - breakeven, varMargin, breakeven, contribution: varMargin - fixed };
}

/* ---------------- power balance ---------------- */
/** Generation = Demand + Net exports + Net storage charging + Losses. Residual > 0 → surplus, < 0 → shortfall. */
export function powerBalance(b) {
  const required = b.demand + (b.exports - b.imports) + (b.charge - b.discharge) + b.losses;
  const residual = b.generation - required;
  return { required, residual, surplus: Math.max(0, residual), shortfall: Math.max(0, -residual), adjustment: -residual };
}

/* ---------------- merit-order dispatch (single region, unconstrained) ---------------- */
/**
 * @param {{name:string, tech:string, cap:number, avail:number, heatRate:number, fuelPrice:number, vom:number, ef:number, carbonPrice:number}[]} units
 * @param {number} demand MW
 * @param {number} [netImports] MW served by imports (price-taking, reduces residual demand)
 * Price convention: the clearing price is the marginal cost of the last (most expensive) dispatched unit.
 * If available capacity is insufficient, unserved demand is reported and the price is null (no cap is substituted).
 */
export function dispatch(units, demand, netImports = 0) {
  const residual = demand - netImports;
  const stack = units.map((u, i) => ({ ...u, i, available: Math.max(0, u.cap * u.avail), mc: marginalCost(u) }))
    .sort((a, b) => a.mc - b.mc || a.i - b.i);
  let left = Math.max(0, residual), cum = 0, marginal = null, cost = 0;
  const steps = stack.map((u) => {
    const g = Math.min(u.available, left); left -= g; cost += g * u.mc;
    const s = { name: u.name, tech: u.tech, mc: u.mc, available: u.available, from: cum, to: cum + u.available, dispatched: g };
    cum += u.available; if (g > 0) marginal = s; return s;
  });
  const unserved = left > 1e-9 ? left : 0;
  const mix = {}; for (const s of steps) if (s.dispatched > 0) mix[s.tech] = (mix[s.tech] || 0) + s.dispatched;
  return { residual, steps, marginal: unserved ? null : marginal, price: unserved || residual <= 0 ? null : marginal?.mc ?? null, cost, unserved, mix, capacity: cum, exportsNeeded: residual < 0 ? -residual : 0 };
}

/* ---------------- two-node LMP (lossless DC, one line) ---------------- */
/** Least-cost dispatch for flow f (B→A). Feasible f ∈ [lo, hi]; cost(f) is linear so the optimum is at a bound. */
export function twoNodeSolve(n) {
  const L = Math.max(0, n.lineCap), dA = n.dA, dB = n.dB || 0;
  const lo = Math.max(-L, dA - n.capA, -dB), hi = Math.min(L, dA, n.capB - dB);
  if (lo > hi + 1e-9) return null;
  const slope = n.mcB - n.mcA, f = slope < 0 ? hi : slope > 0 ? lo : Math.min(Math.max(0, lo), hi);
  const gA = dA - f, gB = dB + f;
  return { f, gA, gB, cost: gA * n.mcA + gB * n.mcB };
}
/**
 * LMP convention: the incremental cost of serving 1 more MW of demand at that node (upward derivative, δ = 1e-3 MW).
 * At a binding limit this picks the price of the resource that would actually serve the next MW; if no resource can,
 * the price is null (scarcity). Congestion rent = (LMP_A − LMP_B) × flow(B→A).
 */
export function twoNode(n) {
  const base = twoNodeSolve(n); if (!base) return { feasible: false, shortfall: Math.max(0, n.dA + (n.dB || 0) - n.capA - n.capB), shortfallA: Math.max(0, n.dA - n.capA - Math.min(n.lineCap, Math.max(0, n.capB - (n.dB || 0)))) };
  const d = 1e-3, inc = (k) => { const s = twoNodeSolve({ ...n, [k]: (n[k] || 0) + d }); return s ? Math.round(((s.cost - base.cost) / d) * 1e6) / 1e6 : null; };
  const lmpA = inc("dA"), lmpB = inc("dB"), binding = Math.abs(Math.abs(base.f) - n.lineCap) < 1e-9 && n.lineCap > 0;
  return { feasible: true, ...base, binding, lmpA, lmpB, spread: lmpA != null && lmpB != null ? lmpA - lmpB : null, rent: lmpA != null && lmpB != null ? (lmpA - lmpB) * base.f : null };
}

/* ---------------- duck curve & battery (rule-based) ---------------- */
/**
 * Hourly (24) system with optional battery. Battery: power P (MW), energy E (MWh), round-trip efficiency η split as
 * √η on charge and discharge; SOC(t+1) = SOC(t) + c·√η − d/√η, 0 ≤ SOC ≤ E, 0 ≤ c,d ≤ P, never both in one hour.
 * Rule: charge from renewable surplus first, then in the k lowest net-load hours; discharge in the k highest
 * net-load hours (k = ceil(E/P)). Flexible demand: `addMWh` is NEW load spread over 10:00–15:00; `shiftMWh` is MOVED
 * from 17:00–21:00 to 10:00–15:00 (total energy unchanged).
 */
export function duckCurve(o) {
  const H = 24, mid = [10, 11, 12, 13, 14, 15], eve = [17, 18, 19, 20, 21];
  const demand = o.demand.slice();
  for (const h of mid) demand[h] += (o.addMWh || 0) / mid.length;
  const shift = Math.min(o.shiftMWh || 0, eve.reduce((a, h) => a + demand[h] * 0.5, 0));
  for (const h of eve) demand[h] -= shift / eve.length; for (const h of mid) demand[h] += shift / mid.length;
  const ren = demand.map((_, h) => (o.solar[h] || 0) + (o.wind[h] || 0));
  const net = demand.map((d, h) => d - ren[h]);
  const P = o.batP || 0, E = o.batE || 0, eta = o.batEff ?? 0.85, ec = Math.sqrt(eta), ed = Math.sqrt(eta);
  const k = P > 0 && E > 0 ? Math.min(H / 2, Math.ceil(E / P)) : 0;
  const order = net.map((v, h) => [v, h]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const chargeH = new Set(order.slice(0, k)), dischargeH = new Set(order.slice(H - k));
  let soc = E * (o.socStart ?? 0.5); const socArr = [], charge = [], discharge = [], curtail = [], adj = [];
  for (let h = 0; h < H; h++) {
    const surplus = Math.max(0, -net[h]); let c = 0, dch = 0;
    if (surplus > 0 || (chargeH.has(h) && !dischargeH.has(h))) c = Math.min(P, (E - soc) / ec, surplus > 0 ? surplus : P);
    else if (dischargeH.has(h)) dch = Math.min(P, soc * ed, Math.max(0, net[h]));
    soc = Math.min(E, Math.max(0, soc + c * ec - dch / ed));
    const a = net[h] + c - dch; // conventional generation requirement before curtailment
    curtail.push(Math.max(0, -a)); adj.push(Math.max(0, a)); charge.push(c); discharge.push(dch); socArr.push(soc);
  }
  let ramp = 0, rampAt = null; for (let h = 3; h < H; h++) { const r = adj[h] - adj[h - 3]; if (r > ramp) { ramp = r; rampAt = h; } }
  return { demand, ren, net, adj, charge, discharge, soc: socArr, curtail, totalCurtail: curtail.reduce((a, b) => a + b, 0), peak: Math.max(...adj), ramp3h: ramp, rampEnd: rampAt, socStart: E * (o.socStart ?? 0.5) };
}

/* ---------------- AI data center electricity ---------------- */
/** Facility demand = IT × PUE (peak); average = IT × utilisation × PUE; energy = average × hours. */
export function dataCenter(d) {
  const peakMW = d.itMW * d.pue, avgMW = d.itMW * d.util * d.pue, mwh = avgMW * d.hours;
  const energy = mwh * d.price, transmission = mwh * (d.transmission || 0);
  const demandCharges = peakMW * 1000 * (d.demandKwMonth || 0) * 12, capacity = peakMW * (d.capacityMwDay || 0) * 365, backup = peakMW * 1000 * (d.backupKwYr || 0);
  const total = energy + transmission + demandCharges + capacity + backup;
  return { peakMW, avgMW, mwh, energy, transmission, demandCharges, capacity, backup, total, delivered: mwh ? total / mwh : null, perDollar: mwh };
}

/* ---------------- trading & hedging ---------------- */
/** Virtual bids: INC (virtual supply) earns DA − RT; DEC (virtual demand) earns RT − DA. Per MWh × Q. */
export const virtualPnl = (side, q, da, rt) => (side === "inc" ? q * (da - rt) : q * (rt - da));
/** Heat-rate call option payoff ($/MWh): max(P − K_HR × G − adder, 0). */
export const heatRateCall = (power, gas, strikeHr, adder = 0) => Math.max(power - strikeHr * gas - adder, 0);
/** FTR payoff: MW × (sink congestion price − source congestion price) per hour. */
export const ftrPayoff = (mw, sink, source, hours = 1) => mw * (sink - source) * hours;
/**
 * Consumer hedge (long hub forward, financially settled against hub DA).
 * Physical: expected volume at nodal DA (hub DA + basis), deviation (actual − expected) at nodal RT (hub RT + basis).
 */
export function consumerHedge(h) {
  const physical = h.expected * (h.da + h.basis) + (h.actual - h.expected) * (h.rt + h.basis);
  const payoff = h.hedgeVol * (h.da - h.fwd);
  return { physical, payoff, effective: physical - payoff, unhedged: physical, residualVol: h.actual - h.hedgeVol, basisExposure: h.actual * h.basis, effectivePerMWh: h.actual ? (physical - payoff) / h.actual : null };
}
/** Generator hedge: short power forward Q MWh at Fp, long gas forward Q × HR MMBtu at Fg (hedge ratio = heat rate). */
export function generatorHedge(g) {
  const gasQty = g.q * g.heatRate, spotMargin = g.q * (g.power - g.heatRate * g.gas);
  const hedgePnl = g.q * (g.fwdPower - g.power) + gasQty * (g.gas - g.fwdGas);
  return { gasQty, ratio: g.heatRate, spotMargin, hedgePnl, locked: spotMargin + hedgePnl, lockedPerMWh: g.fwdPower - g.heatRate * g.fwdGas };
}

/* ---------------- project finance ---------------- */
export const npv = (rate, cfs) => cfs.reduce((a, c, t) => a + c / (1 + rate) ** (t + 1), 0);
/** IRR by bisection on the first sign change of NPV over [−99%, 200%]; null if none. */
export function irr(cfs) {
  const f = (r) => cfs.reduce((a, c, t) => a + c / (1 + r) ** t, 0);
  let lo = -0.99, flo = f(lo), hi = null;
  for (let r = -0.9; r <= 2.0001; r += 0.01) { const v = f(r); if (Math.sign(v) !== Math.sign(flo)) { hi = r; break; } lo = r; flo = v; }
  if (hi === null) return null;
  for (let i = 0; i < 200; i++) { const m = (lo + hi) / 2, v = f(m); if (Math.sign(v) === Math.sign(flo)) { lo = m; flo = v; } else hi = m; }
  return (lo + hi) / 2;
}
export const annuity = (pv, r, n) => (r === 0 ? pv / n : (pv * r) / (1 - (1 + r) ** -n));
/**
 * Annual model. Construction: capex spent evenly over `buildYears`; debt drawn pro rata (debtPct); interest during
 * construction (IDC) accrues on the opening + half the year's draw and is capitalised into debt (and depreciable cost).
 * Operations: revenue = MWh × price (PPA price for ppaYears, then merchant); opex = MWh × (fuel + VOM) + fixed;
 * tax = max(0, rate × (EBITDA − depreciation − interest)) for equity, without interest for the unlevered project
 * (no loss carry-forward); straight-line depreciation over `life`.
 * Project (unlevered) CF: −capex in construction; EBITDA − unlevered tax − maintenance capex in operation.
 * Equity CF: −equity share of capex; CFADS − debt service. CFADS = EBITDA − levered tax − maintenance capex.
 */
export function projectFinance(p) {
  const B = p.buildYears, capex = p.capex, draw = capex / B;
  let debt = 0, idc = 0; const projCF = [], eqCF = [], rows = [];
  for (let y = 1; y <= B; y++) {
    const dDraw = draw * p.debtPct, interest = (debt + dDraw / 2) * p.rate; idc += interest; debt += dDraw + interest;
    projCF.push(-draw); eqCF.push(-draw * (1 - p.debtPct));
    rows.push({ year: y, phase: "build", capex: draw, debtDraw: dDraw, idc: interest, debtBal: debt });
  }
  const mwh = p.capMW * 8760 * p.cf, dep = (capex + idc) / p.life, pay = p.amort === "straight" ? null : annuity(debt, p.rate, p.tenor);
  let bal = debt; const dscr = [];
  for (let k = 1; k <= p.life; k++) {
    const price = k <= p.ppaYears ? p.ppaPrice : p.merchantPrice, revenue = mwh * price;
    const opex = mwh * (p.fuelMWh + p.vom) + p.capMW * 1000 * p.fixedKwYr, ebitda = revenue - opex;
    const interest = k <= p.tenor ? bal * p.rate : 0, principal = k <= p.tenor ? (pay == null ? debt / p.tenor : pay - interest) : 0;
    const taxL = Math.max(0, (ebitda - dep - interest) * p.tax), taxU = Math.max(0, (ebitda - dep) * p.tax);
    const cfads = ebitda - taxL - p.maintCapex, ds = interest + principal;
    bal = Math.max(0, bal - principal);
    projCF.push(ebitda - taxU - p.maintCapex); eqCF.push(cfads - ds);
    if (ds > 0) dscr.push(cfads / ds);
    rows.push({ year: B + k, phase: "operate", price, revenue, opex, ebitda, dep, interest, principal, taxL, cfads, ds, dscr: ds > 0 ? cfads / ds : null, debtBal: bal, projCF: projCF[projCF.length - 1], eqCF: eqCF[eqCF.length - 1] });
  }
  return { rows, mwh, idc, debtAtCod: debt, projCF, eqCF, projectNPV: npv(p.discount, projCF), projectIRR: irr(projCF), equityIRR: irr(eqCF), minDSCR: dscr.length ? Math.min(...dscr) : null, avgDSCR: dscr.length ? dscr.reduce((a, b) => a + b, 0) / dscr.length : null };
}
/** Flat price (PPA and merchant) at which project NPV = 0 at the discount rate (bisection). */
export function breakevenPrice(p) {
  const f = (x) => projectFinance({ ...p, ppaPrice: x, merchantPrice: x }).projectNPV;
  let lo = -500, hi = 2000; if (f(lo) > 0 || f(hi) < 0) return null;
  for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; }
  return (lo + hi) / 2;
}

/* ---------------- risk (empirical; no distributional assumption) ---------------- */
/** Empirical quantile with linear interpolation. */
export function quantile(xs, q) { const a = xs.filter(Number.isFinite).sort((x, y) => x - y); if (!a.length) return null; const p = (a.length - 1) * q, i = Math.floor(p); return a[i] + (a[Math.min(i + 1, a.length - 1)] - a[i]) * (p - i); }
/** Loss-side VaR / expected shortfall at level α for a vector of losses (positive = loss). */
export function varEs(losses, alpha = 0.95) {
  const v = quantile(losses, alpha); if (v == null) return null;
  const tail = losses.filter((x) => x >= v); return { var: v, es: tail.reduce((a, b) => a + b, 0) / tail.length, n: losses.length };
}
export function stats(xs) {
  const a = xs.filter(Number.isFinite); const n = a.length; if (!n) return null;
  const m = a.reduce((s, x) => s + x, 0) / n, sd = Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / Math.max(1, n - 1));
  const skew = sd ? a.reduce((s, x) => s + ((x - m) / sd) ** 3, 0) / n : 0;
  return { n, mean: m, sd, min: Math.min(...a), max: Math.max(...a), skew, negatives: a.filter((x) => x < 0).length, zeros: a.filter((x) => x === 0).length };
}

/* ---------------- New York local time (NYISO publishes Eastern prevailing time) ---------------- */
/** US DST: from the second Sunday in March 02:00 local standard time to the first Sunday in November 02:00 local daylight time. */
export function isNyDst(y, m, d, h) {
  const nthSunday = (mon, n) => { const first = new Date(Date.UTC(y, mon - 1, 1)).getUTCDay(); return 1 + ((7 - first) % 7) + 7 * (n - 1); };
  const start = nthSunday(3, 2), end = nthSunday(11, 1);
  if (m < 3 || m > 11) return false; if (m > 3 && m < 11) return true;
  if (m === 3) return d > start || (d === start && h >= 2);
  return d < end || (d === end && h < 2); // 01:00–01:59 on the fall-back day occurs twice: default to the first (EDT); callers mark the repeat as EST
}
/** "MM/DD/YYYY HH:MM[:SS]" Eastern prevailing time + zone ("EDT"/"EST") → UTC ms. */
export function nyToUtc(stamp, zone) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})(?::(\d{2}))?/.exec(stamp); if (!m) return NaN;
  const [y, mo, d, h, mi, s] = [+m[3], +m[1], +m[2], +m[4], +m[5], +(m[6] || 0)];
  const dst = zone ? zone === "EDT" : isNyDst(y, mo, d, h);
  return Date.UTC(y, mo - 1, d, h, mi, s) + (dst ? 4 : 5) * 3600000;
}
