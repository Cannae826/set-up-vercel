# SIMBA AIR — Global Aviation Intelligence

Route `/terminal/air` (members only, `noindex`, one entry in the Terminal sidebar). Aviation only — the payment and
pricing modules were removed at the owner's request (Dec 2026). Dark navy theme (`public/air/air.css`, no gold).

## Functions

| Code | Function | Data and status labels |
|---|---|---|
| OVRV | Landing page: 3D globe, search bar, observed counts by region, operator and type | Live ADS-B (observed) |
| LIVE | Full globe: filters (airline/cargo/other, region, altitude, operator, stale), select, follow, session trail | Live ADS-B |
| FLTS | Search by flight number (IATA→ICAO callsign), callsign, registration or ICAO24; flight card | Live ADS-B; schedule fields unavailable |
| AIRP | 3,245 airports; profile with runways, aircraft observed nearby, likely arrivals/departures, 2014 airlines | OurAirports; ADS-B; OpenFlights (historical) |
| AIRL | Most-active operators now; profile with identity, observed type mix, 2014 network, SEC financials | OpenFlights; ADS-B; SEC EDGAR |
| SPLC | Supply-chain map, four tiers, 1st/2nd-order highlighting, every edge with source + date + status | OpenAP, ADS-B, cited filings |
| ACFT | 37 OpenAP types: specs, engine options (ICAO EEDB), estimated cruise fuel burn and CO₂ per seat-km | OpenAP (LGPL-3.0) |
| FLET | Operator × type as observed in service | ADS-B; registered fleets unavailable |
| ROUT | 2014 route network per airline, hubs, longest routes, most-competed pairs | OpenFlights (historical) |
| FUEL | Jet fuel, Brent, WTI, jet crack spread; trip-fuel estimator; burn / uplift / purchases / expenditure definitions | FRED (EIA); OpenAP |
| CARG | Cargo operators observed; BTS freight ton-miles; FedEx/UPS financials | ADS-B; FRED (BTS); SEC |
| MRO | Engine installed base on observed aircraft (estimated); MRO / aftermarket company financials | ADS-B + OpenAP; SEC |
| LEAS | Lessor financials; lease-rate-factor calculator on the user's inputs | SEC; user inputs |
| RISK | Fuel-price shock vs operating income; engine single-source exposure; hub concentration | FRED, SEC, OpenAP, OpenFlights |
| ESG | Estimated CO₂ rate of observed airborne aircraft; methodology; reported data marked unavailable | OpenAP × ADS-B |
| NEWS | Headlines from Simple Flying, AeroTime, FAA (titles and links only) | RSS |
| DATA | Live feed health, reference vintages, source research matrix with licence and access status | — |

Every figure carries one label: observed, reported, estimated, historical, simulated (user scenario) or unavailable.
Nothing is filled with invented values. If the live feed fails, the globe is empty and says so.

## Live data

`app/api/air/[source]` → `lib/air/feeds.mjs`:

- `live` — 40 fixed 250 nm tiles over high-traffic regions, adsb.lol first (ODbL 1.0, no key), airplanes.live fallback
  (non-commercial, 1 req/s), plus OpenSky global states when `OPENSKY_CLIENT_ID` / `OPENSKY_CLIENT_SECRET` are set.
  De-duplicated by ICAO24; rows older than 300 s dropped. 25 s in-memory cache + `s-maxage=20` CDN cache, so all viewers
  share one upstream snapshot.
- `search?callsign=&reg=&hex=` (validated, ≤8 each), `point?lat=&lon=` (rounded to 1°), `news`.

Display policy (`public/air/ref.js`): an aircraft is drawn at its last position advanced along track and ground speed
for at most 60 s; after 120 s without an update it is frozen and greyed. Altitude is exaggerated ×15 on the globe.

## Not available without a provider

Origin/destination, schedules, gates and delays need a schedule API (Aviationstack or AeroDataBox — free tiers with
an API key; FlightAware AeroAPI / Flightradar24 — paid). Registered fleets, lease links and per-airframe engines need a
fleet database (licensed) or the FAA registry (public, US only, not yet integrated). No paid service is used without
the owner's approval. adsb.lol asks production users to get in touch — do this before wider use.

## Rebuild reference data

```
python3 tools/air/build_data.py <ourairports-data> <openflights/data> public/air/data     # airports, runways, airlines, routes
python3 tools/air/build_openap.py <openap checkout> public/air/data/aircraft.json          # aircraft, engines, fuel models
```

Tests: `npm run test:air`.
