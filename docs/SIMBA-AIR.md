# SIMBA AIR — Aviation & Supply Chain Intelligence

Route `/terminal/air` (members only, `noindex`, its own group in the Terminal sidebar). Pricing Intelligence & Contract
Negotiation was removed at the owner's request (Dec 2026); SIMBA AIR stands alone.

| Workspace | What it shows | Data |
|---|---|---|
| Overview | Airline revenue / operating margin / net income, hubs, co-brand issuers; jet fuel, load factor, airline-fare CPI | SEC EDGAR; FRED |
| 3D Flight Tracker | Aircraft on a 3D globe, filter by airline, click → airline | OpenSky Network (live); labelled simulation on 2014 routes if unreachable |
| Passenger & Cargo Traffic | Revenue passenger-miles, load factor, airline-fare CPI | FRED (BTS, BLS) |
| Fuel & Procurement | Gulf Coast jet fuel price; fuel cost sensitivity (gallons from the 10-K) | FRED (EIA) |
| Fleet & Leasing | OEMs, engine makers and lessors with SEC revenue | SEC EDGAR |
| Airlines / Airline profile | 5-year financials as first filed (restatements flagged), hubs, route map, top airports, relationships | SEC EDGAR, OpenFlights |
| Airports / Airport profile | 3,245 airports with scheduled service, operator, airlines serving, concession/parking card-volume model | OurAirports, OpenFlights |
| Routes & Network | Route map, international share, airport exposure | OpenFlights (June 2014 snapshot — historical) |
| Supply Chain | Upstream → midstream → downstream → payments tiers; documented relationships (co-brand issuers) | Shared registry |
| Payment Opportunities | Reported revenue → modeled ticket, ancillary and procurement card volume with low/base/high | SEC revenue + labelled assumptions |

Shared code in `public/commerce/`: `entities.js` (company/industry/facility/relationship registry with standardized IDs
and provenance), `txecon.js` (aviation payment model; every line tagged reported / modeled / assumption), `data.js`
(loaders; FRED falls back to a labelled BETA dummy series, SEC is never simulated), `shell.js` (sidebar + router).
Server proxy: `app/api/commerce/[source]` → `lib/commerce/sources.mjs` (FRED allowlist, OpenSky; no keys).

Reference data rebuild: `python3 tools/air/build_data.py <ourairports-data> <openflights/data> public/air/data`.

Next public datasets: BTS T-100 (passengers and cargo by carrier and airport), FAA aircraft registry (fleets, lessors),
10-K text tables (fuel gallons, passengers, fleet counts).

Tests: `npm run test:air`.
