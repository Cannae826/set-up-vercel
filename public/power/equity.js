// @ts-check
/* Power Equity Intelligence — deterministic models (unit-tested in tests/power-equity.test.mjs).
 * Every output is either computed from sourced inputs or from user/hypothetical assumptions shown in the UI.
 * Nothing here predicts a stock price or produces a buy/sell signal. */

/* ---------------- ownership & physical exposure ---------------- */
/**
 * Attributable MW = Σ generator capacity × ownership share, using only ownership records effective at `asOf`
 * (point-in-time: from ≤ asOf < to). Joint ventures are split; no owner receives 100% unless the record says so.
 * @param {{id:string, capMW:number}[]} gens  @param {{gen:string, owner:string, pct:number, from:string, to?:string|null, source:string}[]} own
 */
export function attributableMW(gens, own, owner, asOf) {
  const cap = new Map(gens.map((g) => [g.id, g.capMW])); let mw = 0; const detail = [], warnings = [];
  const byGen = new Map(); for (const o of own) if (o.from <= asOf && (!o.to || asOf < o.to)) (byGen.get(o.gen) || byGen.set(o.gen, []).get(o.gen)).push(o);
  for (const [g, rs] of byGen) { const tot = rs.reduce((a, r) => a + r.pct, 0); if (tot > 1 + 1e-9) warnings.push(`${g}: ownership sums to ${(tot * 100).toFixed(1)}%`); }
  for (const o of own) if (o.owner === owner && o.from <= asOf && (!o.to || asOf < o.to) && cap.has(o.gen)) { const a = cap.get(o.gen) * o.pct; mw += a; detail.push({ gen: o.gen, pct: o.pct, mw: a, source: o.source }); }
  return { mw, detail, warnings };
}
/** Count facilities without double-counting buildings that sit inside a campus (IM3 `campus` link). */
export function dedupeFacilities(rows) { return rows.filter((r) => r.campus == null); }
/** Probability-weighted incremental load: Σ facility MW × p (p user-defined; null p → excluded and reported). */
export function expectedLoad(projects) {
  let mw = 0, excluded = 0; for (const p of projects) { if (p.mw == null || p.p == null) { excluded++; continue; } mw += p.mw * p.p; }
  return { mw, excluded };
}

/* ---------------- business-model sensitivity (separate models) ---------------- */
/** Merchant generator: ΔRevenue = gen × (1 − power hedge) × ΔP; ΔFuel = gas gen × HR × (1 − gas hedge) × ΔG. MWh, $/MWh, MMBtu/MWh, $/MMBtu. */
export function merchant(i) {
  const dRev = i.genMWh * (1 - i.powerHedge) * i.dPower + (i.capacityMW || 0) * (i.dCapacityMWDay || 0) * 365;
  const dFuel = i.gasGenMWh * i.heatRate * (1 - i.gasHedge) * i.dGas;
  return { dRevenue: dRev, dFuel, dEBITDA: dRev - dFuel - (i.dOpex || 0) };
}
/** Regulated utility: earnings = rate base × equity ratio × allowed ROE; lag delays recovery of new investment. Wholesale prices do not enter. */
export function regulated(i) {
  const base = i.rateBase * i.equityRatio * i.roe;
  const newRB = i.rateBase + i.capex * (1 - i.lagShare);
  const after = newRB * i.equityRatio * (i.roe + (i.dRoe || 0)) - i.capex * i.lagShare * (i.debtCost + (i.dRate || 0)) * (1 - i.equityRatio);
  return { netIncome: base, netIncomeAfter: after, dNetIncome: after - base };
}
/** Gas producer: ΔRevenue = production × (1 − hedge) × ΔP (MMBtu, $/MMBtu). */
export const gasProducer = (i) => { const d = i.production * (1 - i.hedge) * i.dGas; return { dRevenue: d, dEBITDA: d }; };
/** Pipeline: contracted (take-or-pay) revenue fixed; uncontracted share moves with volume × tariff. */
export const midstream = (i) => { const d = i.volume * i.dVolumePct * (1 - i.contracted) * i.tariff; return { dRevenue: d, dEBITDA: d * i.margin }; };
/** Equipment maker: Δorders → revenue via backlog conversion within the year → EBITDA at the operating margin. */
export const equipment = (i) => { const dRev = i.dOrders * i.conversion; return { dRevenue: dRev, dEBITDA: dRev * i.margin }; };
/** Data-center operator: power cost change on unhedged MWh; lease/compute revenue change. */
export const dcOperator = (i) => { const dCost = i.mwh * (1 - i.hedge) * i.dPower; const dRev = i.revenue * i.dRevenuePct; return { dRevenue: dRev, dCost, dEBITDA: dRev - dCost }; };

