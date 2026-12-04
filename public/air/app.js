// @ts-check
import { shell } from "/commerce/shell.js";
const L = (f) => () => import(f);
export const GROUPS = [
  ["Overview", [["", "Overview", "OV", L("./overview.js")]]],
  ["Operations", [["flights", "3D Flight Tracker", "FLT", L("./flights.js")], ["traffic", "Passenger & Cargo Traffic", "TRF", L("./traffic.js")], ["fuel", "Fuel & Procurement", "FUEL", L("./fuel.js")], ["fleet", "Fleet & Leasing", "FL", L("./fleet.js")]]],
  ["Companies", [["airlines", "Airlines", "AL", L("./airlines.js")], ["airline", "Airline profile", "AL", L("./airline.js"), "airlines"], ["airports", "Airports", "AP", L("./airports.js")], ["airport", "Airport profile", "AP", L("./airport.js"), "airports"], ["network", "Routes & Network", "NET", L("./network.js")], ["supply-chain", "Supply Chain", "SC", L("./supply.js")]]],
  ["Commercial", [["payments", "Payment Opportunities", "PAY", L("./payments.js")]]],
];
shell({ base: "/terminal/air", title: "SIMBA AIR", groups: GROUPS, other: [["/terminal/picn", "Pricing Intelligence & Contract Negotiation ↗", "PICN"], ["/terminal", "Terminal", "←"]] });
