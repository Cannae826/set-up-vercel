// @ts-check
/* SIMULATED data for the Delta One dashboard.
 *
 * Everything in this file is made up for demonstration: the counterparties are fictional (except the
 * clearing house, named only as the place futures clear), the prices are illustrative, and the P&L history
 * is generated from a fixed random seed. The dashboard labels all of it "Simulated". Replace `loadBook()`
 * with a real provider (positions system, broker file, CSV) when one exists.
 */

export const AS_OF = "2026-11-20"; // last business day the simulated book is marked to

/** @type {import("./engine.js").Counterparty[]} */
export const COUNTERPARTIES = [
  { name: "Northbridge Capital", type: "Hedge fund", kind: "Bilateral", collateral: 9_000_000, rating: "Unrated (internal B+)" },
  { name: "Orion Global Macro", type: "Hedge fund", kind: "Bilateral", collateral: 1_000_000, rating: "Unrated (internal BB-)" },
  { name: "Harbor Point Pension", type: "Pension fund", kind: "Bilateral", collateral: 1_500_000, rating: "AA" },
  { name: "Meridian Asset Mgmt", type: "Asset manager", kind: "Bilateral", collateral: 2_000_000, rating: "A+" },
  { name: "Calder Securities", type: "Executing broker", kind: "Cash", rating: "A" },
  { name: "Kestrel Markets", type: "ETF authorised participant", kind: "Cash", rating: "A-" },
  { name: "CME Clearing", type: "Clearing house (via FCM)", kind: "Cleared", rating: "CCP" },
];

const SOFR = 4.33;

/** @returns {import("./engine.js").Position[]} */
export function loadBook() {
  return [
    // ---- Total return swaps (desk side; client takes the opposite) ----
    { id: "T1", product: "TRS", name: "S&P 500 TRS · client long", underlying: "S&P 500", side: "Short", counterparty: "Northbridge Capital", sector: "Broad market", region: "US",
      notional: 150_000_000, entry: 5620, mark: 5688, beta: 1.0, rate: SOFR, spreadBps: 45, divYield: 1.3, days: 52 },
    { id: "T2", product: "TRS", name: "Euro Stoxx 50 TRS · client short", underlying: "Euro Stoxx 50", side: "Long", counterparty: "Orion Global Macro", sector: "Broad market", region: "Europe",
      notional: 60_000_000, entry: 4950, mark: 5010, beta: 0.9, rate: SOFR, spreadBps: -30, divYield: 3.1, days: 38 },
    { id: "T3", product: "TRS", name: "Nasdaq-100 TRS · client long", underlying: "Nasdaq 100", side: "Short", counterparty: "Harbor Point Pension", sector: "Technology", region: "US",
      notional: 80_000_000, entry: 19800, mark: 20150, beta: 1.15, rate: SOFR, spreadBps: 40, divYield: 0.7, days: 70 },
    { id: "T4", product: "TRS", name: "Nikkei 225 TRS · client long", underlying: "Nikkei 225", side: "Short", counterparty: "Meridian Asset Mgmt", sector: "Broad market", region: "Japan",
      notional: 45_000_000, entry: 38500, mark: 39120, beta: 0.75, rate: SOFR, spreadBps: 50, divYield: 1.8, days: 30 },
    { id: "T5", product: "TRS", name: "MSCI EM TRS · client short", underlying: "MSCI EM", side: "Long", counterparty: "Northbridge Capital", sector: "Broad market", region: "Emerging markets",
      notional: 35_000_000, entry: 1110, mark: 1098, beta: 0.85, rate: SOFR, spreadBps: -60, divYield: 2.6, days: 64 },
    { id: "T6", product: "TRS", name: "NVDA single-stock TRS · client long", underlying: "NVIDIA", side: "Short", counterparty: "Orion Global Macro", sector: "Technology", region: "US",
      notional: 25_000_000, entry: 182, mark: 176.4, beta: 1.6, rate: SOFR, spreadBps: 55, divYield: 0.03, days: 21 },

    // ---- Index futures (cleared) ----
    { id: "F1", product: "Future", name: "ESZ6 · E-mini S&P 500", underlying: "S&P 500", side: "Long", counterparty: "CME Clearing", sector: "Broad market", region: "US",
      qty: 650, multiplier: 50, entry: 5655, mark: 5712, beta: 1.0 },
    { id: "F2", product: "Future", name: "NQZ6 · E-mini Nasdaq-100", underlying: "Nasdaq 100", side: "Short", counterparty: "CME Clearing", sector: "Technology", region: "US",
      qty: 40, multiplier: 20, entry: 19850, mark: 20210, beta: 1.15 },
    { id: "F3", product: "Future", name: "RTYZ6 · E-mini Russell 2000", underlying: "Russell 2000", side: "Short", counterparty: "CME Clearing", sector: "Broad market", region: "US",
      qty: 120, multiplier: 50, entry: 2190, mark: 2164, beta: 1.2 },
    { id: "F4", product: "Future", name: "MESZ6 · Micro E-mini S&P", underlying: "S&P 500", side: "Long", counterparty: "CME Clearing", sector: "Broad market", region: "US",
      qty: 300, multiplier: 5, entry: 5660, mark: 5712, beta: 1.0 },

    // ---- ETFs ----
    { id: "E1", product: "ETF", name: "SPY", underlying: "S&P 500", side: "Long", counterparty: "Kestrel Markets", sector: "Broad market", region: "US", qty: 40_000, entry: 568.4, mark: 575.9, beta: 1.0 },
    { id: "E2", product: "ETF", name: "QQQ", underlying: "Nasdaq 100", side: "Short", counterparty: "Calder Securities", sector: "Technology", region: "US", qty: 30_000, entry: 492.0, mark: 499.3, beta: 1.15 },
    { id: "E3", product: "ETF", name: "IWM", underlying: "Russell 2000", side: "Long", counterparty: "Kestrel Markets", sector: "Broad market", region: "US", qty: 60_000, entry: 221.5, mark: 218.9, beta: 1.2 },
    { id: "E4", product: "ETF", name: "EEM", underlying: "MSCI EM", side: "Short", counterparty: "Meridian Asset Mgmt", sector: "Broad market", region: "Emerging markets", qty: 700_000, entry: 44.1, mark: 43.55, beta: 0.85 },
    { id: "E5", product: "ETF", name: "EWJ", underlying: "MSCI Japan", side: "Long", counterparty: "Meridian Asset Mgmt", sector: "Broad market", region: "Japan", qty: 150_000, entry: 71.2, mark: 72.1, beta: 0.75 },
    { id: "E6", product: "ETF", name: "XLF", underlying: "US Financials", side: "Short", counterparty: "Calder Securities", sector: "Financials", region: "US", qty: 400_000, entry: 48.3, mark: 49.1, beta: 1.1 },
    { id: "E7", product: "ETF", name: "XLE", underlying: "US Energy", side: "Long", counterparty: "Kestrel Markets", sector: "Energy", region: "US", qty: 90_000, entry: 91.5, mark: 89.8, beta: 0.9 },

    // ---- Equity baskets (hedges and program trades; level rebased to 100 at entry) ----
    { id: "B1", product: "Basket", name: "Nasdaq-100 top-40 hedge basket", underlying: "Nasdaq 100", side: "Long", counterparty: "Calder Securities", sector: "Technology", region: "US", notional: 78_000_000, entry: 100, mark: 101.8, beta: 1.15 },
    { id: "B2", product: "Basket", name: "Nikkei 225 replication basket", underlying: "Nikkei 225", side: "Long", counterparty: "Calder Securities", sector: "Broad market", region: "Japan", notional: 43_000_000, entry: 100, mark: 101.5, beta: 0.75 },
    { id: "B3", product: "Basket", name: "Euro Stoxx 50 hedge basket", underlying: "Euro Stoxx 50", side: "Short", counterparty: "Kestrel Markets", sector: "Broad market", region: "Europe", notional: 58_000_000, entry: 100, mark: 101.2, beta: 0.9 },
    { id: "B4", product: "Basket", name: "US large-cap banks program", underlying: "US Financials", side: "Long", counterparty: "Meridian Asset Mgmt", sector: "Financials", region: "US", notional: 22_000_000, entry: 100, mark: 103.4, beta: 1.1 },
    { id: "B5", product: "Basket", name: "Semiconductors basket", underlying: "US Semiconductors", side: "Short", counterparty: "Northbridge Capital", sector: "Technology", region: "US", notional: 18_000_000, entry: 100, mark: 98.2, beta: 1.4 },
    { id: "B6", product: "Basket", name: "Healthcare defensives basket", underlying: "US Healthcare", side: "Long", counterparty: "Harbor Point Pension", sector: "Healthcare", region: "US", notional: 15_000_000, entry: 100, mark: 99.1, beta: 0.7 },
  ];
}

