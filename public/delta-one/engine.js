// @ts-check
/* Simba Fund — Delta One exposure engine.
 *
 * Pure functions only: no DOM, no storage, no network. The dashboard (app.js) and the unit tests
 * (tests/delta-one.test.mjs) both use this file, so every number on screen comes from tested code.
 *
 * Conventions (all positions are seen from the DESK's side)
 *  - Signed market value (MV) is the position's dollar exposure: + long, − short.
 *  - Delta One products have a delta of 1 to their underlying, so dollar delta = MV.
 *  - Beta-adjusted delta = MV × beta to the reference index (S&P 500).
 *  - Gross = Σ|MV|, Net = Σ MV. Long = Σ MV>0, Short = Σ MV<0.
 *  - Futures notional = contracts × price × multiplier. It is exposure, not cash (cash posted is margin).
 *  - TRS: the long side receives the equity leg (price return + dividends) and pays the financing leg;
 *    the short side is the mirror image. Financing leg rate = benchmark + spreadBps (signed as agreed:
 *    a short client usually receives benchmark − spread, so the desk's long TRS carries a negative spread).
 *    Financing accrues ACT/360, dividends ACT/365, on the notional fixed at trade date (no resets).
 *  - P&L is unrealised, since entry, in USD.
 *  - Counterparty credit exposure (bilateral swaps only) = max(desk MTM with that counterparty − collateral held, 0).
 *    Futures are cleared and margined daily; ETFs and baskets are settled cash securities.
 */

/** @typedef {"ETF" | "Future" | "TRS" | "Basket"} Product */
/** @typedef {"Long" | "Short"} Side */
/**
 * @typedef {Object} Position
 * @property {string} id
 * @property {Product} product
 * @property {string} name
 * @property {string} underlying
 * @property {Side} side
 * @property {string} counterparty
 * @property {string} sector
 * @property {string} region
 * @property {number} entry
 * @property {number} mark
 * @property {number} [qty]         ETF shares or futures contracts.
 * @property {number} [multiplier]  Futures $ per index point (ES 50, NQ 20, RTY 50, MES 5).
 * @property {number} [notional]    TRS and basket: USD notional at entry.
 * @property {number} [beta]        Beta to the S&P 500. Default 1.
 * @property {number} [rate]        TRS financing benchmark, % a year (e.g. SOFR).
 * @property {number} [spreadBps]   TRS financing spread over the benchmark, bp a year (signed).
 * @property {number} [divYield]    TRS dividend yield on the reference, % a year.
 * @property {number} [days]        TRS days accrued since trade date.
 */
/**
 * @typedef {Object} Counterparty
 * @property {string} name
 * @property {string} type          e.g. "Hedge fund", "Clearing house".
 * @property {"Bilateral" | "Cleared" | "Cash"} kind
 * @property {number} [collateral]  Collateral held by the desk (USD), bilateral only.
 * @property {string} [rating]
 */

export const PRODUCTS = /** @type {Product[]} */ (["ETF", "Future", "TRS", "Basket"]);
export const PRODUCT_LABEL = { ETF: "ETFs", Future: "Index futures", TRS: "Total return swaps", Basket: "Equity baskets" };

