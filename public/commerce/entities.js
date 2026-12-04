// @ts-check
/* Shared company & counterparty registry for SIMBA AIR and Pricing Intelligence & Contract Negotiation (PICN).
 * One record per entity, standardized IDs, used by both platforms — no duplicated company lists.
 * ID scheme:  CO-<TICKER or slug> company · IND-<NAICS> industry · FAC-<IATA> facility (airport) · CT-<slug> contract
 *             PS-<slug> pricing schedule · REL-<slug> relationship · SCN-<n> negotiation scenario · CASE-<n> consulting case
 * Every record carries `src` (provenance). Facts here are public and descriptive (names, tickers, industries, roles,
 * hubs, publicly announced partnerships). Financials come live from SEC EDGAR; payment volumes are MODELED elsewhere
 * and never stored here as facts. `verified:false` marks items not yet checked against a primary document. */

/** @typedef {{id:string,name:string,kind:string,ticker?:string,cik?:number,country:string,ind:string[],roles:string[],icao?:string,iata?:string,hubs?:string[],tier?:string,note?:string,src:string,verified:boolean}} Company */
export const DATA_KINDS = { reported: "Reported (company filing / official statistic)", modeled: "Modeled estimate (assumptions shown)", actual: "Actual transaction data (none integrated)", hypothetical: "Hypothetical assumption (user-editable)" };