/** EV → equity bridge. Not a price forecast: shows mechanical value change under a held multiple. */
export function evBridge(i) {
  const ev = i.ebitda * i.multiple, eq = ev - i.netDebt - (i.otherClaims || 0);
  return { ev, equity: eq, perShare: i.shares ? eq / i.shares : null };
}
/** Tornado: vary each input by ±pct of base (or by provided low/high) and rank by output swing. */
export function tornado(fn, base, keys, pct = 0.2) {
  const y0 = fn(base);
  return keys.map((k) => { const lo = fn({ ...base, [k]: base[k] * (1 - pct) }), hi = fn({ ...base, [k]: base[k] * (1 + pct) }); return { key: k, low: lo - y0, high: hi - y0, swing: Math.abs(hi - lo) }; }).sort((a, b) => b.swing - a.swing);
}

/* ---------------- screener ---------------- */
/** z-scores within peer group; winsorised at ±3; missing values stay missing (never zero). */
export function zscores(values) {
  const v = values.filter(Number.isFinite); if (v.length < 2) return values.map((x) => (Number.isFinite(x) ? 0 : null));
  const m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)) || 1;
  return values.map((x) => (Number.isFinite(x) ? Math.max(-3, Math.min(3, (x - m) / sd)) : null));
}
/**
 * rows: [{ticker, group, factors:{name:value}}]; factors: {name:{weight, dir:+1|-1}}.
 * Score = Σ w·dir·z / Σ w over AVAILABLE factors only; coverage = available weight / total weight.
 */
export function screen(rows, factors) {
  const names = Object.keys(factors), out = rows.map((r) => ({ ...r, z: {}, score: null, coverage: 0 }));
  const groups = [...new Set(rows.map((r) => r.group))];
  for (const g of groups) { const idx = out.map((r, i) => (r.group === g ? i : -1)).filter((i) => i >= 0); for (const n of names) { const zs = zscores(idx.map((i) => out[i].factors[n])); idx.forEach((i, j) => (out[i].z[n] = zs[j])); } }
  const totW = names.reduce((a, n) => a + Math.abs(factors[n].weight), 0) || 1;
  for (const r of out) { let s = 0, w = 0; for (const n of names) { const z = r.z[n], fw = Math.abs(factors[n].weight); if (z == null || !fw) continue; s += fw * factors[n].dir * z; w += fw; } r.score = w ? s / w : null; r.coverage = w / totW; }
  return out;
}

/* ---------------- backtesting & event study (data-gated) ---------------- */
export function perf(rets, periodsPerYear = 252, rf = 0) {
  const n = rets.length; if (!n) return null;
  let eq = 1, peak = 1, mdd = 0; const curve = rets.map((r) => { eq *= 1 + r; peak = Math.max(peak, eq); mdd = Math.min(mdd, eq / peak - 1); return eq; });
  const mean = rets.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1));
  return { cumulative: eq - 1, annualized: eq ** (periodsPerYear / n) - 1, vol: sd * Math.sqrt(periodsPerYear), sharpe: sd ? ((mean - rf / periodsPerYear) / sd) * Math.sqrt(periodsPerYear) : null, maxDrawdown: mdd, curve };
}
/** One-way turnover between weight vectors and cost in return terms (bps per unit traded). */
export function turnover(prev, next, costBps = 10) {
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]); let t = 0; for (const k of keys) t += Math.abs((next[k] || 0) - (prev[k] || 0));
  return { turnover: t / 2, cost: (t * costBps) / 10000 };
}
/** Simple returns from an ascending [[date, price]] series. */
export const returns = (s) => s.slice(1).map((p, i) => [p[0], p[1] / s[i][1] - 1]);
/**
 * Market-adjusted event study. Event day = first trading day ON/AFTER the event date; if the announcement is at/after
 * 16:00 New York time, the event day is the NEXT trading day. AR = r_stock − r_benchmark. CAR over [pre, post] trading days.
 */
