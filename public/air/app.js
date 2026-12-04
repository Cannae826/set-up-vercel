// @ts-check
/* SIMBA AIR — Global Aviation Intelligence. Function codes follow the Terminal convention (OVRV, LIVE, FLTS …). */
import { shell } from "/commerce/shell.js";
const L = (f) => () => import(f);
export const GROUPS = [
  ["Monitor", [["", "Overview", "OVRV", L("./ovrv.js")], ["live", "Live Globe", "LIVE", L("./live.js")], ["flts", "Flight Search", "FLTS", L("./flts.js")], ["airp", "Airports", "AIRP", L("./airp.js")], ["airl", "Airlines", "AIRL", L("./airl.js")]]],
  ["Industry", [["splc", "Supply Chain", "SPLC", L("./splc.js")], ["acft", "Aircraft Types", "ACFT", L("./acft.js")], ["flet", "Fleets", "FLET", L("./flet.js")], ["rout", "Routes", "ROUT", L("./rout.js")], ["fuel", "Fuel", "FUEL", L("./fuel.js")], ["carg", "Air Cargo", "CARG", L("./carg.js")], ["mro", "Maintenance (MRO)", "MRO", L("./mro.js")], ["leas", "Leasing", "LEAS", L("./leas.js")]]],
  ["Analysis", [["risk", "Risk Scenarios", "RISK", L("./risk.js")], ["esg", "Emissions & ESG", "ESG", L("./esg.js")], ["news", "Aviation News", "NEWS", L("./news.js")], ["data", "Data Sources", "DATA", L("./data.js")]]],
];
shell({ base: "/terminal/air", title: "SIMBA AIR", groups: GROUPS, other: [["/terminal/space/satellites", "Space Explorer ↗", "SPC"], ["/terminal", "Terminal", "←"]] });
