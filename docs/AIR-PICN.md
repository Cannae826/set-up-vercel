# SIMBA AIR and Pricing Intelligence & Contract Negotiation (PICN)

There are two independent Terminal sections. Both are members-only, `noindex`, and appear as their own groups in the Terminal sidebar. Both run on one shared intelligence layer.

| | Route | Purpose |
|---|---|---|
| **SIMBA AIR** — Aviation & Supply Chain Intelligence | `/terminal/air` | Industry intelligence, operating data and commercial opportunity discovery for aviation. |
| **PICN** — Pricing Intelligence & Contract Negotiation | `/terminal/picn` | A multi-industry commercial and pricing platform. Aviation is one vertical; the others are grocery, pharmacy, discount retail, fuel & convenience, hospitality, e-commerce, healthcare and government. |

PICN is not nested under SIMBA AIR. The main website navigation is unchanged, because new sections live inside the Terminal.

## Shared layer (`public/commerce/`)

| File | What it holds |
|---|---|
| `entities.js` | One registry for both platforms, with standardized IDs: `CO-` company, `IND-` industry (NAICS), `FAC-` facility (airport), `REL-` relationship, `CT-` contract, `PS-` pricing schedule, `SCN-` scenario, `CASE-` case. Every record carries provenance. `validate()` checks for unique IDs and that references resolve. It also defines the data kinds: reported, modeled, hypothetical, actual. |
| `contracts.js` | The contract library: classification, clause intelligence (categories, values, citations, verification state), comparison, PII screening, clause segmentation and tagging of pasted text, word-level diff, and the obligations calendar. |
| `pricing.js` | The pricing engine. See the next table. |
| `txecon.js` | The transaction economics engine. Templates (aviation, retail, fuel, government) turn reported operating data and labelled assumptions into modeled card volume, transaction counts, cross-border share and corporate share, with low / base / high ranges. |
| `data.js` | Data loaders. FRED falls back to a labelled BETA dummy series. SEC EDGAR comes through the existing Power proxy and is never simulated. OurAirports, OpenFlights and OpenSky are also loaded here. |
| `store.js` | Browser-local storage for scenarios, cases, clause verifications and user-added contracts. |
| `shell.js` | The shared sidebar and router. Query parameters (`?co=CO-DAL`) support deep links across the two platforms. |

The pricing engine (`pricing.js`) is used from both the merchant and the provider perspective. It covers:

- **Pricing structures:** MDR, interchange++, volume tiers (marginal or cliff) and fixed per-transaction fees.
- **Fees:** cross-border and FX fees, plus gateway and fixed fees.
- **Incentives:** rebates, signing bonus and marketing fund.
- **Settlement:** the cost of settlement float.
- **Economics:** merchant cost of acceptance, provider contribution and multi-year deal NPV for both sides.
- **Negotiation:** BATNA/ZOPA and concession ranking.
- **Analysis:** tornado sensitivity.

### Server endpoint

`app/api/commerce/[source]` serves the data through `lib/commerce/sources.mjs`. It uses no keys:

- **FRED series, from an allowlist:** Census retail sales by kind of business, EIA jet fuel, BTS load factor and revenue passenger-miles, and BLS airline-fare CPI.
- **OpenSky state vectors:** cached for 30 seconds.

## Contract case study

The case study is the New York State OGS – American Express Card Acceptance Agreement, contract PS69501 (award NEG-23234, 16 Nov 2021 – 15 Nov 2026). It is a public State record. The base agreement and its Appendix C pricing are published on online.ogs.ny.gov.

- **What was extracted:** 44 clauses. Each has a section, page, category, a paraphrased summary, key values and a link to the PDF. The areas covered are pricing, settlement, chargebacks, gateway and convenience fees, amendments, protective actions, reporting, term and termination, and the exceptions to the Merchant Regulations.
- **Appendix C standard rates:**
  - Non-CPC 2.15%
  - CPC 2.05%
  - Prepaid 1.15%
  - Unregulated debit 1.20%
  - One-day payment plan
- **What is recorded as "not stated":** gateway fee amounts, territory rates and the payment cutoff time, among others. None of these are filled in.
- **Verification:** every clause starts as `machine-extracted`. The summaries were produced from the public PDFs by an automated reader. A person must check each clause against the PDF and mark it verified; their initials are stored locally.
- **Contract period:** the stated period ended on 15 Nov 2026. The library flags this, and any renewal still needs to be confirmed with OGS.
- **Other public agreements:** three more were identified and classified but not ingested. They are the North Carolina AmEx acceptance agreement, the NYS processing contract with Key Merchant Services (PS68914) and the NYS JPMorgan purchasing-card contract (PS69527).
- **Agreements from earlier conversations:** none were available in this session. Paste them into Customized Contract Intelligence → Add a public agreement.

Classification keeps merchant acceptance agreements separate from cardmember, corporate card, loyalty, co-brand and processing agreements. Consumer documents and personal data are refused by the PII screen.

## Data sources

| Source | Licence / terms | Used for |
|---|---|---|
| SEC EDGAR XBRL company facts | Public | Reported financials |
| OurAirports | Public domain | 3,245 airports with scheduled service |
| OpenFlights routes and airlines | ODbL 1.0 | Route data is a June 2014 snapshot, labelled historical |
| OpenSky Network | Free for research and non-commercial use; attribution | Live aircraft. If OpenSky is unreachable, the tracker shows labelled simulated aircraft on 2014 routes |
| FRED (Census, EIA, BTS, BLS) | Free | Market and industry series. If FRED is unreachable, labelled BETA dummy series are shown |
| NASA GIBS Blue Marble | Free | Globe texture |
| Public procurement documents | Public records | As cited |

No paid APIs are used.

## Rebuilding the reference data

```
git clone --depth 1 https://github.com/davidmegginson/ourairports-data
git clone --depth 1 https://github.com/jpatokal/openflights   # data/ folder only
python3 tools/air/build_data.py ourairports-data openflights/data public/air/data
```

## Not built yet

- **Aviation data:**
  - BTS T-100 passenger and cargo by carrier and airport.
  - FAA aircraft registry for fleets and lessors.
  - 10-K text tables for fuel gallons, passengers and fleet counts.
- **Network maps:** ISO/RTO-style regional maps for airports.
- **Contracts:** multi-party contract amendments beyond version notes.
- **Platform:** server-side persistence of scenarios and cases (they are browser-local today), and authentication-scoped sharing.

Tests: `npm run test:commerce` (8 tests).