export function eventStudy(stock, bench, event, pre = 0, post = 1) {
  const b = new Map(bench), days = stock.map((x) => x[0]);
  let i = days.findIndex((d) => d >= event.date); if (i < 0) return null;
  if (event.afterClose && days[i] === event.date) i++;
  if (i >= days.length) return null;
  const win = []; for (let k = i - pre; k <= i + post; k++) if (k >= 0 && k < stock.length && b.has(days[k])) win.push({ day: days[k], k: k - i, r: stock[k][1], rb: b.get(days[k]), ar: stock[k][1] - b.get(days[k]) });
  return { eventDay: days[i], window: win, car: win.reduce((a, w) => a + w.ar, 0), complete: win.length === pre + post + 1 };
}
/** Rolling Pearson correlation and OLS beta of y on x over aligned observations (window n). */
export function rolling(x, y, n) {
  const out = []; for (let i = n - 1; i < x.length; i++) { const xs = x.slice(i - n + 1, i + 1), ys = y.slice(i - n + 1, i + 1), mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n; let sxy = 0, sxx = 0, syy = 0; for (let j = 0; j < n; j++) { sxy += (xs[j] - mx) * (ys[j] - my); sxx += (xs[j] - mx) ** 2; syy += (ys[j] - my) ** 2; } out.push({ i, corr: sxy / Math.sqrt(sxx * syy), beta: sxy / sxx }); }
  return out;
}

/* ---------------- SEC XBRL extraction (point-in-time aware) ---------------- */
/** Tags tried in order for each concept (US GAAP; IFRS fallbacks for foreign filers). */
export const CONCEPTS = {
  revenue: ["us-gaap:Revenues", "us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax", "us-gaap:SalesRevenueNet", "ifrs-full:Revenue"],
  operatingIncome: ["us-gaap:OperatingIncomeLoss", "ifrs-full:ProfitLossFromOperatingActivities"],
  netIncome: ["us-gaap:NetIncomeLoss", "ifrs-full:ProfitLoss"],
  eps: ["us-gaap:EarningsPerShareDiluted", "ifrs-full:DilutedEarningsLossPerShare"],
  da: ["us-gaap:DepreciationDepletionAndAmortization", "us-gaap:DepreciationAndAmortization", "us-gaap:DepreciationAmortizationAndAccretionNet", "ifrs-full:DepreciationAndAmortisationExpense"],
  ocf: ["us-gaap:NetCashProvidedByUsedInOperatingActivities", "ifrs-full:CashFlowsFromUsedInOperatingActivities"],
  capex: ["us-gaap:PaymentsToAcquirePropertyPlantAndEquipment", "us-gaap:PaymentsToAcquireProductiveAssets", "ifrs-full:PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities"],
  cash: ["us-gaap:CashAndCashEquivalentsAtCarryingValue", "us-gaap:CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents", "ifrs-full:CashAndCashEquivalents"],
  debt: ["us-gaap:LongTermDebt", "us-gaap:LongTermDebtNoncurrent", "us-gaap:DebtInstrumentCarryingAmount", "ifrs-full:NoncurrentPortionOfNoncurrentBorrowings"],
  shares: ["dei:EntityCommonStockSharesOutstanding"],
};
/**
 * From SEC companyfacts JSON, take annual values reported on 10-K / 20-F / 40-F (fp = FY). Duration facts must span
 * 350–380 days; instants are taken at fiscal year end. For each period end, keep the EARLIEST filing (first-reported,
 * point-in-time) and also record whether a later filing revised it.
 */
export function annualFacts(json, concept, years = 6) {
  for (const tag of CONCEPTS[concept]) {
    const [ns, name] = tag.split(":"), units = json?.facts?.[ns]?.[name]?.units; if (!units) continue;
    const unit = Object.keys(units).find((u) => /^USD$|USD\/shares|^shares$/.test(u)) || Object.keys(units)[0];
    const facts = units[unit].filter((f) => ["10-K", "20-F", "40-F", "10-K/A", "20-F/A"].includes(f.form) && (f.fp === "FY" || concept === "shares"));
    const by = new Map();
    for (const f of facts) {
      if (f.start) { const d = (Date.parse(f.end) - Date.parse(f.start)) / 86400000; if (d < 350 || d > 380) continue; }
      const k = f.end, cur = by.get(k);
      if (!cur) by.set(k, { end: f.end, val: f.val, filed: f.filed, form: f.form, accn: f.accn, revised: false });
      else if (f.filed < cur.filed) by.set(k, { ...cur, end: f.end, val: f.val, filed: f.filed, form: f.form, accn: f.accn, revised: cur.revised || cur.val !== f.val });
      else if (f.val !== cur.val) cur.revised = true;
    }
    const rows = [...by.values()].sort((a, b) => (a.end < b.end ? -1 : 1)).slice(-years);
    if (rows.length) return { tag, unit, rows };
  }
  return null;
}