export const INDUSTRIES = [
  { id: "IND-481111", naics: "481111", name: "Aviation — scheduled passenger air", short: "Aviation", template: "aviation" },
  { id: "IND-445110", naics: "445110", name: "Grocery (supermarkets)", short: "Grocery", template: "retail", fred: "RSGCS" },
  { id: "IND-456110", naics: "456110", name: "Pharmacy & drug stores", short: "Pharmacy", template: "retail", fred: "RSHPCS" },
  { id: "IND-455", naics: "455", name: "General merchandise & discount retail", short: "Discount retail", template: "retail", fred: "RSGMS" },
  { id: "IND-457110", naics: "457110", name: "Fuel & convenience (gas stations with stores)", short: "Fuel & convenience", template: "fuel", fred: "RSGASS" },
  { id: "IND-721110", naics: "721110", name: "Hospitality (hotels)", short: "Hospitality", template: "retail" },
  { id: "IND-ECOM", naics: "454110 (2017)", name: "E-commerce / nonstore retail", short: "E-commerce", template: "retail", fred: "RSNSR" },
  { id: "IND-62", naics: "62", name: "Healthcare", short: "Healthcare", template: "retail" },
  { id: "IND-92", naics: "92", name: "Government (public administration)", short: "Government", template: "government" },
  { id: "IND-5222", naics: "522320", name: "Payments — networks, acquirers & processors", short: "Payments", template: null },
  { id: "IND-3364", naics: "3364", name: "Aerospace manufacturing & MRO", short: "Aerospace", template: null },
  { id: "IND-532411", naics: "532411", name: "Aircraft leasing", short: "Leasing", template: null },
  { id: "IND-324110", naics: "324110", name: "Fuel refining & aviation fuel supply", short: "Fuel supply", template: null },
];
const C = (id, name, o) => ({ id, name, country: "US", verified: false, src: "Public company information; ticker per exchange listing", ...o });
/** @type {Company[]} */
export const COMPANIES = [
  // Airlines (downstream) — SEC filers; ICAO codes per ICAO designators; hubs are publicly stated network hubs
  C("CO-DAL", "Delta Air Lines", { kind: "airline", ticker: "DAL", icao: "DAL", iata: "DL", ind: ["IND-481111"], roles: ["merchant", "airline"], tier: "downstream", hubs: ["ATL", "DTW", "MSP", "SLC", "SEA", "LAX", "JFK", "LGA", "BOS"] }),
  C("CO-UAL", "United Airlines Holdings", { kind: "airline", ticker: "UAL", icao: "UAL", iata: "UA", ind: ["IND-481111"], roles: ["merchant", "airline"], tier: "downstream", hubs: ["ORD", "DEN", "IAH", "EWR", "SFO", "IAD", "LAX"] }),
  C("CO-AAL", "American Airlines Group", { kind: "airline", ticker: "AAL", icao: "AAL", iata: "AA", ind: ["IND-481111"], roles: ["merchant", "airline"], tier: "downstream", hubs: ["DFW", "CLT", "ORD", "MIA", "PHL", "PHX", "DCA", "LAX", "JFK", "LGA"] }),
  C("CO-LUV", "Southwest Airlines", { kind: "airline", ticker: "LUV", icao: "SWA", iata: "WN", ind: ["IND-481111"], roles: ["merchant", "airline"], tier: "downstream", hubs: ["DAL", "HOU", "MDW", "BWI", "DEN", "LAS", "PHX", "OAK"], note: "Point-to-point carrier; listed cities are large operating bases rather than hubs." }),
  C("CO-ALK", "Alaska Air Group", { kind: "airline", ticker: "ALK", icao: "ASA", iata: "AS", ind: ["IND-481111"], roles: ["merchant", "airline"], tier: "downstream", hubs: ["SEA", "PDX", "ANC", "SFO", "LAX"] }),
  C("CO-JBLU", "JetBlue Airways", { kind: "airline", ticker: "JBLU", icao: "JBU", iata: "B6", ind: ["IND-481111"], roles: ["merchant", "airline"], tier: "downstream", hubs: ["JFK", "BOS", "FLL", "MCO"] }),
  // Airport operators (public bodies; airports are facilities FAC-<IATA>)
  C("CO-PANYNJ", "Port Authority of New York and New Jersey", { kind: "airport_operator", ind: ["IND-481111", "IND-92"], roles: ["merchant", "airport_operator"], tier: "downstream", note: "Operates JFK, LGA and EWR." }),
  C("CO-ATLDOA", "City of Atlanta — Department of Aviation", { kind: "airport_operator", ind: ["IND-481111", "IND-92"], roles: ["merchant", "airport_operator"], tier: "downstream" }),
  C("CO-CDA", "Chicago Department of Aviation", { kind: "airport_operator", ind: ["IND-481111", "IND-92"], roles: ["merchant", "airport_operator"], tier: "downstream" }),
  C("CO-LAWA", "Los Angeles World Airports", { kind: "airport_operator", ind: ["IND-481111", "IND-92"], roles: ["merchant", "airport_operator"], tier: "downstream" }),
  C("CO-DFWB", "DFW International Airport Board", { kind: "airport_operator", ind: ["IND-481111", "IND-92"], roles: ["merchant", "airport_operator"], tier: "downstream" }),
  C("CO-DENCC", "City and County of Denver — Department of Aviation", { kind: "airport_operator", ind: ["IND-481111", "IND-92"], roles: ["merchant", "airport_operator"], tier: "downstream" }),
  C("CO-SFOCC", "City and County of San Francisco — SFO", { kind: "airport_operator", ind: ["IND-481111", "IND-92"], roles: ["merchant", "airport_operator"], tier: "downstream" }),
  C("CO-POS", "Port of Seattle", { kind: "airport_operator", ind: ["IND-481111", "IND-92"], roles: ["merchant", "airport_operator"], tier: "downstream", note: "Operates SEA." }),
  // Upstream / midstream aviation supply chain
  C("CO-BA", "Boeing", { kind: "oem", ticker: "BA", ind: ["IND-3364"], roles: ["supplier"], tier: "upstream" }),
  C("CO-AIRBUS", "Airbus", { kind: "oem", ticker: "AIR.PA", country: "NL", ind: ["IND-3364"], roles: ["supplier"], tier: "upstream", note: "Not an SEC filer; reports under IFRS." }),
  C("CO-GE", "GE Aerospace", { kind: "engines", ticker: "GE", ind: ["IND-3364"], roles: ["supplier"], tier: "upstream" }),
  C("CO-RTX", "RTX (Pratt & Whitney, Collins Aerospace)", { kind: "engines", ticker: "RTX", ind: ["IND-3364"], roles: ["supplier"], tier: "upstream" }),
  C("CO-TDG", "TransDigm Group", { kind: "components", ticker: "TDG", ind: ["IND-3364"], roles: ["supplier"], tier: "upstream" }),
  C("CO-HEI", "HEICO", { kind: "components", ticker: "HEI", ind: ["IND-3364"], roles: ["supplier"], tier: "midstream", note: "Aftermarket parts and repair." }),
  C("CO-AER", "AerCap Holdings", { kind: "lessor", ticker: "AER", country: "IE", ind: ["IND-532411"], roles: ["supplier"], tier: "midstream", note: "Foreign private issuer — files Form 20-F with the SEC." }),
  C("CO-AL", "Air Lease Corporation", { kind: "lessor", ticker: "AL", ind: ["IND-532411"], roles: ["supplier"], tier: "midstream" }),
  C("CO-WKC", "World Kinect (aviation fuel)", { kind: "fuel", ticker: "WKC", ind: ["IND-324110"], roles: ["supplier"], tier: "midstream" }),
  C("CO-PSX", "Phillips 66", { kind: "fuel", ticker: "PSX", ind: ["IND-324110"], roles: ["supplier"], tier: "upstream" }),
  C("CO-SABR", "Sabre (global distribution system)", { kind: "distribution", ticker: "SABR", ind: ["IND-481111"], roles: ["supplier"], tier: "downstream", note: "Indirect booking channel (travel agencies)." }),
  // Payment providers
  C("CO-AXP", "American Express", { kind: "network_closed_loop", ticker: "AXP", ind: ["IND-5222"], roles: ["provider", "issuer", "acquirer"], tier: "payments", note: "Closed-loop network: issues cards and acquires merchants directly (also via third parties)." }),
  C("CO-V", "Visa", { kind: "network_open_loop", ticker: "V", ind: ["IND-5222"], roles: ["provider", "network"], tier: "payments" }),
  C("CO-MA", "Mastercard", { kind: "network_open_loop", ticker: "MA", ind: ["IND-5222"], roles: ["provider", "network"], tier: "payments" }),
  C("CO-COF", "Capital One (Discover network)", { kind: "network_closed_loop", ticker: "COF", ind: ["IND-5222"], roles: ["provider", "issuer", "network"], tier: "payments", note: "Owns the Discover network after acquiring Discover Financial (2025)." }),
  C("CO-JPM", "JPMorgan Chase (Chase Payment Solutions)", { kind: "acquirer", ticker: "JPM", ind: ["IND-5222"], roles: ["provider", "issuer", "acquirer"], tier: "payments" }),
  C("CO-FI", "Fiserv", { kind: "acquirer", ticker: "FI", ind: ["IND-5222"], roles: ["provider", "acquirer"], tier: "payments" }),
  C("CO-GPN", "Global Payments", { kind: "acquirer", ticker: "GPN", ind: ["IND-5222"], roles: ["provider", "acquirer"], tier: "payments" }),
  C("CO-PYPL", "PayPal", { kind: "wallet_psp", ticker: "PYPL", ind: ["IND-5222"], roles: ["provider"], tier: "payments" }),
  C("CO-C", "Citigroup", { kind: "issuer", ticker: "C", ind: ["IND-5222"], roles: ["issuer"], tier: "payments" }),
  C("CO-BAC", "Bank of America", { kind: "issuer", ticker: "BAC", ind: ["IND-5222"], roles: ["issuer", "acquirer"], tier: "payments" }),
  C("CO-BCS", "Barclays", { kind: "issuer", ticker: "BCS", country: "GB", ind: ["IND-5222"], roles: ["issuer"], tier: "payments" }),
  // Merchants in other industries (PICN verticals)
  C("CO-KR", "Kroger", { kind: "merchant", ticker: "KR", ind: ["IND-445110"], roles: ["merchant"] }),
  C("CO-ACI", "Albertsons Companies", { kind: "merchant", ticker: "ACI", ind: ["IND-445110"], roles: ["merchant"] }),
  C("CO-CVS", "CVS Health", { kind: "merchant", ticker: "CVS", ind: ["IND-456110", "IND-62"], roles: ["merchant"] }),
  C("CO-WMT", "Walmart", { kind: "merchant", ticker: "WMT", ind: ["IND-455", "IND-445110"], roles: ["merchant"] }),
  C("CO-TGT", "Target", { kind: "merchant", ticker: "TGT", ind: ["IND-455"], roles: ["merchant"] }),
  C("CO-DG", "Dollar General", { kind: "merchant", ticker: "DG", ind: ["IND-455"], roles: ["merchant"] }),
  C("CO-COST", "Costco Wholesale", { kind: "merchant", ticker: "COST", ind: ["IND-455", "IND-445110"], roles: ["merchant"] }),
  C("CO-CASY", "Casey's General Stores", { kind: "merchant", ticker: "CASY", ind: ["IND-457110"], roles: ["merchant"] }),
  C("CO-MUSA", "Murphy USA", { kind: "merchant", ticker: "MUSA", ind: ["IND-457110"], roles: ["merchant"] }),
  C("CO-MAR", "Marriott International", { kind: "merchant", ticker: "MAR", ind: ["IND-721110"], roles: ["merchant"] }),
  C("CO-HLT", "Hilton Worldwide", { kind: "merchant", ticker: "HLT", ind: ["IND-721110"], roles: ["merchant"] }),
  C("CO-AMZN", "Amazon", { kind: "merchant", ticker: "AMZN", ind: ["IND-ECOM"], roles: ["merchant"] }),
  C("CO-HCA", "HCA Healthcare", { kind: "merchant", ticker: "HCA", ind: ["IND-62"], roles: ["merchant"] }),
  C("CO-NYSOGS", "New York State Office of General Services", { kind: "government", ind: ["IND-92"], roles: ["merchant", "buyer"], note: "Contracting agency for statewide card acceptance (Authorized Users accept cards under the contract).", src: "NYS OGS award NEG-23234 notices (public)" }),
];
/** Airports used as named facilities (coordinates and names come from OurAirports at runtime). */
export const FACILITIES = [["JFK", "CO-PANYNJ"], ["LGA", "CO-PANYNJ"], ["EWR", "CO-PANYNJ"], ["ATL", "CO-ATLDOA"], ["ORD", "CO-CDA"], ["MDW", "CO-CDA"], ["LAX", "CO-LAWA"], ["DFW", "CO-DFWB"], ["DEN", "CO-DENCC"], ["SFO", "CO-SFOCC"], ["SEA", "CO-POS"]].map(([iata, op]) => ({ id: `FAC-${iata}`, iata, operator: op, kind: "airport", src: "Operator per airport authority public information", verified: false }));
/** Relationships. Only publicly announced, category-level facts; no contract terms. */
export const RELATIONSHIPS = [
  { id: "REL-DAL-AXP", type: "cobrand_card", a: "CO-DAL", b: "CO-AXP", label: "Delta SkyMiles co-brand cards issued by American Express", src: "Delta Air Lines Form 10-K (loyalty program disclosures)", verified: false },
  { id: "REL-UAL-JPM", type: "cobrand_card", a: "CO-UAL", b: "CO-JPM", label: "United MileagePlus co-brand cards issued by Chase", src: "United Airlines Holdings Form 10-K", verified: false },
  { id: "REL-AAL-C", type: "cobrand_card", a: "CO-AAL", b: "CO-C", label: "AAdvantage co-brand cards issued by Citi (American announced Citi as its exclusive issuer going forward)", src: "American Airlines Group Form 10-K / company announcement", verified: false },
  { id: "REL-AAL-BCS", type: "cobrand_card", a: "CO-AAL", b: "CO-BCS", label: "AAdvantage co-brand cards historically also issued by Barclays (transition to Citi announced)", src: "American Airlines Group Form 10-K / company announcement", verified: false },
  { id: "REL-LUV-JPM", type: "cobrand_card", a: "CO-LUV", b: "CO-JPM", label: "Rapid Rewards co-brand cards issued by Chase", src: "Southwest Airlines Form 10-K", verified: false },
  { id: "REL-ALK-BAC", type: "cobrand_card", a: "CO-ALK", b: "CO-BAC", label: "Alaska Airlines loyalty co-brand cards issued by Bank of America", src: "Alaska Air Group Form 10-K", verified: false },
  { id: "REL-JBLU-BCS", type: "cobrand_card", a: "CO-JBLU", b: "CO-BCS", label: "TrueBlue co-brand cards issued by Barclays", src: "JetBlue Airways Form 10-K", verified: false },
  { id: "REL-NYS-AXP", type: "merchant_acceptance", a: "CO-NYSOGS", b: "CO-AXP", label: "Statewide American Express Card Acceptance agreement, contract PS69501 (2021–2026)", src: "NYS OGS award NEG-23234", verified: true, contract: "CT-NYS-AXP-PS69501" },
];
export const SUPPLY_TIERS = [
  ["upstream", "Upstream — aircraft, engines, components, refining", "Manufacturers and refiners whose costs flow into airline capex, maintenance and fuel."],
  ["midstream", "Midstream — leasing, MRO, fuel supply & logistics", "Capital and services between OEMs and operators."],
  ["downstream", "Downstream — airlines, airports, distribution", "Carriers, airport operators and booking channels that face the traveller."],
  ["payments", "Payments — networks, issuers, acquirers", "Card networks, acquirers and co-brand issuers that move ticket, ancillary and procurement spend."],
];

