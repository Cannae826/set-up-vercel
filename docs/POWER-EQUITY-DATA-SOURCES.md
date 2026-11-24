# Power Equity & 3D Infrastructure: data sources and licences

The software licence and the data licence are recorded separately. Every layer in the app shows its source, version, licence and classification. `public/power/data/MANIFEST.json` is the machine-readable record.

## Integrated
| Layer | Source / version | Licence & obligations | Classification | Coverage limits |
|---|---|---|---|---|
| Existing US data centers (2,008 features; 483 buildings linked to the campus that contains them, so they are not double-counted) | IM3 Open Source Data Center Atlas, PNNL, DOI 10.57931/2550666; repo commit `472c679` (2026-11-13) | **ODbL 1.0** (derived from OpenStreetMap). Attribution "© OpenStreetMap contributors" is shown on every map; `dc-existing.json` is a derivative database and stays ODbL. IM3 software is BSD-2 (`IM3-SOFTWARE-LICENSE.txt`). | Observed (crowd-sourced tags) | OSM tags are incomplete. Operator is a tag, not a verified parent company. No IT capacity, so no MW are inferred from floor area. |
| Modelled 2035 data-center sites (20 scenarios) | IM3 Projected US Data Center Locations v1.1, DOI 10.57931/2571680 | **CC BY 4.0** (attribution shown) | Modelled, not projects | Feasible-site representations; the authors advise against local use. No IT MW in the centroid files. |
| Power plants (34,936 worldwide; 9,833 US) | WRI Global Power Plant Database, `output_database` (v1.3.0, 2021), repo commit `7a91cfb` | **CC BY 4.0** (attribution shown); code MIT | Historical | Snapshot of capacity years 2017–2019: no later additions or retirements, owner is free text (historical, e.g. Exelon before the 2022 Constellation separation), and generation covers 2019 only. |
| US state outlines | US Census TIGER/Line 2024 (via IM3) | Public domain | Reference | Display only, simplified |
| Country borders | `public/global-macro/world.geo.json` (Natural Earth-derived), reused read-only | Public domain / Unlicense | Reference | 1:110m |
| NYISO zonal DA prices and load | NYISO MIS (existing Power pipeline) | Public | Observed | One ISO only. Zones are placed at a representative city; boundaries are not drawn. |
| Company fundamentals | SEC EDGAR XBRL company facts and `company_tickers.json` (free) | US Government public data; fair-access: declared User-Agent (`SEC_USER_AGENT` env, defaulting to the site contact), ≤ ~4 requests/s, 24 h cache | Observed, as filed (first-reported, point-in-time) | Foreign filers may use IFRS or not file XBRL; tag choices vary and are shown |
| Contracts and catalysts | Primary press releases: Constellation (20 Sep 2024; 3 Jun 2025), Talen via GlobeNewswire (11 Jun 2025), Homer City via Business Wire / Utility Dive | Facts cited with links | Verified announcements | Prices undisclosed, so they are left blank. Last verified 2026-11-23. |

## Evaluated, not integrated (with reason)
- **Epoch AI Data Center Atlas:** the site could not be reached from the build environment and the dataset licence was not verified. Pending.
- **Global Energy Monitor GIPT:** downloads need registration (CC BY 4.0, per GEM). Owner action is needed to download; then add it through the same build script.
- **EIA-860 / 860M / 923 / 861:** need the free API key (`EIA_API_KEY`) or bulk files. These are needed for **ownership (Schedule 4)**, current plants, generation and fuel. This is the main blocker for attributable MW and the exposure matrix.
- **Berkeley Lab Queued Up:** the spreadsheet is downloadable but was not fetched here. Pending.
- **OpenStreetMap / Overpass:** not queried at runtime (fair-use limits); IM3's processed extract is used instead.
- **Reference only, not redistributed:** Baker Institute map; NLR Speed-to-Power viewer; Open Infrastructure Map.
- **Equity prices:** no licensed provider is connected. The repo's SimbaGPT uses Finnhub (`FINNHUB_API_KEY`), but its redistribution and display terms for this use have not been confirmed, so it is **not** used here. **Owner decision needed:** confirm a provider and plan whose terms permit display on this members-only site. Until then, price analytics run only on a CSV the user supplies, parsed in the browser and never uploaded.

## Rendering libraries
- **Three.js r160 (MIT):** reused read-only from `/space/vendor`.
- **d3 7.9 (ISC):** vendored.
- **deck.gl / MapLibre / PMTiles / CesiumJS:** evaluated but not used. The npm registry is unreachable from the build environment, and free hosted tiles or terrain carry separate terms. One self-hosted engine keeps a single WebGL context; no paid tiles or imagery are used.
- **Earth texture:** NASA GIBS Blue Marble (public domain), labelled not live.