const num = (v, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
export const sign = (/** @type {Side} */ side) => (side === "Short" ? -1 : 1);

/** Problems with a position (empty list = valid). */
export function validate(/** @type {Partial<Position>} */ p) {
  const e = [];
  if (!p.product || !PRODUCTS.includes(p.product)) e.push("Unknown product type.");
  if (!p.name) e.push("Missing name.");
  if (p.side !== "Long" && p.side !== "Short") e.push("Side must be Long or Short.");
  if (!(num(p.entry) > 0)) e.push("Entry price must be above zero.");
  if (!(num(p.mark) > 0)) e.push("Current price must be above zero.");
  if ((p.product === "ETF" || p.product === "Future") && !(num(p.qty) > 0)) e.push("Quantity must be above zero.");
  if (p.product === "Future" && !(num(p.multiplier) > 0)) e.push("Contract multiplier must be above zero.");
  if ((p.product === "TRS" || p.product === "Basket") && !(num(p.notional) > 0)) e.push("Notional must be above zero.");
  if (p.product === "TRS" && num(p.days) < 0) e.push("Days accrued can't be negative.");
  return e;
}

/** Futures notional = contracts × price × multiplier. */
export const futuresNotional = (contracts, price, multiplier) => contracts * price * multiplier;

/** Contracts to hedge a dollar exposure: Notional × β / (F × multiplier). */
export function hedgeContracts(notional, beta, futuresPrice, multiplier) {
  if (!(futuresPrice > 0) || !(multiplier > 0)) return NaN;
  return (notional * beta) / (futuresPrice * multiplier);
}

/** TRS legs from the holder's side: long receives equity + dividends and pays financing. */
export function trsLegs(/** @type {Position} */ p) {
  const s = sign(p.side), N = num(p.notional), days = num(p.days);
  const equity = s * N * (p.mark / p.entry - 1);
  const dividends = s * N * (num(p.divYield) / 100) * (days / 365);
  const financing = -s * N * ((num(p.rate) + num(p.spreadBps) / 100) / 100) * (days / 360);
  return { equity, dividends, financing, carry: dividends + financing, total: equity + dividends + financing };
}

/** Daily carry (dividends − financing) of a TRS, USD per calendar day. 0 for other products. */
export function dailyCarry(/** @type {Position} */ p) {
  if (p.product !== "TRS") return 0;
  return trsLegs({ ...p, days: 1, mark: p.entry }).carry;
}

/** Exposure and P&L of one position. */
export function positionMetrics(/** @type {Position} */ p) {
  const s = sign(p.side), beta = num(p.beta, 1);
  let gross = 0, pricePnl = 0, carry = 0;
  if (p.product === "ETF") {
    gross = num(p.qty) * p.mark;
    pricePnl = s * num(p.qty) * (p.mark - p.entry);
  } else if (p.product === "Future") {
    const m = num(p.multiplier, 1);
    gross = futuresNotional(num(p.qty), p.mark, m);
    pricePnl = s * num(p.qty) * (p.mark - p.entry) * m;
  } else if (p.product === "Basket") {
    gross = num(p.notional) * (p.mark / p.entry);
    pricePnl = s * num(p.notional) * (p.mark / p.entry - 1);
  } else if (p.product === "TRS") {
    const L = trsLegs(p);
    gross = num(p.notional) * (p.mark / p.entry);
    pricePnl = L.equity; carry = L.carry;
  }
  const mv = s * gross;
  return {
    id: p.id, name: p.name, product: p.product, side: p.side, underlying: p.underlying, counterparty: p.counterparty,
    sector: p.sector, region: p.region, beta,
    gross, mv, delta: mv, betaDelta: mv * beta, per1pct: mv * beta * 0.01,
    pricePnl, carry, pnl: pricePnl + carry,
  };
}

/** @param {ReturnType<typeof positionMetrics>[]} rows */
export function sumUp(rows) {
  const t = { gross: 0, net: 0, long: 0, short: 0, delta: 0, betaDelta: 0, per1pct: 0, pricePnl: 0, carry: 0, pnl: 0, count: rows.length };
  for (const r of rows) {
    t.gross += r.gross; t.net += r.mv; t.delta += r.delta; t.betaDelta += r.betaDelta; t.per1pct += r.per1pct;
    t.pricePnl += r.pricePnl; t.carry += r.carry; t.pnl += r.pnl;
    if (r.mv >= 0) t.long += r.mv; else t.short += r.mv;
  }
  return t;
}

/** Group metric rows by a field, keeping `order` first. Sorted by gross when no order is given. */
export function groupBy(rows, key, order = null) {
  const map = new Map((order || []).map((k) => [k, []]));
  for (const r of rows) { if (!map.has(r[key])) map.set(r[key], []); map.get(r[key]).push(r); }
  const out = [...map].filter(([, v]) => v.length).map(([k, v]) => ({ key: k, ...sumUp(v) }));
  return order ? out : out.sort((a, b) => b.gross - a.gross);
}

/** Product × counterparty matrix of gross exposure (and net), for the heatmap and the network. */
export function exposureMatrix(rows) {
  const cps = groupBy(rows, "counterparty").map((g) => g.key);
  const prods = PRODUCTS.filter((p) => rows.some((r) => r.product === p));
  const total = rows.reduce((a, r) => a + r.gross, 0);
  const cells = [];
  for (const c of cps) for (const p of prods) {
    const sub = rows.filter((r) => r.counterparty === c && r.product === p);
    if (!sub.length) continue;
    const t = sumUp(sub);
    cells.push({ counterparty: c, product: p, gross: t.gross, net: t.net, count: sub.length, share: total ? t.gross / total : 0 });
  }
  const max = cells.reduce((m, c) => Math.max(m, c.gross), 0);
  return { counterparties: cps, products: prods, cells, total, max };
}

/**
 * Counterparty credit view. Bilateral (TRS) only: MTM = desk P&L with that counterparty (+ = they owe the desk);
 * exposure = max(MTM − collateral, 0). Cleared and cash products report notional only.
 * @param {ReturnType<typeof positionMetrics>[]} rows
 * @param {Counterparty[]} cps
 */
export function counterpartyRisk(rows, cps) {
  return groupBy(rows, "counterparty").map((g) => {
    const info = cps.find((c) => c.name === g.key) || { name: g.key, type: "—", kind: "Cash" };
    const swaps = rows.filter((r) => r.counterparty === g.key && r.product === "TRS");
    const mtm = swaps.reduce((a, r) => a + r.pnl, 0);
    const collateral = info.kind === "Bilateral" ? num(info.collateral) : 0;
    return { ...g, info, mtm, collateral, credit: info.kind === "Bilateral" ? Math.max(mtm - collateral, 0) : 0 };
  });
}

/** Whole-book summary. `esPrice` converts beta-adjusted delta into E-mini S&P equivalents. */
export function bookSummary(book, { esPrice = 0, esMultiplier = 50 } = {}) {
  const rows = book.map(positionMetrics);
  const t = sumUp(rows);
  const byCp = groupBy(rows, "counterparty");
  return {
    rows,
    total: {
      ...t,
      netToGross: t.gross ? t.net / t.gross : 0,
      topCounterparty: byCp[0] ? { name: byCp[0].key, share: t.gross ? byCp[0].gross / t.gross : 0 } : null,
      esEquivalent: hedgeContracts(t.betaDelta, 1, esPrice, esMultiplier),
    },
    byProduct: groupBy(rows, "product", PRODUCTS),
    byCounterparty: byCp,
  };
}

/** Composition shares by a field (gross), largest first. */
export function composition(rows, key) {
  const g = groupBy(rows, key), tot = g.reduce((a, x) => a + x.gross, 0);
  return g.map((x) => ({ key: x.key, gross: x.gross, net: x.net, share: tot ? x.gross / tot : 0 }));
}

/**
 * Daily P&L of a book held constant, from market and idiosyncratic returns.
 * P&L_t = Σ MV_i × (β_i × r_mkt,t + ε_i,t) + carry_i × calendar days since the previous date.
 * @param {Position[]} book
 * @param {{date: string, mkt: number, idio: Record<string, number>}[]} days
 */
export function pnlHistory(book, days) {
  const rows = book.map((p) => ({ p, m: positionMetrics(p), carry: dailyCarry(p) }));
  let cum = 0, prev = null;
  return days.map((d) => {
    const cal = prev ? Math.round((Date.parse(d.date) - Date.parse(prev)) / 864e5) : 1;
    prev = d.date;
    const byProduct = Object.fromEntries(PRODUCTS.map((k) => [k, 0]));
    let daily = 0;
    for (const { p, m, carry } of rows) {
      const v = m.mv * (m.beta * d.mkt + num(d.idio[p.id])) + carry * cal;
      byProduct[p.product] += v; daily += v;
    }
    cum += daily;
    return { date: d.date, daily, cum, byProduct };
  });
}

/** Linear market shock: P&L if the S&P 500 moves by `move` (0.05 = +5%). */
export const shockPnl = (rows, move) => rows.reduce((a, r) => a + r.betaDelta * move, 0);
