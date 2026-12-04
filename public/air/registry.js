// @ts-check
/* SIMBA AIR company registry and supply-chain relationships — aviation only.
 * Company facts here are descriptive (name, ticker, role, tier). Financials come live from SEC EDGAR. Relationship rules:
 * every edge carries a source and a verification date; curated edges not yet checked against the cited document carry
 * verified:null and are shown as "not yet verified". No exposure percentages, contract values or volumes are stored. */
export const TIERS = {
  upstream: { label: "Upstream", color: "#3B82F6", desc: "Airframe and engine OEMs, component and materials suppliers." },
  midstream: { label: "Midstream", color: "#FB923C", desc: "Lessors, MRO, fuel supply — capital and services between OEMs and operators." },
  downstream: { label: "Downstream", color: "#22C55E", desc: "Airlines, cargo operators, airports and distribution." },
  cross: { label: "Cross-chain services", color: "#A78BFA", desc: "Services used across the chain (distribution IT, financing)." },
};
const C = (id, name, tier, kind, o = {}) => ({ id, name, tier, kind, country: "US", ...o });
export const COMPANIES = [
  C("CO-BA", "Boeing", "upstream", "Airframe OEM", { ticker: "BA" }), C("CO-AIRBUS", "Airbus", "upstream", "Airframe OEM", { country: "NL", note: "Not an SEC filer (IFRS; Euronext Paris)." }),
  C("CO-ERJ", "Embraer", "upstream", "Airframe OEM", { ticker: "ERJ", country: "BR", note: "Files Form 20-F." }), C("CO-ATR", "ATR", "upstream", "Airframe OEM", { country: "FR", note: "Airbus / Leonardo joint venture; not listed." }),
  C("CO-GE", "GE Aerospace", "upstream", "Engine OEM", { ticker: "GE" }), C("CO-RTX", "RTX (Pratt & Whitney, Collins Aerospace)", "upstream", "Engine OEM / systems", { ticker: "RTX" }),
  C("CO-SAF", "Safran", "upstream", "Engine OEM / systems", { country: "FR", note: "Not an SEC filer." }), C("CO-RR", "Rolls-Royce", "upstream", "Engine OEM", { country: "GB", note: "Not an SEC filer." }),
  C("CO-CFM", "CFM International", "upstream", "Engine joint venture", { country: "US/FR" }), C("CO-IAE", "International Aero Engines", "upstream", "Engine consortium", { country: "US" }),
  C("CO-HWM", "Howmet Aerospace", "upstream", "Engine components & structures", { ticker: "HWM" }), C("CO-TDG", "TransDigm Group", "upstream", "Components", { ticker: "TDG" }),
  C("CO-HEI", "HEICO", "midstream", "Aftermarket parts & repair", { ticker: "HEI" }), C("CO-AIR", "AAR Corp", "midstream", "MRO & parts distribution", { ticker: "AIR" }),
  C("CO-LHT", "Lufthansa Technik", "midstream", "MRO", { country: "DE", note: "Subsidiary of Deutsche Lufthansa; not separately listed." }), C("CO-STE", "ST Engineering", "midstream", "MRO", { country: "SG", note: "SGX-listed; not an SEC filer." }),
  C("CO-AER", "AerCap Holdings", "midstream", "Aircraft lessor", { ticker: "AER", country: "IE", note: "Files Form 20-F." }), C("CO-AL", "Air Lease Corporation", "midstream", "Aircraft lessor", { ticker: "AL" }),
  C("CO-WKC", "World Kinect", "midstream", "Aviation fuel supply", { ticker: "WKC" }),
  C("CO-DAL", "Delta Air Lines", "downstream", "Airline", { ticker: "DAL", icao: "DAL", iata: "DL", hq: "Atlanta, GA", alliance: "SkyTeam" }),
  C("CO-UAL", "United Airlines Holdings", "downstream", "Airline", { ticker: "UAL", icao: "UAL", iata: "UA", hq: "Chicago, IL", alliance: "Star Alliance" }),
  C("CO-AAL", "American Airlines Group", "downstream", "Airline", { ticker: "AAL", icao: "AAL", iata: "AA", hq: "Fort Worth, TX", alliance: "oneworld" }),
  C("CO-LUV", "Southwest Airlines", "downstream", "Airline", { ticker: "LUV", icao: "SWA", iata: "WN", hq: "Dallas, TX", alliance: "None" }),
  C("CO-ALK", "Alaska Air Group", "downstream", "Airline", { ticker: "ALK", icao: "ASA", iata: "AS", hq: "Seattle, WA", alliance: "oneworld" }),
  C("CO-JBLU", "JetBlue Airways", "downstream", "Airline", { ticker: "JBLU", icao: "JBU", iata: "B6", hq: "Long Island City, NY", alliance: "None" }),
  C("CO-FDX", "FedEx", "downstream", "Cargo operator / integrator", { ticker: "FDX", icao: "FDX", iata: "FX" }), C("CO-UPS", "UPS", "downstream", "Cargo operator / integrator", { ticker: "UPS", icao: "UPS", iata: "5X" }),
  C("CO-SABR", "Sabre", "cross", "Global distribution system", { ticker: "SABR" }),
];
export const SEC_AIRLINES = COMPANIES.filter((c) => c.kind === "Airline");
export const byId = (id) => COMPANIES.find((c) => c.id === id) || null;
export const byIcao = (icao) => COMPANIES.find((c) => c.icao === icao) || null;
/** Engine family prefix → engine OEM company (engine-manufacturer names themselves come from ICAO EEDB via OpenAP). */
export const ENGINE_OEM = [[/^CFM56|^LEAP/, "CO-CFM"], [/^V25/, "CO-IAE"], [/^PW1[0-9]{3}G|^PW4|^PW2|^PW1[0-9]{2}|^PW6|^JT/, "CO-RTX"], [/^GE90|^GENX|^GE9X|^CF6|^CF34|^GP7/, "CO-GE"], [/^TRENT|^RB211|^BR7/, "CO-RR"], [/^AE30/, "CO-RR"]];
export const engineOem = (name) => { const u = String(name || "").toUpperCase(); for (const [re, id] of ENGINE_OEM) if (re.test(u)) return id; return null; };
const R = (a, b, type, src, verified = null, note = "") => ({ a, b, type, src, verified, note });
/** Curated company-level edges. verified: ISO date when checked against the cited source, null = not yet verified. */
export const RELATIONSHIPS = [
  R("CO-GE", "CO-CFM", "joint venture partner", "GE Aerospace Form 10-K (CFM International described as a 50/50 joint company with Safran)"),
  R("CO-SAF", "CO-CFM", "joint venture partner", "Safran Universal Registration Document"),
  R("CO-RTX", "CO-IAE", "consortium member", "RTX Form 10-K (Pratt & Whitney interest in International Aero Engines)"),
  R("CO-AIRBUS", "CO-ATR", "joint venture partner", "Airbus annual report (ATR joint venture with Leonardo)"),
  R("CO-HWM", "CO-GE", "supplier (engine products)", "Howmet Aerospace Form 10-K (customer disclosures)", null, "Named customer relationship only; no exposure figure is shown."),
  R("CO-HWM", "CO-RTX", "supplier (engine products)", "Howmet Aerospace Form 10-K (customer disclosures)"),
];
