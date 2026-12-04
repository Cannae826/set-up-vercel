// @ts-check
/* Transaction economics engine: converts industry operating data into ESTIMATED card payment volumes.
 * Inputs are either REPORTED (company filings, official statistics) or HYPOTHETICAL (user assumptions, defaults shown).
 * Outputs are always MODELED. No actual transaction data is integrated. Each template returns a ledger of lines with
 * their kind so the UI can show reported vs modeled vs hypothetical side by side. */

/** Aviation defaults — hypothetical, editable, not sourced. */
export const AVIATION_DEFAULTS = {
  passengerShare: { v: 0.9, label: "Passenger revenue share of total revenue (if passenger revenue not reported)" },
  ancillaryShare: { v: 0.12, label: "Ancillary (bags, seats, change fees) as share of passenger revenue" },
  directShare: { v: 0.6, label: "Direct channel share (airline web/app)" }, agencyShare: { v: 0.35, label: "Agency / GDS channel share" }, airportShare: { v: 0.05, label: "Airport & call-centre share" },
  cardDirect: { v: 0.9, label: "Card penetration — direct" }, cardAgency: { v: 0.6, label: "Card penetration — agency (card sales settled to the airline as merchant)" }, cardAirport: { v: 0.85, label: "Card penetration — airport / call centre" },
  cardAncillary: { v: 0.95, label: "Card penetration — ancillary" }, intlShare: { v: 0.3, label: "Share of card volume on foreign-issued cards (cross-border)" },
  corporateShare: { v: 0.2, label: "Share of card volume on corporate / commercial cards" }, avgTicket: { v: 450, label: "Average card transaction size (currency)" },
  procurementBase: { v: 0, label: "Annual procurement spend in scope (fuel, MRO, catering…), currency" }, procurementCardShare: { v: 0.03, label: "Share of procurement payable by commercial card" },
};
export const RETAIL_DEFAULTS = { cardShare: { v: 0.75, label: "Share of sales paid by card" }, debitShare: { v: 0.45, label: "Debit share of card volume" }, ecomShare: { v: 0.15, label: "Card-not-present share" }, intlShare: { v: 0.02, label: "Cross-border share" }, avgTicket: { v: 45, label: "Average card transaction size" } };
export const FUEL_DEFAULTS = { fuelShare: { v: 0.7, label: "Fuel share of revenue" }, cardFuel: { v: 0.85, label: "Card penetration — fuel" }, cardStore: { v: 0.65, label: "Card penetration — in-store" }, fleetShare: { v: 0.1, label: "Fleet card share of fuel card volume" }, debitShare: { v: 0.5, label: "Debit share of card volume" }, avgTicket: { v: 38, label: "Average card transaction size" } };
export const GOV_DEFAULTS = { collections: { v: 0, label: "Annual payments collected from the public (currency)" }, cardShare: { v: 0.3, label: "Share collected by card" }, avgTicket: { v: 120, label: "Average card payment" } };
export const DEFAULTS = { aviation: AVIATION_DEFAULTS, retail: RETAIL_DEFAULTS, fuel: FUEL_DEFAULTS, government: GOV_DEFAULTS };
export const vals = (d) => Object.fromEntries(Object.entries(d).map(([k, x]) => [k, x.v]));

