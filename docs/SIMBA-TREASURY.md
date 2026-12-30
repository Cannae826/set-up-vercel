# SIMBA Treasury — US Treasury Monitor

Route `/terminal/treasury` (members only, `noindex`), its own group in the Terminal sidebar. Light Terminal theme
(`/eqd/style.css` + `public/treasury/treasury.css`), shared shell `public/commerce/shell.js`.

| Code | Page | Data |
|---|---|---|
| OVRV | Key yields and spreads, curve vs 1W/1M/1Y, changes by tenor, next auctions, debt and TGA | FRED H.15; TreasuryDirect; Fiscal Data |
| CURV | Yield history by tenor, 2s10s / 3m10y / 5s30s / 2s5s10s, percentiles, days inverted, 10Y term premium | FRED (DGS*, THREEFYTP10) |
| REAL | TIPS real yields, breakevens, 5y5y, nominal = real + breakeven | FRED (DFII*, T5YIE, T10YIE, T5YIFR) |
| AUCT | Announced auctions, 21-day results, tenor history: stop-out, bid-to-cover vs trailing 6, bidder mix | TreasuryDirect TA_WS |
| DEBT | Debt to the Penny, average rate on marketable debt by type, 12-month deficit, interest payments | Fiscal Data; FRED (MTS, BEA) |
| LIQ | TGA (daily DTS + weekly H.4.1), reserves, ON RRP, Fed balance sheet, EFFR/SOFR/IORB, SOFR − IORB | Fiscal Data; FRED |
| CALC | Price ↔ yield, durations, convexity, DV01, ±bp scenarios | Your inputs (optional FRED pre-fill) |
| RV | Carry & roll-down by tenor (bp of yield), DV01-neutral steepener/flattener | FRED curve + SOFR |
| DATA | Sources, frequency, terms, and what is not available | — |

Server: `app/api/treasury/[source]` → `lib/treasury/sources.mjs` (`fred`, `debt`, `tga`, `avg-rates`, `auctions`,
`upcoming`). FRED series and Fiscal Data endpoints are allowlisted; responses are CDN-cached (FRED 1 h, Fiscal Data 1 h,
auctions 15 min). Failures return an error and the page says "unavailable" — there is no placeholder data.

Not available (licensed or non-public): intraday prices, auction tails (when-issued yields), issue-level repo, futures
basis, swap spreads, MOVE. Tests: `npm run test:treasury`.
