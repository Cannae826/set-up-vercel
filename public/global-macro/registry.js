// @ts-check
/* Global Macro registry: indicators, geography conventions, G10 markets, presets. No data values live here. */

/** World Bank WDI indicators. kind: level (index-able), pct (percent), rate (annual % change). */
export const IND = {
  "SP.POP.TOTL": { label: "Population", unit: "people", f: "count", kind: "level" },
  "SP.POP.GROW": { label: "Population growth", unit: "annual %", f: "pct" },
  "EN.POP.DNST": { label: "Population density", unit: "people per km² of land", f: "num1" },
  "SP.URB.TOTL.IN.ZS": { label: "Urban population", unit: "% of total", f: "pct" },
  "SP.DYN.LE00.IN": { label: "Life expectancy at birth", unit: "years", f: "num1" },
  "NY.GDP.MKTP.CD": { label: "Nominal GDP", unit: "current US$", f: "usd", kind: "level" },
  "NY.GDP.MKTP.PP.CD": { label: "GDP, PPP", unit: "current international $", f: "usd", kind: "level" },
  "NY.GDP.PCAP.CD": { label: "GDP per capita", unit: "current US$", f: "usd0", kind: "level" },
  "NY.GDP.PCAP.PP.CD": { label: "GDP per capita, PPP", unit: "current international $", f: "usd0", kind: "level" },
  "NY.GDP.MKTP.KD.ZG": { label: "Real GDP growth", unit: "annual %", f: "pct" },
  "FP.CPI.TOTL.ZG": { label: "CPI inflation", unit: "annual %", f: "pct" },
  "SL.UEM.TOTL.ZS": { label: "Unemployment", unit: "% of labor force (modeled ILO estimate)", f: "pct" },
  "SL.TLF.CACT.ZS": { label: "Labor-force participation", unit: "% of population 15+ (modeled ILO estimate)", f: "pct" },
  "GC.DOD.TOTL.GD.ZS": { label: "Central government debt", unit: "% of GDP (central government only)", f: "pct" },
  "GC.NLD.TOTL.GD.ZS": { label: "Net lending (+) / borrowing (−)", unit: "% of GDP (central government)", f: "pct" },
  "GC.XPN.TOTL.GD.ZS": { label: "Government expense", unit: "% of GDP (central government)", f: "pct" },
  "NE.EXP.GNFS.ZS": { label: "Exports of goods & services", unit: "% of GDP", f: "pct" },
  "NE.IMP.GNFS.ZS": { label: "Imports of goods & services", unit: "% of GDP", f: "pct" },
  "BN.CAB.XOKA.GD.ZS": { label: "Current-account balance", unit: "% of GDP", f: "pct" },
  "BX.KLT.DINV.WD.GD.ZS": { label: "FDI, net inflows", unit: "% of GDP", f: "pct" },
  "PA.NUS.FCRF": { label: "Official exchange rate", unit: "local currency per US$, period average", f: "num2" },
};
/** Globe marker metrics (World Bank). diverging = can be negative. */
export const MARKER_METRICS = {
  pop: { ind: "SP.POP.TOTL", label: "Population" },
  gdp: { ind: "NY.GDP.MKTP.CD", label: "Nominal GDP" },
  gdppc: { ind: "NY.GDP.PCAP.CD", label: "GDP per capita" },
  growth: { ind: "NY.GDP.MKTP.KD.ZG", label: "GDP growth", diverging: true },
  infl: { ind: "FP.CPI.TOTL.ZG", label: "Inflation", diverging: true },
  unemp: { ind: "SL.UEM.TOTL.ZS", label: "Unemployment" },
};
export const PROFILE = [
  ["Overview", ["SP.POP.TOTL", "NY.GDP.MKTP.CD", "NY.GDP.PCAP.CD", "NY.GDP.MKTP.KD.ZG", "FP.CPI.TOTL.ZG", "SL.UEM.TOTL.ZS"]],
  ["Demographics", ["SP.POP.TOTL", "SP.POP.GROW", "EN.POP.DNST", "SP.URB.TOTL.IN.ZS", "SP.DYN.LE00.IN"]],
  ["Economic output", ["NY.GDP.MKTP.CD", "NY.GDP.MKTP.PP.CD", "NY.GDP.PCAP.CD", "NY.GDP.PCAP.PP.CD", "NY.GDP.MKTP.KD.ZG"]],
  ["Inflation & labor", ["FP.CPI.TOTL.ZG", "SL.UEM.TOTL.ZS", "SL.TLF.CACT.ZS"]],
  ["Fiscal", ["GC.DOD.TOTL.GD.ZS", "GC.NLD.TOTL.GD.ZS", "GC.XPN.TOTL.GD.ZS"]],
  ["External sector", ["NE.EXP.GNFS.ZS", "NE.IMP.GNFS.ZS", "BN.CAB.XOKA.GD.ZS", "BX.KLT.DINV.WD.GD.ZS", "PA.NUS.FCRF"]],
];
export const HISTORY = ["NY.GDP.MKTP.CD", "NY.GDP.MKTP.KD.ZG", "SP.POP.TOTL", "NY.GDP.PCAP.CD", "FP.CPI.TOTL.ZG", "SL.UEM.TOTL.ZS"];
export const COMPARE_ROWS = ["SP.POP.TOTL", "NY.GDP.MKTP.CD", "NY.GDP.MKTP.PP.CD", "NY.GDP.PCAP.CD", "NY.GDP.MKTP.KD.ZG", "FP.CPI.TOTL.ZG", "SL.UEM.TOTL.ZS", "GC.DOD.TOTL.GD.ZS", "BN.CAB.XOKA.GD.ZS"];