export const byId = (id) => COMPANIES.find((c) => c.id === id) || INDUSTRIES.find((i) => i.id === id) || FACILITIES.find((f) => f.id === id) || RELATIONSHIPS.find((r) => r.id === id) || null;
export const byTicker = (t) => COMPANIES.find((c) => c.ticker === String(t).toUpperCase()) || null;
export const byIcao = (icao) => COMPANIES.find((c) => c.icao === icao) || null;
export const companiesIn = (indId) => COMPANIES.filter((c) => c.ind.includes(indId));
export const relationsOf = (id) => RELATIONSHIPS.filter((r) => r.a === id || r.b === id);
export const isAviation = (c) => !!c && (c.ind || []).includes("IND-481111");
export const industryOf = (c) => INDUSTRIES.find((i) => i.id === c?.ind?.[0]) || null;
/** Registry integrity: unique IDs, references resolve, prefixes match their entity type. */
export function validate() {
  const errs = [], ids = new Set();
  for (const x of [...COMPANIES, ...INDUSTRIES, ...FACILITIES, ...RELATIONSHIPS]) { if (ids.has(x.id)) errs.push(`duplicate ${x.id}`); ids.add(x.id); }
  for (const c of COMPANIES) { if (!c.id.startsWith("CO-")) errs.push(`bad id ${c.id}`); for (const i of c.ind) if (!INDUSTRIES.some((x) => x.id === i)) errs.push(`${c.id}: unknown industry ${i}`); if (!c.src) errs.push(`${c.id}: no provenance`); }
  for (const f of FACILITIES) if (!COMPANIES.some((c) => c.id === f.operator)) errs.push(`${f.id}: unknown operator`);
  for (const r of RELATIONSHIPS) for (const k of ["a", "b"]) if (!COMPANIES.some((c) => c.id === r[k])) errs.push(`${r.id}: unknown ${k}`);
  return errs;
}
