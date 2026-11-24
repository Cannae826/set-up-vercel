# Power Intelligence: data sources and open-source audit

The software licence and the licence of the data are recorded separately. Items marked † were not re-verified in this session; check each repository's LICENSE before reusing code.

## Data in use
| Source | What | Access | Terms / attribution | Status |
|---|---|---|---|---|
| NYISO MIS public CSVs (`mis.nyiso.com/public/csv/…`) | Zonal DA LBMP (hour-beginning), RT 5-min LBMP (interval-ending), real-time load and fuel mix (instantaneous, with an EDT/EST column) | No key. Daily CSVs are used for recent days and monthly `_csv.zip` archives for older ones. Formats verified against GridStatus's open-source parser. | Public market data; attributed as "NYISO" | **Integrated** (Market Observation) |
| FRED `DHHNGSP` | Henry Hub natural gas spot, daily ($/MMBtu, source EIA) | No key (fredgraph CSV) | Attributed to EIA via FRED. This is a Louisiana hub, not NY delivered gas; the mismatch is disclosed on screen | **Integrated** |
| EIA Open Data API v2, `electricity/operating-generator-capacity` (Form 860M) | Generator inventory: nameplate and net summer MW, technology, status, in-service date | Needs a **free** API key in the `EIA_API_KEY` env var | US government public data | **Wired, inactive** until the owner adds the key (the UI says so) |
| EIA-930, EIA-923, EIA-860 annual | Hourly BA data; generation and fuel (heat rates); full plant attributes | Free (API key, or bulk files) | Public | Not yet integrated |
| PJM Data Miner 2 | PJM LMPs, load | Free account and API key | PJM terms | Not yet integrated (needs owner's key) |
| CAISO OASIS / ERCOT / MISO / ISO-NE / SPP | ISO market data | Public portals (ERCOT's public API needs a free subscription key) | Each ISO's terms | Not yet integrated |
| Homer City Energy Campus (project monitor) | Announced capacity, CAPEX, stage, timeline | Sponsor press releases and trade press | Cited with dates; last verified 2026-11-23 | Integrated (text) |

## Open-source tools evaluated
| Project | Use | Licence | Decision |
|---|---|---|---|
| GridStatus (`gridstatus/gridstatus`) | Python ISO data ingestion | BSD-3-Clause † | Used as the **reference** for NYISO URL patterns, interval conventions and the congestion sign. Not run here, because the site has no Python runtime. Its hosted API is a separate paid product and is not used. |
| PyPSA | Energy-system optimisation (LP/MILP) | MIT † | Deferred to Phase 6: needs a Python service or offline precomputation (requires approval) |
| PyPSA-USA | US-scale model and datasets | MIT † | Not for the browser; large data downloads; candidate for offline scenario runs |
| pandapower | AC/DC power flow | BSD-3-Clause † | Candidate for a multi-node lab (offline) |
| MATPOWER | Benchmark test cases (e.g. IEEE 9/14/30-bus), OPF | BSD-3-Clause † | Candidate source of benchmark networks to validate future multi-node DC-OPF |
| HiGHS | Open-source LP/MIP solver | MIT † | Preferred solver for Phase 6; a WebAssembly build could run small LPs in the browser. Not used yet. |
| Open Infrastructure Map | Infrastructure map built on OpenStreetMap | Code: see repo †; data: OSM, **ODbL** (attribution and share-alike for derived databases) | Not integrated; ODbL obligations need review first |
| OWID energy-data | Global energy statistics | Data **CC BY 4.0**; underlying series (e.g. Energy Institute, Ember) carry their own terms † | Candidate for global comparisons |

## Conventions implemented
- **Time:** NYISO local Eastern prevailing time is converted to UTC. EDT/EST is taken from the file when present; otherwise a repeated stamp on the fall-back day is treated as EST. The spring-forward gap is respected.
- **Interval labels:** DA = hour-beginning; RT 5-min = interval-ending; load and fuel mix = instantaneous.
- **Prices:** negative prices and zeros are kept; blanks stay missing (`null`).
- **Congestion sign:** NYISO publishes it with the opposite sign, so it is flipped to make LBMP = energy + losses + congestion (as in GridStatus).
- **Units:** MW vs MWh are kept distinct; heat rate is in MMBtu/MWh (= Btu/kWh ÷ 1000); everything is in USD.
- **Caching:**
  - Published past days: 7 days in memory and 1 day at the CDN.
  - Today's files: 5 minutes.
  - Henry Hub: 6 hours.
  - EIA inventory: 7 days.
  - Failures are never cached.
