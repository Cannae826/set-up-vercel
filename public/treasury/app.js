// @ts-check
/* SIMBA Treasury — US Treasury market, auctions, debt and liquidity. Function codes follow the Terminal convention. */
import { shell } from "/commerce/shell.js";
const L = (f) => () => import(f);
export const GROUPS = [
  ["Market", [["", "Overview", "OVRV", L("./ovrv.js")], ["curve", "Yield Curve & Spreads", "CURV", L("./curve.js")], ["real", "Real Yields & Inflation", "REAL", L("./real.js")]]],
  ["Supply", [["auctions", "Auctions", "AUCT", L("./auctions.js")], ["debt", "Debt & Fiscal", "DEBT", L("./debt.js")]]],
  ["Liquidity", [["liquidity", "TGA, RRP & Fed", "LIQ", L("./liquidity.js")]]],
  ["Tools", [["calc", "Bond Calculator", "CALC", L("./calc.js")], ["rv", "Carry & Roll-down", "RV", L("./rv.js")], ["data", "Data Sources", "DATA", L("./sources.js")]]],
];
shell({ base: "/terminal/treasury", title: "Treasury", groups: GROUPS, other: [["/terminal", "Terminal", "←"]] });
