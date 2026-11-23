// @ts-check
/* Simba Fund — Delta One exposure engine.
 *
 * Pure functions only: no DOM, no storage, no network. The dashboard (app.js) and the unit tests
 * (tests/delta-one.test.mjs) both use this file, so every number on screen comes from tested code,
 * and every view (3D network, 3D heatmap, 2D charts, tables) is computed from the same rows.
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
 *  - A CLIENT is the economic relationship (e.g. a hedge fund group). A COUNTERPARTY is the legal entity
 *    the desk faces (a client's fund vehicle, a clearing house, an executing broker). Client trades carry
 *    both; the desk's own hedges carry a counterparty only.
 *  - Counterparty credit (bilateral swaps only): MTM = desk P&L on swaps with that legal entity (+ = it owes
 *    the desk); add-on = z × σ × √(h/252) × |net β-adjusted swap delta| (10-day, 99% by default);
 *    stressed exposure = max(MTM + add-on − collateral × (1 − haircut), 0); expected loss = exposure × LGD.
 *    Futures are cleared and margined daily; ETFs and baskets are settled cash securities (no credit line).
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
 * @property {string} counterparty  Legal entity the desk faces.
 * @property {string|null} [client] Economic client (null for the desk's own hedges).
 * @property {"Client"|"Hedge"} [purpose]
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
 * @property {string} type
 * @property {"Bilateral" | "Cleared" | "Cash"} kind
 * @property {string|null} [client]  Client group this legal entity belongs to (null for market counterparties).
 * @property {number} [collateral]   Collateral (initial margin) held by the desk, USD.
 * @property {string} [rating]
 */
/** @typedef {{ name: string, category: string }} Client */

export const PRODUCTS = /** @type {Product[]} */ (["ETF", "Future", "TRS", "Basket"]);
export const PRODUCT_LABEL = { ETF: "ETFs", Future: "Index futures", TRS: "Total return swaps", Basket: "Equity baskets" };
export const CATEGORIES = [
  "Hedge Funds", "Pension Funds", "Asset Managers", "Sovereign Wealth Funds", "Insurance Companies",
  "Banks and Broker-Dealers", "ETFs and Investment Funds", "Family Offices", "Other Institutional Investors",
];
export const Z99 = 2.326;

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
  if (p.purpose === "Client" && !p.client) e.push("Client trades need a client.");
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
    client: p.client ?? null, purpose: p.purpose ?? (p.client ? "Client" : "Hedge"),
    sector: p.sector, region: p.region, beta,
    gross, mv, delta: mv, betaDelta: mv * beta, per1pct: mv * beta * 0.01,
    pricePnl, carry, pnl: pricePnl + carry,
  };
}
/** @typedef {ReturnType<typeof positionMetrics>} Row */

/** @param {Row[]} rows */
export function sumUp(rows) {
  const t = { gross: 0, net: 0, long: 0, short: 0, delta: 0, betaDelta: 0, per1pct: 0, pricePnl: 0, carry: 0, pnl: 0, count: rows.length };
  for (const r of rows) {
    t.gross += r.gross; t.net += r.mv; t.delta += r.delta; t.betaDelta += r.betaDelta; t.per1pct += r.per1pct;
    t.pricePnl += r.pricePnl; t.carry += r.carry; t.pnl += r.pnl;
    if (r.mv >= 0) t.long += r.mv; else t.short += r.mv;
  }
  return t;
}

/** Group rows by a field (or a function), keeping `order` first. Sorted by gross when no order is given. */
export function groupBy(rows, key, order = null) {
  const get = typeof key === "function" ? key : (r) => r[key];
  const map = new Map((order || []).map((k) => [k, []]));
  for (const r of rows) { const k = get(r); if (k == null) continue; if (!map.has(k)) map.set(k, []); map.get(k).push(r); }
  const out = [...map].filter(([, v]) => v.length).map(([k, v]) => ({ key: k, ...sumUp(v) }));
  return order ? out : out.sort((a, b) => b.gross - a.gross);
}

/** Herfindahl index of shares (0..1): 1 = all in one name. */
export function hhi(values) {
  const tot = values.reduce((a, v) => a + Math.abs(v), 0);
  return tot ? values.reduce((a, v) => a + (Math.abs(v) / tot) ** 2, 0) : 0;
}

/* ---------- scenario ---------- */

/** The book after an equity market move: every mark moves by β × move (0.05 = +5%). Linear, Delta One. */
export function scenarioBook(book, move) {
  if (!move) return book;
  return book.map((p) => ({ ...p, mark: p.mark * (1 + num(p.beta, 1) * move) }));
}