/* Geography. Asia follows UN M49 subregions (Iran, Turkey, the Caucasus and Cyprus in West Asia).
 * Russia is counted in Europe. "Middle East & Africa" = Africa + West Asia excluding Turkey, the Caucasus and Cyprus,
 * so Gulf states appear under both All Asia and Middle East & Africa (each view is computed separately, never added together). */
export const ASIA_SUBREGIONS = {
  "East Asia": ["CHN", "JPN", "KOR", "PRK", "MNG", "TWN", "HKG", "MAC"],
  "Southeast Asia": ["SGP", "IDN", "MYS", "THA", "VNM", "PHL", "KHM", "LAO", "MMR", "BRN", "TLS"],
  "South Asia": ["IND", "PAK", "BGD", "LKA", "NPL", "BTN", "MDV", "AFG"],
  "Central Asia": ["KAZ", "UZB", "KGZ", "TJK", "TKM"],
  "West Asia": ["SAU", "ARE", "QAT", "KWT", "BHR", "OMN", "YEM", "IRQ", "IRN", "JOR", "LBN", "ISR", "SYR", "PSE", "TUR", "CYP", "GEO", "ARM", "AZE"],
};
const ASIA = new Set(Object.values(ASIA_SUBREGIONS).flat());
const NOT_MIDEAST = new Set(["TUR", "CYP", "GEO", "ARM", "AZE"]);
/** Places too small for the 1:110m boundary file: always drawn as point markers. */
export const SMALL_PLACES = { HKG: { name: "Hong Kong SAR, China", at: [114.17, 22.32] }, MAC: { name: "Macao SAR, China", at: [113.55, 22.17] }, SGP: { name: "Singapore", at: [103.82, 1.35] }, MDV: { name: "Maldives", at: [73.5, 4.2] }, BHR: { name: "Bahrain", at: [50.56, 26.07] } };
/** World Bank region names → continent buckets (used only when a country is not in the Asia list). */
const WB_TO = { "North America": "Americas", "Latin America & Caribbean": "Americas", "Europe & Central Asia": "Europe", "Sub-Saharan Africa": "Africa", "Middle East & North Africa": "Africa", "Middle East, North Africa, Afghanistan & Pakistan": "Africa", "East Asia & Pacific": "Oceania", "South Asia": "Asia" };
export function geoOf(iso3, wbRegion) {
  if (ASIA.has(iso3)) return { continent: "Asia", sub: Object.entries(ASIA_SUBREGIONS).find(([, l]) => l.includes(iso3))?.[0] ?? null };
  if (iso3 === "RUS") return { continent: "Europe", sub: null };
  return { continent: WB_TO[wbRegion ?? ""] ?? "Other", sub: null };
}
/** Region filters (shortcuts). */
export const REGIONS = {
  global: { label: "Global", at: [-10, 20], k: 1, has: () => true },
  americas: { label: "Americas", at: [-80, 12], k: 1.25, has: (g) => g.continent === "Americas" },
  europe: { label: "Europe", at: [15, 50], k: 2.3, has: (g) => g.continent === "Europe" },
  asia: { label: "All Asia", at: [88, 32], k: 1.45, has: (g) => g.continent === "Asia" },
  mea: { label: "Middle East & Africa", at: [30, 8], k: 1.4, has: (g, c) => g.continent === "Africa" || (g.sub === "West Asia" && !NOT_MIDEAST.has(c)) },
};
export const ASIA_VIEWS = { "East Asia": { at: [118, 36], k: 2.6 }, "Southeast Asia": { at: [110, 6], k: 2.6 }, "South Asia": { at: [78, 22], k: 2.8 }, "Central Asia": { at: [65, 44], k: 3 }, "West Asia": { at: [46, 28], k: 2.8 } };
export const NO_WB = { TWN: "Taiwan is not covered by the World Bank's World Development Indicators." };

