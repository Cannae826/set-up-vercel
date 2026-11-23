// @ts-check
/* SIMULATED data for the Delta One dashboard.
 *
 * Everything in this file is made up for demonstration. Clients and their legal entities are fictional;
 * CME Clearing is named only as the place the futures clear. Prices are illustrative, but every position on
 * the same underlying is marked at the same index level, so the views stay consistent with each other.
 * The P&L history comes from a fixed random seed. The dashboard labels all of it "Simulated".
 * Replace `loadBook()`, `CLIENTS` and `COUNTERPARTIES` with a real provider when one exists.
 */

export const AS_OF = "2026-11-20"; // last business day the simulated book is marked to

/** Index levels the simulated book is marked to (one level per underlying, shared by every position on it). */
export const MARKS = {
  "S&P 500": 5712, "Nasdaq 100": 20210, "Russell 2000": 2164, "Euro Stoxx 50": 5010, "Nikkei 225": 39120,
  "MSCI EM": 1098, "MSCI World": 3780, "NVIDIA": 176.4,
};

/** Benchmark groups used to summarise underlyings on the Overview and Products pages. */
export const BENCHMARK_GROUPS = {
  "S&P 500": "US broad market", "Russell 2000": "US broad market",
  "Nasdaq 100": "US technology", "NVIDIA": "US technology", "US Semiconductors": "US technology",
  "US Financials": "US sectors", "US Energy": "US sectors", "US Healthcare": "US sectors",
  "Euro Stoxx 50": "Europe", "MSCI Europe": "Europe",
  "Nikkei 225": "Japan", "MSCI Japan": "Japan",
  "MSCI EM": "Emerging markets", "MSCI World": "Global",
};

/** @type {import("./engine.js").Client[]} */
export const CLIENTS = [
  { name: "Northbridge Capital", category: "Hedge Funds" },
  { name: "Orion Global Macro", category: "Hedge Funds" },
  { name: "Vantage Ridge Partners", category: "Hedge Funds" },
  { name: "Harbor Point Pension", category: "Pension Funds" },
  { name: "Lakeshore Teachers' Retirement", category: "Pension Funds" },
  { name: "Meridian Asset Mgmt", category: "Asset Managers" },
  { name: "Crestline Investors", category: "Asset Managers" },
  { name: "Coral Bay Investment Authority", category: "Sovereign Wealth Funds" },
  { name: "Granite Mutual Insurance", category: "Insurance Companies" },
  { name: "Westmark Bank", category: "Banks and Broker-Dealers" },
  { name: "Summit Index ETF Trust", category: "ETFs and Investment Funds" },
  { name: "Pinewood Funds", category: "ETFs and Investment Funds" },
  { name: "Halvorsen Family Office", category: "Family Offices" },
  { name: "Linden Family Office", category: "Family Offices" },
  { name: "Riverside University Endowment", category: "Other Institutional Investors" },
  { name: "Ashford Foundation", category: "Other Institutional Investors" },
];