/** Aviation: revenue (reported) → passenger + ancillary sales by channel → card volume; plus B2B procurement card spend. */
export function aviation(rep, a) {
  const L = [], add = (k, label, v, kind) => { L.push({ k, label, v, kind }); return v; };
  const rev = add("revenue", "Total operating revenue", rep.revenue ?? 0, "reported");
  const pax = rep.passengerRevenue != null ? add("pax", "Passenger revenue", rep.passengerRevenue, "reported") : add("pax", "Passenger revenue (revenue × passenger share)", rev * a.passengerShare, "modeled");
  const anc = add("anc", "Ancillary revenue (passenger revenue × ancillary share)", pax * a.ancillaryShare, "modeled");
  const mix = a.directShare + a.agencyShare + a.airportShare || 1;
  const ticket = add("ticketCard", "Ticket card volume (by channel)", pax * (a.directShare * a.cardDirect + a.agencyShare * a.cardAgency + a.airportShare * a.cardAirport) / mix, "modeled");
  const ancCard = add("ancCard", "Ancillary card volume", anc * a.cardAncillary, "modeled");
  const consumer = ticket + ancCard;
  const b2b = add("b2b", "Procurement payable by commercial card", (a.procurementBase || 0) * a.procurementCardShare, "modeled");
  const total = add("total", "Estimated card payment volume (acceptance)", consumer, "modeled");
  add("intl", "…of which cross-border", consumer * a.intlShare, "modeled"); add("corp", "…of which corporate / commercial", consumer * a.corporateShare, "modeled");
  add("txns", "Estimated card transactions", consumer / Math.max(1, a.avgTicket), "modeled");
  return { lines: L, total, b2b, txns: consumer / Math.max(1, a.avgTicket), crossBorderShare: a.intlShare };
}
export function retail(rep, a) {
  const L = [], add = (k, label, v, kind) => { L.push({ k, label, v, kind }); return v; };
  const rev = add("revenue", "Revenue / sales", rep.revenue ?? 0, rep.revenueKind || "reported");
  const card = add("total", "Estimated card payment volume", rev * a.cardShare, "modeled");
  add("debit", "…of which debit", card * a.debitShare, "modeled"); add("cnp", "…of which card-not-present", card * a.ecomShare, "modeled"); add("intl", "…of which cross-border", card * a.intlShare, "modeled");
  add("txns", "Estimated card transactions", card / Math.max(1, a.avgTicket), "modeled");
  return { lines: L, total: card, b2b: 0, txns: card / Math.max(1, a.avgTicket), crossBorderShare: a.intlShare };
}
export function fuel(rep, a) {
  const L = [], add = (k, label, v, kind) => { L.push({ k, label, v, kind }); return v; };
  const rev = add("revenue", "Revenue", rep.revenue ?? 0, "reported"), f = rev * a.fuelShare, s = rev - f;
  const cf = add("fuelCard", "Fuel card volume", f * a.cardFuel, "modeled"), cs = add("storeCard", "In-store card volume", s * a.cardStore, "modeled");
  const total = add("total", "Estimated card payment volume", cf + cs, "modeled"); add("fleet", "…of which fleet cards", cf * a.fleetShare, "modeled"); add("debit", "…of which debit", total * a.debitShare, "modeled");
  add("txns", "Estimated card transactions", total / Math.max(1, a.avgTicket), "modeled");
  return { lines: L, total, b2b: 0, txns: total / Math.max(1, a.avgTicket), crossBorderShare: 0 };
}
export function government(rep, a) {
  const L = [], add = (k, label, v, kind) => { L.push({ k, label, v, kind }); return v; };
  const c = add("collections", "Payments collected from the public", rep.revenue ?? a.collections, rep.revenue != null ? "reported" : "hypothetical");
  const total = add("total", "Estimated card payment volume", c * a.cardShare, "modeled"); add("txns", "Estimated card transactions", total / Math.max(1, a.avgTicket), "modeled");
  return { lines: L, total, b2b: 0, txns: total / Math.max(1, a.avgTicket), crossBorderShare: 0 };
}
export const TEMPLATES = { aviation, retail, fuel, government };
/** Low / base / high: scale every penetration-type assumption (keys starting with card / ending with Share except mix) by ±spread. */
export function range(template, rep, a, spread = 0.15) {
  const f = TEMPLATES[template], scale = (k) => /^card|cardShare|procurementCardShare/.test(k);
  const run = (m) => f(rep, Object.fromEntries(Object.entries(a).map(([k, v]) => [k, scale(k) ? Math.min(1, v * m) : v])));
  return { low: run(1 - spread), base: run(1), high: run(1 + spread) };
}