/* G10 rates & FX. G10 is the currency-market convention (10 currencies), not a count of sovereigns. */
export const G10 = [
  { ccy: "USD", market: "United States", iso3: "USA", bis: "US", bank: "Federal Reserve", url: "https://www.federalreserve.gov/monetarypolicy.htm", y10: "IRLTLT01USM156N", at: [-77.0, 38.9] },
  { ccy: "EUR", market: "Euro area", iso3: "EMU", bis: "XM", bank: "European Central Bank", url: "https://www.ecb.europa.eu/mopo/html/index.en.html", y10: "IRLTLT01EZM156N", at: [8.68, 50.11], union: true },
  { ccy: "GBP", market: "United Kingdom", iso3: "GBR", bis: "GB", bank: "Bank of England", url: "https://www.bankofengland.co.uk/monetary-policy", y10: "IRLTLT01GBM156N", at: [-0.13, 51.5] },
  { ccy: "JPY", market: "Japan", iso3: "JPN", bis: "JP", bank: "Bank of Japan", url: "https://www.boj.or.jp/en/mopo/index.htm", y10: "IRLTLT01JPM156N", at: [139.7, 35.7] },
  { ccy: "CHF", market: "Switzerland", iso3: "CHE", bis: "CH", bank: "Swiss National Bank", url: "https://www.snb.ch/en/the-snb/mandates-goals/monetary-policy", y10: "IRLTLT01CHM156N", at: [7.45, 46.95] },
  { ccy: "CAD", market: "Canada", iso3: "CAN", bis: "CA", bank: "Bank of Canada", url: "https://www.bankofcanada.ca/core-functions/monetary-policy/", y10: "IRLTLT01CAM156N", at: [-75.7, 45.4] },
  { ccy: "AUD", market: "Australia", iso3: "AUS", bis: "AU", bank: "Reserve Bank of Australia", url: "https://www.rba.gov.au/monetary-policy/", y10: "IRLTLT01AUM156N", at: [149.1, -35.3] },
  { ccy: "NZD", market: "New Zealand", iso3: "NZL", bis: "NZ", bank: "Reserve Bank of New Zealand", url: "https://www.rbnz.govt.nz/monetary-policy", y10: "IRLTLT01NZM156N", at: [174.8, -41.3] },
  { ccy: "SEK", market: "Sweden", iso3: "SWE", bis: "SE", bank: "Sveriges Riksbank", url: "https://www.riksbank.se/en-gb/monetary-policy/", y10: "IRLTLT01SEM156N", at: [18.07, 59.33] },
  { ccy: "NOK", market: "Norway", iso3: "NOR", bis: "NO", bank: "Norges Bank", url: "https://www.norges-bank.no/en/topics/Monetary-policy/", y10: "IRLTLT01NOM156N", at: [10.75, 59.91] },
  { ccy: "DKK", market: "Denmark (optional)", iso3: "DNK", bis: "DK", bank: "Danmarks Nationalbank", url: "https://www.nationalbanken.dk/en", y10: "IRLTLT01DKM156N", at: [12.57, 55.68], optional: true },
];
/** Euro-area sovereign issuers analysed separately (each its own bond market, one monetary policy). */
export const EURO_SOVS = [
  { market: "Germany", iso3: "DEU", y10: "IRLTLT01DEM156N" }, { market: "France", iso3: "FRA", y10: "IRLTLT01FRM156N" },
  { market: "Italy", iso3: "ITA", y10: "IRLTLT01ITM156N" }, { market: "Spain", iso3: "ESP", y10: "IRLTLT01ESM156N" },
];
export const EUROZONE = new Set(["AUT", "BEL", "HRV", "CYP", "EST", "FIN", "FRA", "DEU", "GRC", "IRL", "ITA", "LVA", "LTU", "LUX", "MLT", "NLD", "PRT", "SVK", "SVN", "ESP"]);
export const Y10_MARKETS = [...G10.map((g) => ({ key: g.y10, label: g.market.replace(" (optional)", "") })), ...EURO_SOVS.map((s) => ({ key: s.y10, label: s.market }))];
export const SPREAD_PRESETS = [["IRLTLT01USM156N", "IRLTLT01DEM156N"], ["IRLTLT01USM156N", "IRLTLT01JPM156N"], ["IRLTLT01GBM156N", "IRLTLT01DEM156N"], ["IRLTLT01AUM156N", "IRLTLT01USM156N"], ["IRLTLT01ITM156N", "IRLTLT01DEM156N"], ["IRLTLT01FRM156N", "IRLTLT01DEM156N"]];
/** FX from the Fed H.10 release (noon buying rates in New York). inv: series quotes the other way round. */
export const FX = [
  { pair: "EUR/USD", fred: "DEXUSEU", base: "EUR", quote: "USD" }, { pair: "GBP/USD", fred: "DEXUSUK", base: "GBP", quote: "USD" },
  { pair: "USD/JPY", fred: "DEXJPUS", base: "USD", quote: "JPY" }, { pair: "USD/CHF", fred: "DEXSZUS", base: "USD", quote: "CHF" },
  { pair: "USD/CAD", fred: "DEXCAUS", base: "USD", quote: "CAD" }, { pair: "AUD/USD", fred: "DEXUSAL", base: "AUD", quote: "USD" },
  { pair: "NZD/USD", fred: "DEXUSNZ", base: "NZD", quote: "USD" },
  { pair: "EUR/GBP", cross: ["DEXUSEU", "/", "DEXUSUK"], base: "EUR", quote: "GBP" }, { pair: "EUR/JPY", cross: ["DEXUSEU", "*", "DEXJPUS"], base: "EUR", quote: "JPY" },
];
export const CURVE_MARKETS = { US: "US Treasury (CMT par)", EA_AAA: "Euro area AAA (spot)", EA_ALL: "Euro area all issuers (spot)", CA: "Canada (benchmark)" };
export const PRESETS = {
  "Major economies": ["USA", "CHN", "JPN", "DEU", "IND"],
  G7: ["USA", "CAN", "GBR", "FRA", "DEU", "ITA", "JPN"],
  "Asia-Pacific": ["CHN", "JPN", "IND", "KOR", "SGP", "IDN"],
  "Emerging markets sample": ["IND", "BRA", "IDN", "MEX", "ZAF"],
};
export const MAX_COMPARE = 10;