/** Linear market shock: P&L if the S&P 500 moves by `move`. Equals P&L(scenarioBook) − P&L(book). */
export const shockPnl = (rows, move) => rows.reduce((a, r) => a + r.betaDelta * move, 0);

/** 1-day parametric VaR on beta-adjusted delta only: z × σ/√252 × |Σ βΔ|. σ is annual (0.18 = 18%). */
export const betaVaR = (rows, vol, z = Z99) => z * (vol / Math.sqrt(252)) * Math.abs(rows.reduce((a, r) => a + r.betaDelta, 0));

/* ---------- clients ---------- */

/**
 * Client-facing exposure by category and by client (hedges excluded).
 * share = client gross / all client gross; hhi = concentration across clients within the group.
 * @param {Row[]} rows @param {Client[]} clients
 */
export function clientBreakdown(rows, clients) {
  const cat = Object.fromEntries(clients.map((c) => [c.name, c.category]));
  const cr = rows.filter((r) => r.client);
  const tot = cr.reduce((a, r) => a + r.gross, 0);
  const byClient = groupBy(cr, "client").map((g) => ({ ...g, category: cat[g.key] ?? "Other Institutional Investors", share: tot ? g.gross / tot : 0 }));
  const byCategory = groupBy(cr, (r) => cat[r.client] ?? "Other Institutional Investors", CATEGORIES).map((g) => {
    const members = byClient.filter((c) => c.category === g.key);
    return { ...g, clients: members.length, share: tot ? g.gross / tot : 0, hhi: hhi(members.map((m) => m.gross)), top: members[0]?.key ?? null };
  });
  return { total: tot, byClient, byCategory, hhi: hhi(byClient.map((c) => c.gross)), top: byClient[0] ?? null };
}

/* ---------- counterparties ---------- */

/**
 * Counterparty credit under stress. See header for the formulas.
 * @param {Row[]} rows
 * @param {Counterparty[]} cps
 * @param {{ vol?: number, haircut?: number, lgd?: number, horizonDays?: number, z?: number }} [o]
 */
export function counterpartyStress(rows, cps, o = {}) {
  const vol = num(o.vol, 0.18), haircut = num(o.haircut, 0), lgd = num(o.lgd, 0.6), h = num(o.horizonDays, 10), z = num(o.z, Z99);
  const out = groupBy(rows, "counterparty").map((g) => {
    const info = cps.find((c) => c.name === g.key) || { name: g.key, type: "—", kind: "Cash", client: null };
    const swaps = rows.filter((r) => r.counterparty === g.key && r.product === "TRS");
    const bil = info.kind === "Bilateral";
    const mtm = swaps.reduce((a, r) => a + r.pnl, 0);
    const addOn = bil ? z * vol * Math.sqrt(h / 252) * Math.abs(swaps.reduce((a, r) => a + r.betaDelta, 0)) : 0;
    const collateral = bil ? num(info.collateral) : 0;
    const collAfter = collateral * (1 - haircut);
    const exposure = bil ? Math.max(mtm + addOn - collAfter, 0) : 0;
    return { ...g, info, swapNotional: swaps.reduce((a, r) => a + r.gross, 0), mtm, addOn, collateral, collAfter, exposure, expectedLoss: exposure * lgd, coverage: mtm + addOn > 0 ? collAfter / (mtm + addOn) : Infinity };
  });
  const totalExposure = out.reduce((a, c) => a + c.exposure, 0);
  return out.map((c) => ({ ...c, exposureShare: totalExposure ? c.exposure / totalExposure : 0 }));
}

/* ---------- matrices and graph ---------- */

/** Rows × columns matrix of gross and net exposure (e.g. client × product, counterparty × product). */
export function matrix(rows, rowKey, colKey, colOrder = PRODUCTS) {
  const rk = groupBy(rows, rowKey).map((g) => g.key);
  const cols = colOrder.filter((p) => rows.some((r) => r[colKey] === p));
  const total = rows.reduce((a, r) => a + r.gross, 0);
  const cells = [];
  for (const a of rk) for (const b of cols) {
    const sub = rows.filter((r) => r[rowKey] === a && r[colKey] === b);
    if (!sub.length) continue;
    const t = sumUp(sub);
    cells.push({ row: a, col: b, gross: t.gross, net: t.net, pnl: t.pnl, count: sub.length, share: total ? t.gross / total : 0 });
  }
  return { rows: rk, cols, cells, total, max: cells.reduce((m, c) => Math.max(m, c.gross), 0) };
}

/**
 * The exposure network: client → legal counterparty → product → underlying. Each position adds its gross to
 * the edges on its path (hedges start at their counterparty). Edge and node `ids` list the positions behind them.
 * With `entities: false` clients link straight to products; with `underlyings: false` paths stop at the product.
 * @param {Row[]} rows @param {Client[]} clients @param {Counterparty[]} cps
 * @param {{ entities?: boolean, underlyings?: boolean }} [opts]
 */