/* ---------- simulated daily returns (fixed seed, so the page is the same on every load) ---------- */
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Business days (Mon–Fri) ending on `end`, oldest first. Holidays are not removed. */
export function businessDays(end, n) {
  const out = []; const d = new Date(end + "T12:00:00Z");
  while (out.length < n) { const w = d.getUTCDay(); if (w !== 0 && w !== 6) out.unshift(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() - 1); }
  return out;
}

/** Daily volatility of each underlying beyond its beta to the S&P 500 (shared by every position on it). */
const UNDERLYING_VOL = {
  "S&P 500": 0.0004, "Nasdaq 100": 0.004, "Russell 2000": 0.006, "Euro Stoxx 50": 0.007, "Nikkei 225": 0.008,
  "MSCI EM": 0.007, "MSCI Japan": 0.008, "NVIDIA": 0.02, "US Financials": 0.007, "US Semiconductors": 0.012,
  "US Energy": 0.012, "US Healthcare": 0.006,
};
/** Daily tracking noise of a position versus its underlying (basket vs index, ETF vs index, futures basis). */
const RESIDUAL_VOL = { TRS: 0, Future: 0.0003, ETF: 0.0005, Basket: 0.0015 };

/**
 * Simulated daily returns for the book, `n` business days to AS_OF:
 * position return = β × market + underlying-specific move + small tracking noise.
 */
export function simulatedReturns(book, n = 126, seed = 20261120) {
  const rnd = mulberry32(seed);
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const unders = [...new Set(book.map((p) => p.underlying))];
  return businessDays(AS_OF, n).map((date) => {
    const mkt = 0.0004 + 0.0105 * gauss();
    const u = Object.fromEntries(unders.map((k) => [k, (UNDERLYING_VOL[k] ?? 0.006) * gauss()]));
    return { date, mkt, idio: Object.fromEntries(book.map((p) => [p.id, u[p.underlying] + (RESIDUAL_VOL[p.product] ?? 0.001) * gauss()])) };
  });
}