/** Legal entities the desk faces. Client entities first, then market counterparties. */
/** @type {import("./engine.js").Counterparty[]} */
export const COUNTERPARTIES = [
  { name: "Northbridge Master Fund Ltd", client: "Northbridge Capital", type: "Hedge fund vehicle (Cayman)", kind: "Bilateral", collateral: 15_000_000, rating: "Internal BB+" },
  { name: "Northbridge Offshore SPV Ltd", client: "Northbridge Capital", type: "Hedge fund SPV", kind: "Bilateral", collateral: 3_500_000, rating: "Internal BB" },
  { name: "Orion Global Macro Fund LP", client: "Orion Global Macro", type: "Hedge fund vehicle (Delaware)", kind: "Bilateral", collateral: 4_000_000, rating: "Internal BB-" },
  { name: "Vantage Ridge Equity Fund Ltd", client: "Vantage Ridge Partners", type: "Hedge fund vehicle", kind: "Bilateral", collateral: 5_000_000, rating: "Internal BB" },
  { name: "Harbor Point Pension Trust", client: "Harbor Point Pension", type: "Pension trust", kind: "Bilateral", collateral: 1_500_000, rating: "AA" },
  { name: "LTRS Master Trust", client: "Lakeshore Teachers' Retirement", type: "Pension trust (VM-only CSA)", kind: "Bilateral", collateral: 0, rating: "AA" },
  { name: "Meridian Global Equity Fund", client: "Meridian Asset Mgmt", type: "Mutual fund", kind: "Bilateral", collateral: 2_000_000, rating: "A+" },
  { name: "Crestline Investors LLC", client: "Crestline Investors", type: "Investment adviser", kind: "Cash", rating: "A" },
  { name: "CBIA Equities Holding Ltd", client: "Coral Bay Investment Authority", type: "Sovereign holding company (unsecured)", kind: "Bilateral", collateral: 0, rating: "AA" },
  { name: "Granite Mutual General Account", client: "Granite Mutual Insurance", type: "Insurance general account", kind: "Bilateral", collateral: 2_000_000, rating: "A+" },
  { name: "Westmark Bank plc", client: "Westmark Bank", type: "Bank (VM-only CSA)", kind: "Bilateral", collateral: 0, rating: "A" },
  { name: "Summit S&P 500 Synthetic ETF", client: "Summit Index ETF Trust", type: "Synthetic ETF (UCITS)", kind: "Bilateral", collateral: 4_500_000, rating: "n/a" },
  { name: "Pinewood Multi-Asset Fund", client: "Pinewood Funds", type: "Investment fund", kind: "Cash", rating: "n/a" },
  { name: "Halvorsen Holdings LLC", client: "Halvorsen Family Office", type: "Family office vehicle", kind: "Bilateral", collateral: 2_500_000, rating: "Internal BBB-" },
  { name: "Linden Family Office LLC", client: "Linden Family Office", type: "Family office vehicle", kind: "Cash", rating: "Internal BBB" },
  { name: "Riverside University Endowment", client: "Riverside University Endowment", type: "University endowment", kind: "Bilateral", collateral: 1_500_000, rating: "AA-" },
  { name: "Ashford Foundation", client: "Ashford Foundation", type: "Charitable foundation", kind: "Cash", rating: "A" },
  { name: "CME Clearing", client: null, type: "Clearing house (via FCM)", kind: "Cleared", rating: "CCP" },
  { name: "Calder Securities", client: null, type: "Executing broker (program trades)", kind: "Cash", rating: "A" },
  { name: "Kestrel Markets", client: null, type: "ETF authorised participant", kind: "Cash", rating: "A-" },
];

const SOFR = 4.33;
const U = {
  SPX: { underlying: "S&P 500", sector: "Broad market", region: "US", beta: 1.0 },
  NDX: { underlying: "Nasdaq 100", sector: "Technology", region: "US", beta: 1.15 },
  RTY: { underlying: "Russell 2000", sector: "Broad market", region: "US", beta: 1.2 },
  SX5E: { underlying: "Euro Stoxx 50", sector: "Broad market", region: "Europe", beta: 0.9 },
  NKY: { underlying: "Nikkei 225", sector: "Broad market", region: "Japan", beta: 0.75 },
  EM: { underlying: "MSCI EM", sector: "Broad market", region: "Emerging markets", beta: 0.85 },
  WORLD: { underlying: "MSCI World", sector: "Broad market", region: "Global", beta: 0.95 },
  NVDA: { underlying: "NVIDIA", sector: "Technology", region: "US", beta: 1.6 },
};
const trs = (id, client, counterparty, u, side, notional, entry, spreadBps, divYield, days, name) =>
  ({ id, product: "TRS", purpose: "Client", client, counterparty, ...U[u], side, notional, entry, mark: MARKS[U[u].underlying], rate: SOFR, spreadBps, divYield, days, name });