export function buildGraph(rows, clients, cps, { entities = true, underlyings = true } = {}) {
  const nodes = new Map(), edges = new Map();
  const node = (type, key, extra = {}) => {
    const id = `${type}:${key}`;
    if (!nodes.has(id)) nodes.set(id, { id, type, key, gross: 0, net: 0, pnl: 0, ids: [], ...extra });
    return nodes.get(id);
  };
  const link = (a, b, r) => {
    const id = `${a.id}>${b.id}`;
    if (!edges.has(id)) edges.set(id, { id, a: a.id, b: b.id, gross: 0, net: 0, ids: [] });
    const e = edges.get(id); e.gross += r.gross; e.net += r.mv; e.ids.push(r.id);
  };
  const add = (n, r) => { n.gross += r.gross; n.net += r.mv; n.pnl += r.pnl; n.ids.push(r.id); };
  for (const r of rows) {
    const path = [];
    if (r.client) path.push(node("client", r.client, { category: clients.find((c) => c.name === r.client)?.category ?? "Other Institutional Investors" }));
    if (entities) {
      const info = cps.find((c) => c.name === r.counterparty);
      path.push(node("counterparty", r.counterparty, { kind: info?.kind ?? "Cash", client: info?.client ?? null }));
    }
    path.push(node("product", r.product));
    if (underlyings) path.push(node("underlying", r.underlying, { region: r.region, sector: r.sector }));
    path.forEach((n, i) => { add(n, r); if (i) link(path[i - 1], n, r); });
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

/**
 * A layered flow graph over any sequence of row fields, e.g. ["category", "product", "group"].
 * Nodes are (field, value); edges join consecutive fields. Rows missing a field skip that layer.
 * Each node and edge carries the position ids behind it, so a selection can highlight its relationships.
 */
export function layerGraph(rows, fields) {
  const nodes = new Map(), edges = new Map();
  for (const r of rows) {
    const path = fields.filter((f) => r[f] != null).map((f) => {
      const id = `${f}:${r[f]}`;
      if (!nodes.has(id)) nodes.set(id, { id, type: f, key: r[f], gross: 0, net: 0, pnl: 0, betaDelta: 0, ids: [] });
      const n = nodes.get(id); n.gross += r.gross; n.net += r.mv; n.pnl += r.pnl; n.betaDelta += r.betaDelta; n.ids.push(r.id);
      return n;
    });
    for (let i = 1; i < path.length; i++) {
      const id = `${path[i - 1].id}>${path[i].id}`;
      if (!edges.has(id)) edges.set(id, { id, a: path[i - 1].id, b: path[i].id, gross: 0, net: 0, ids: [] });
      const e = edges.get(id); e.gross += r.gross; e.net += r.mv; e.ids.push(r.id);
    }
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

/** Cumulative share curve (largest first) for concentration charts: [{key, share, cum}]. */
export function concentrationCurve(groups) {
  const tot = groups.reduce((a, g) => a + g.gross, 0); let cum = 0;
  return groups.slice().sort((a, b) => b.gross - a.gross).map((g) => { const share = tot ? g.gross / tot : 0; cum += share; return { key: g.key, share, cum }; });
}

/* ---------- book summary, composition, history ---------- */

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

/* ---------- geography ---------- */
export const GEO_DIMS = { market: "Underlying market", client: "Client domicile", counterparty: "Counterparty domicile" };

/** Geographic code of a row for one dimension (null when the dimension does not apply, e.g. client domicile of a desk hedge). */
export function geoOf(row, dim, geo) {
  if (dim === "market") return geo.market[row.underlying] ?? null;
  if (dim === "client") return row.client ? geo.client[row.client] ?? null : null;
  return geo.counterparty[row.counterparty] ?? null;
}

/**
 * Aggregate rows by geography for one dimension: gross, net, β-delta, P&L, distinct clients and share of the
 * dimension's total gross. Multi-region codes ("X-…") stay as their own buckets and are never split into countries.
 */
export function geoAggregate(rows, dim, geo) {
  const map = new Map();
  for (const r of rows) {
    const g = geoOf(r, dim, geo);
    if (!g) continue;
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(r);
  }
  const out = [...map].map(([code, rs]) => ({ code, ...sumUp(rs), clients: new Set(rs.filter((r) => r.client).map((r) => r.client)).size, ids: rs.map((r) => r.id) }));
  const tot = out.reduce((a, x) => a + x.gross, 0);
  return out.map((x) => ({ ...x, share: tot ? x.gross / tot : 0 })).sort((a, b) => b.gross - a.gross);
}
