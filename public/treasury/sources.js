// @ts-check
/* DATA — sources, update frequency, licence, and what is not available. */
import { esc } from "/eqd/ui.js";
const ROWS = [
  ["Treasury constant-maturity yields (1M–30Y)", "FRED DGS1MO … DGS30 (Federal Reserve H.15; yields from U.S. Treasury)", "Daily, next business day", "Public; cite FRED", "https://fred.stlouisfed.org/series/DGS10"],
  ["TIPS real yields, breakevens, 5y5y", "FRED DFII5/10/30, T5YIE, T10YIE, T5YIFR", "Daily", "Public; cite FRED", "https://fred.stlouisfed.org/series/T10YIE"],
  ["10Y term premium", "FRED THREEFYTP10 (Kim–Wright, Federal Reserve Board)", "Daily (model)", "Public; model estimate", "https://fred.stlouisfed.org/series/THREEFYTP10"],
  ["Policy & funding rates", "FRED DFF, SOFR (NY Fed), IORB", "Daily", "Public", "https://fred.stlouisfed.org/series/SOFR"],
  ["Fed balance sheet, reserves, RRP, weekly TGA", "FRED WALCL, TREAST, WRESBAL, WTREGEN (H.4.1); RRPONTSYD", "Weekly / daily", "Public", "https://www.federalreserve.gov/releases/h41/"],
  ["Auction schedule & results", "TreasuryDirect TA_WS (auctioned, announced)", "Same day as auction", "Public (U.S. Government)", "https://www.treasurydirect.gov/auctions/upcoming/"],
  ["Debt to the Penny", "Treasury Fiscal Data API", "Daily", "Public domain", "https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/"],
  ["Treasury General Account", "Daily Treasury Statement — Operating Cash Balance (Fiscal Data API)", "Daily, 4 pm next day", "Public domain", "https://fiscaldata.treasury.gov/datasets/daily-treasury-statement/"],
  ["Average interest rates", "Fiscal Data — Average Interest Rates on U.S. Treasury Securities", "Monthly", "Public domain", "https://fiscaldata.treasury.gov/datasets/average-interest-rates-treasury-securities/"],
  ["Deficit & interest payments", "FRED MTSDS133FMS (Monthly Treasury Statement), A091RC1Q027SBEA (BEA)", "Monthly / quarterly", "Public", "https://fred.stlouisfed.org/series/MTSDS133FMS"],
];
const NA = [["Intraday Treasury prices / yields", "Dealer and venue data (BrokerTec, Tradeweb, Bloomberg) — licensed"], ["Auction tails", "Need 1 pm when-issued yields — dealer data, not public"], ["Repo for specific CUSIPs (specials)", "DTCC GCF / tri-party aggregates are public at a lag; issue-level repo is licensed"], ["Futures, basis, CTD", "CME data — licensed for redistribution"], ["Swap spreads, SOFR swaps", "Licensed (ICE / dealer)"], ["MOVE index", "ICE — licensed"], ["Foreign holdings (TIC)", "Public monthly (Treasury TIC) — not yet integrated"], ["Primary dealer positions", "NY Fed weekly — public, not yet integrated"]];
export async function mount(root) {
  root.innerHTML = `<section class="card"><header><h2>Data Sources</h2></header><div class="tscroll"><table class="t"><tr><th class="l">Data</th><th class="l">Source</th><th class="l">Frequency</th><th class="l">Terms</th></tr>${ROWS.map(([a, b, c, d, u]) => `<tr><td class="l"><b>${esc(a)}</b></td><td class="w"><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(b)}</a></td><td class="l">${esc(c)}</td><td class="l">${esc(d)}</td></tr>`).join("")}</table></div>
    <p class="note">All data is end-of-day or slower from official public sources, fetched by SIMBA's server and cached (FRED 3 h, Fiscal Data 3 h, auctions 15 min). Every chart states its series and as-of date. If a source fails, the panel says “unavailable” instead of showing estimated values.</p></section>
    <section class="card"><header><h2>Not available</h2></header><table class="t">${NA.map(([a, b]) => `<tr><td class="l"><b>${esc(a)}</b></td><td class="w">${esc(b)}</td></tr>`).join("")}</table></section>`;
}