/** @returns {import("./engine.js").Position[]} */
export function loadBook() {
  return [
    /* ---------- client trades (desk side; the client holds the opposite) ---------- */
    trs("T1", "Northbridge Capital", "Northbridge Master Fund Ltd", "SPX", "Short", 150_000_000, 5620, 45, 1.3, 52, "S&P 500 TRS · client long"),
    trs("T5", "Northbridge Capital", "Northbridge Offshore SPV Ltd", "EM", "Long", 35_000_000, 1110, -60, 2.6, 64, "MSCI EM TRS · client short"),
    { id: "B5", product: "Basket", purpose: "Client", client: "Northbridge Capital", counterparty: "Northbridge Master Fund Ltd", name: "Semiconductors basket · sold to client", underlying: "US Semiconductors", sector: "Technology", region: "US", side: "Short", notional: 18_000_000, entry: 100, mark: 98.2, beta: 1.4 },
    trs("T2", "Orion Global Macro", "Orion Global Macro Fund LP", "SX5E", "Long", 60_000_000, 4950, -30, 3.1, 38, "Euro Stoxx 50 TRS · client short"),
    trs("T6", "Orion Global Macro", "Orion Global Macro Fund LP", "NVDA", "Short", 25_000_000, 182, 55, 0.03, 21, "NVDA single-stock TRS · client long"),
    trs("T7", "Vantage Ridge Partners", "Vantage Ridge Equity Fund Ltd", "RTY", "Short", 40_000_000, 2190, 50, 1.4, 33, "Russell 2000 TRS · client long"),
    { id: "E2", product: "ETF", purpose: "Client", client: "Vantage Ridge Partners", counterparty: "Vantage Ridge Equity Fund Ltd", name: "QQQ · sold to client", ...U.NDX, side: "Short", qty: 30_000, entry: 492.0, mark: 499.3 },
    trs("T3", "Harbor Point Pension", "Harbor Point Pension Trust", "NDX", "Short", 80_000_000, 19800, 40, 0.7, 70, "Nasdaq-100 TRS · client long"),
    { id: "B6", product: "Basket", purpose: "Client", client: "Harbor Point Pension", counterparty: "Harbor Point Pension Trust", name: "Healthcare basket · bought from client (transition)", underlying: "US Healthcare", sector: "Healthcare", region: "US", side: "Long", notional: 15_000_000, entry: 100, mark: 99.1, beta: 0.7 },
    trs("T8", "Lakeshore Teachers' Retirement", "LTRS Master Trust", "WORLD", "Short", 70_000_000, 3700, 35, 1.9, 45, "MSCI World TRS · client long"),
    trs("T4", "Meridian Asset Mgmt", "Meridian Global Equity Fund", "NKY", "Short", 45_000_000, 38500, 50, 1.8, 30, "Nikkei 225 TRS · client long"),
    { id: "E4", product: "ETF", purpose: "Client", client: "Meridian Asset Mgmt", counterparty: "Meridian Global Equity Fund", name: "EEM · sold to client", ...U.EM, side: "Short", qty: 700_000, entry: 44.1, mark: 43.55 },
    { id: "B4", product: "Basket", purpose: "Client", client: "Meridian Asset Mgmt", counterparty: "Meridian Global Equity Fund", name: "US large-cap banks · program buy from client", underlying: "US Financials", sector: "Financials", region: "US", side: "Long", notional: 22_000_000, entry: 100, mark: 103.4, beta: 1.1 },
    { id: "E5", product: "ETF", purpose: "Client", client: "Crestline Investors", counterparty: "Crestline Investors LLC", name: "EWJ · bought from client", underlying: "MSCI Japan", sector: "Broad market", region: "Japan", side: "Long", qty: 150_000, entry: 71.2, mark: 72.1, beta: 0.75 },
    trs("T9", "Coral Bay Investment Authority", "CBIA Equities Holding Ltd", "SPX", "Short", 120_000_000, 5580, 30, 1.3, 88, "S&P 500 TRS · client long (unsecured)"),
    trs("T10", "Granite Mutual Insurance", "Granite Mutual General Account", "SX5E", "Long", 50_000_000, 4980, -25, 3.1, 41, "Euro Stoxx 50 TRS · client short (hedge)"),
    trs("T11", "Westmark Bank", "Westmark Bank plc", "SPX", "Long", 60_000_000, 5690, -20, 1.3, 12, "S&P 500 TRS · client short"),
    trs("T12", "Summit Index ETF Trust", "Summit S&P 500 Synthetic ETF", "SPX", "Short", 90_000_000, 5600, 25, 1.3, 60, "S&P 500 TRS · synthetic ETF long"),
    { id: "E6", product: "ETF", purpose: "Client", client: "Pinewood Funds", counterparty: "Pinewood Multi-Asset Fund", name: "XLF · sold to client", underlying: "US Financials", sector: "Financials", region: "US", side: "Short", qty: 400_000, entry: 48.3, mark: 49.1, beta: 1.1 },
    trs("T13", "Halvorsen Family Office", "Halvorsen Holdings LLC", "NDX", "Short", 15_000_000, 20050, 60, 0.7, 19, "Nasdaq-100 TRS · client long"),
    { id: "E7", product: "ETF", purpose: "Client", client: "Halvorsen Family Office", counterparty: "Halvorsen Holdings LLC", name: "XLE · bought from client", underlying: "US Energy", sector: "Energy", region: "US", side: "Long", qty: 90_000, entry: 91.5, mark: 89.8, beta: 0.9 },
    { id: "E1", product: "ETF", purpose: "Client", client: "Linden Family Office", counterparty: "Linden Family Office LLC", name: "SPY · bought from client", ...U.SPX, side: "Long", qty: 40_000, entry: 568.4, mark: 575.9 },
    trs("T14", "Riverside University Endowment", "Riverside University Endowment", "EM", "Short", 25_000_000, 1090, 55, 2.6, 27, "MSCI EM TRS · client long"),
    { id: "E9", product: "ETF", purpose: "Client", client: "Ashford Foundation", counterparty: "Ashford Foundation", name: "VGK · sold to client", underlying: "MSCI Europe", sector: "Broad market", region: "Europe", side: "Short", qty: 100_000, entry: 70.2, mark: 71.0, beta: 0.9 },

    /* ---------- desk hedges (no client; market counterparties) ---------- */
    { id: "F1", product: "Future", purpose: "Hedge", client: null, counterparty: "CME Clearing", name: "ESZ6 · E-mini S&P 500", ...U.SPX, side: "Long", qty: 950, multiplier: 50, entry: 5655, mark: MARKS["S&P 500"] },
    { id: "F4", product: "Future", purpose: "Hedge", client: null, counterparty: "CME Clearing", name: "MESZ6 · Micro E-mini S&P", ...U.SPX, side: "Long", qty: 300, multiplier: 5, entry: 5660, mark: MARKS["S&P 500"] },
    { id: "F2", product: "Future", purpose: "Hedge", client: null, counterparty: "CME Clearing", name: "NQZ6 · E-mini Nasdaq-100", ...U.NDX, side: "Long", qty: 80, multiplier: 20, entry: 19850, mark: MARKS["Nasdaq 100"] },
    { id: "F3", product: "Future", purpose: "Hedge", client: null, counterparty: "CME Clearing", name: "RTYZ6 · E-mini Russell 2000", ...U.RTY, side: "Long", qty: 350, multiplier: 50, entry: 2190, mark: MARKS["Russell 2000"] },
    { id: "B1", product: "Basket", purpose: "Hedge", client: null, counterparty: "Calder Securities", name: "Nasdaq-100 top-40 hedge basket", ...U.NDX, side: "Long", notional: 78_000_000, entry: 100, mark: 101.8 },
    { id: "B2", product: "Basket", purpose: "Hedge", client: null, counterparty: "Calder Securities", name: "Nikkei 225 replication basket", ...U.NKY, side: "Long", notional: 43_000_000, entry: 100, mark: 101.6 },
    { id: "B3", product: "Basket", purpose: "Hedge", client: null, counterparty: "Calder Securities", name: "Euro Stoxx 50 hedge basket", ...U.SX5E, side: "Short", notional: 105_000_000, entry: 100, mark: 101.2 },
    { id: "B7", product: "Basket", purpose: "Hedge", client: null, counterparty: "Calder Securities", name: "MSCI World optimised basket", ...U.WORLD, side: "Long", notional: 68_000_000, entry: 100, mark: 102.2 },
    { id: "B8", product: "Basket", purpose: "Hedge", client: null, counterparty: "Calder Securities", name: "NVDA shares (swap hedge)", ...U.NVDA, side: "Long", notional: 24_000_000, entry: 100, mark: 96.9 },
    { id: "E10", product: "ETF", purpose: "Hedge", client: null, counterparty: "Kestrel Markets", name: "EEM (hedge via creation)", ...U.EM, side: "Long", qty: 450_000, entry: 43.8, mark: 43.55 },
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
  "MSCI EM": 0.007, "MSCI Japan": 0.008, "MSCI World": 0.003, "MSCI Europe": 0.007, "NVIDIA": 0.02,
  "US Financials": 0.007, "US Semiconductors": 0.012, "US Energy": 0.012, "US Healthcare": 0.006,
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

/* ---------- geography (SIMULATION ASSUMPTIONS for the Global Map) ----------
 * Four separate dimensions, never mixed:
 *  1. client domicile        — where the (fictional) client group is based
 *  2. counterparty domicile  — where the legal entity the desk faces is incorporated / based
 *  3. underlying market      — the market the position's underlying represents
 *  4. benchmark geography    — single-country benchmarks map to that country; multi-country
 *     benchmarks (Euro Stoxx 50, MSCI Europe, MSCI EM, MSCI World) map to a multi-region bucket and
 *     are NOT allocated to individual countries (no constituent weights in this simulation).
 * Codes are ISO 3166-1 alpha-3, or a multi-region code starting with "X-".
 */
export const CLIENT_DOMICILE = {
  "Northbridge Capital": "USA", "Orion Global Macro": "GBR", "Vantage Ridge Partners": "USA",
  "Harbor Point Pension": "CAN", "Lakeshore Teachers' Retirement": "USA", "Meridian Asset Mgmt": "USA",
  "Crestline Investors": "SGP", "Coral Bay Investment Authority": "ARE", "Granite Mutual Insurance": "DEU",
  "Westmark Bank": "GBR", "Summit Index ETF Trust": "IRL", "Pinewood Funds": "LUX",
  "Halvorsen Family Office": "NOR", "Linden Family Office": "CHE", "Riverside University Endowment": "USA",
  "Ashford Foundation": "GBR",
};
export const COUNTERPARTY_DOMICILE = {
  "Northbridge Master Fund Ltd": "CYM", "Northbridge Offshore SPV Ltd": "CYM", "Orion Global Macro Fund LP": "USA",
  "Vantage Ridge Equity Fund Ltd": "CYM", "Harbor Point Pension Trust": "CAN", "LTRS Master Trust": "USA",
  "Meridian Global Equity Fund": "USA", "Crestline Investors LLC": "SGP", "CBIA Equities Holding Ltd": "ARE",
  "Granite Mutual General Account": "DEU", "Westmark Bank plc": "GBR", "Summit S&P 500 Synthetic ETF": "IRL",
  "Pinewood Multi-Asset Fund": "LUX", "Halvorsen Holdings LLC": "NOR", "Linden Family Office LLC": "CHE",
  "Riverside University Endowment": "USA", "Ashford Foundation": "GBR", "CME Clearing": "USA",
  "Calder Securities": "USA", "Kestrel Markets": "USA",
};
export const MARKET_GEO = {
  "S&P 500": "USA", "Russell 2000": "USA", "Nasdaq 100": "USA", "NVIDIA": "USA", "US Semiconductors": "USA",
  "US Financials": "USA", "US Energy": "USA", "US Healthcare": "USA", "Nikkei 225": "JPN", "MSCI Japan": "JPN",
  "Euro Stoxx 50": "X-EZ", "MSCI Europe": "X-EU", "MSCI EM": "X-EM", "MSCI World": "X-GL",
};
/** Places that need a marker: multi-region buckets and jurisdictions too small for the country map. [lon, lat] */
export const GEO_PLACES = {
  "X-EZ": { name: "Eurozone (multi-country benchmark)", region: "Europe", at: [9, 49], multi: true },
  "X-EU": { name: "Europe (multi-country benchmark)", region: "Europe", at: [16, 57], multi: true },
  "X-EM": { name: "Emerging markets (multi-region benchmark)", region: "Multi-region", at: [80, 8], multi: true },
  "X-GL": { name: "Global (multi-region benchmark)", region: "Multi-region", at: [-30, -38], multi: true },
  CYM: { name: "Cayman Islands", region: "Latin America & Caribbean", at: [-81.2, 19.3] },
  SGP: { name: "Singapore", region: "Asia Pacific", at: [103.8, 1.35] },
};

/* ---------- geographic reference (navigation and classification only; not exposure data) ----------
 * Regions follow the UN M49 geoscheme, with one Simba convention: Iran is grouped under West Asia.
 * Transcontinental: Turkey → West Asia (UN M49); Russia → Europe (UN M49 Eastern Europe), still clickable anywhere.
 * Market classification follows MSCI's published market classification as of mid-2024, for reference only —
 * verify against the current MSCI publication before relying on it. Anything not listed is "Unclassified". */
export const ASIA_SUBREGIONS = {
  "East Asia": ["CHN", "JPN", "KOR", "PRK", "MNG", "TWN", "HKG", "MAC"],
  "Southeast Asia": ["SGP", "IDN", "MYS", "THA", "VNM", "PHL", "KHM", "LAO", "MMR", "BRN", "TLS"],
  "South Asia": ["IND", "PAK", "BGD", "LKA", "NPL", "BTN", "MDV", "AFG"],
  "Central Asia": ["KAZ", "UZB", "KGZ", "TJK", "TKM"],
  "West Asia": ["SAU", "ARE", "QAT", "KWT", "BHR", "OMN", "YEM", "IRQ", "IRN", "JOR", "LBN", "ISR", "SYR", "PSE", "TUR", "CYP", "GEO", "ARM", "AZE"],
};
export const MSCI_CLASS = {
  Developed: ["USA", "CAN", "GBR", "IRL", "DEU", "FRA", "NLD", "BEL", "LUX", "CHE", "AUT", "DNK", "NOR", "SWE", "FIN", "ITA", "ESP", "PRT", "ISR", "JPN", "HKG", "SGP", "AUS", "NZL"],
  Emerging: ["CHN", "IND", "IDN", "KOR", "MYS", "PHL", "TWN", "THA", "SAU", "ARE", "QAT", "KWT", "TUR", "BRA", "MEX", "CHL", "COL", "PER", "ZAF", "EGY", "GRC", "POL", "HUN", "CZE"],
  Frontier: ["VNM", "BGD", "LKA", "PAK", "KAZ", "JOR", "BHR", "OMN"],
};
/** Small countries and territories missing from the 1:110m boundary data: shown as clickable points. [lon, lat] */
export const SMALL_PLACES = {
  HKG: { name: "Hong Kong", at: [114.17, 22.32] }, MAC: { name: "Macau", at: [113.55, 22.2] },
  SGP: { name: "Singapore", at: [103.82, 1.35] }, MDV: { name: "Maldives", at: [73.5, 4.2] },
  BHR: { name: "Bahrain", at: [50.56, 26.07] }, CYM: { name: "Cayman Islands", at: [-81.25, 19.31] },
};
