// @ts-check
/* SIMBA AIR reference logic (pure, unit-tested): aircraft classification, ICAO address → registration country,
 * regions, airline code conversion, and an OpenAP-based fuel-flow estimate. */

/** ICAO type designator → manufacturer (prefix rules for common commercial types). */
const MFR = [[/^A3[0-9][0-9N]|^A2[0-9][0-9N]|^A1[0-9]N|^A3XX|^A400|^A30B|^A124/, "Airbus"], [/^BCS[13]/, "Airbus (A220)"], [/^B7[0-9]|^B3[0-9X]M|^B[0-9]{2}[A-Z]?$|^B77|^B78|^B74|^B75|^B76|^B73/, "Boeing"], [/^E1[0-9]{2}|^E[0-9]{3}|^E[0-9]{2}[A-Z]|^E2[0-9]{2}|^E75/, "Embraer"], [/^AT[0-9][0-9]/, "ATR"], [/^C919|^ARJ|^C909/, "COMAC"], [/^CRJ|^CL[0-9]|^GL[0-9X]|^BD/, "Bombardier"], [/^DH8/, "De Havilland Canada"], [/^SU95/, "Sukhoi"], [/^MD[0-9]|^DC[0-9]/, "McDonnell Douglas"], [/^GLF|^G[0-9]{3}/, "Gulfstream"], [/^C[0-9]{2,3}[A-Z]?$|^C25|^C56|^C68|^C750/, "Cessna/Textron"], [/^PC[0-9]/, "Pilatus"], [/^IL|^AN|^TU/, "Ilyushin/Antonov/Tupolev"]];
export function manufacturer(type) { const t = String(type || "").toUpperCase(); if (!t) return "Unknown"; for (const [re, m] of MFR) if (re.test(t)) return m; return "Other"; }
/** Dedicated cargo operators by ICAO airline designator (passenger airlines' belly cargo is not counted here). */
export const CARGO = { FDX: "FedEx Express", UPS: "UPS Airlines", GTI: "Atlas Air", CLX: "Cargolux", CKS: "Kalitta Air", GEC: "Lufthansa Cargo", BOX: "AeroLogic", ABX: "ABX Air", ATN: "Air Transport International", NCA: "Nippon Cargo Airlines", CKK: "China Cargo Airlines", CAO: "Air China Cargo", DHK: "DHL Air UK", BCS: "European Air Transport (DHL)", CSS: "SF Airlines", ABW: "AirBridgeCargo", MPH: "Martinair Cargo", AJT: "Amerijet", WGN: "Western Global", SOO: "Southern Air", PAC: "Polar Air Cargo", QAC: "Qatar Airways Cargo"};
/** Airline-style callsign: 3-letter ICAO designator + flight number. */
export const opIcao = (cs) => { const m = /^([A-Z]{3})(\d[0-9A-Z]{0,4})$/.exec(String(cs || "").trim().toUpperCase()); return m ? m[1] : null; };
/** passenger | cargo | other (GA, military, unidentified). Cargo = known dedicated cargo operator; passenger = other airline-style callsign on an airliner category. */
export function serviceClass(cs, cat) { const op = opIcao(cs); if (op && CARGO[op]) return "cargo"; if (op && (!cat || /^A[2-5]$/.test(cat))) return "passenger"; return "other"; }
/** ICAO 24-bit address blocks (ICAO Annex 10 Vol. III allocation) for major states — inferred registration country. */
const BLOCKS = [[0x06a000, 0x06afff, "Qatar"], [0x0d0000, 0x0d7fff, "Mexico"], [0x140000, 0x1bffff, "Russia"], [0x300000, 0x33ffff, "Italy"], [0x340000, 0x37ffff, "Spain"], [0x380000, 0x3bffff, "France"], [0x3c0000, 0x3fffff, "Germany"], [0x400000, 0x43ffff, "United Kingdom"], [0x440000, 0x447fff, "Austria"], [0x448000, 0x44ffff, "Belgium"], [0x458000, 0x45ffff, "Denmark"], [0x460000, 0x467fff, "Finland"], [0x468000, 0x46ffff, "Greece"], [0x478000, 0x47ffff, "Norway"], [0x480000, 0x487fff, "Netherlands"], [0x488000, 0x48ffff, "Poland"], [0x490000, 0x497fff, "Portugal"], [0x4a8000, 0x4affff, "Sweden"], [0x4b0000, 0x4b7fff, "Switzerland"], [0x4b8000, 0x4bffff, "Turkey"], [0x4ca000, 0x4cafff, "Ireland"], [0x710000, 0x717fff, "Saudi Arabia"], [0x718000, 0x71ffff, "South Korea"], [0x738000, 0x73ffff, "Israel"], [0x750000, 0x757fff, "Malaysia"], [0x768000, 0x76bfff, "Singapore"], [0x780000, 0x7bffff, "China"], [0x7c0000, 0x7fffff, "Australia"], [0x800000, 0x83ffff, "India"], [0x840000, 0x87ffff, "Japan"], [0x880000, 0x887fff, "Thailand"], [0x896000, 0x896fff, "United Arab Emirates"], [0x8a0000, 0x8a7fff, "Indonesia"], [0xa00000, 0xafffff, "United States"], [0xc00000, 0xc3ffff, "Canada"], [0xc80000, 0xc87fff, "New Zealand"], [0xe00000, 0xe3ffff, "Argentina"], [0xe40000, 0xe7ffff, "Brazil"], [0xe80000, 0xe80fff, "Chile"], [0x008000, 0x00ffff, "South Africa"], [0x010000, 0x017fff, "Egypt"]];
export function hexCountry(hex) { const n = parseInt(String(hex || ""), 16); if (!Number.isFinite(n)) return null; for (const [a, b, c] of BLOCKS) if (n >= a && n <= b) return c; return null; }
/** Regions used for distribution and filters (bounding boxes). */
export const REGIONS = { "North America": [12, -170, 72, -50], "South America": [-56, -92, 12, -30], Europe: [35, -25, 72, 45], "Middle East": [12, 34, 42, 63], Africa: [-36, -20, 35, 52], Asia: [-11, 63, 55, 150], Oceania: [-50, 110, -11, 180] };
export function regionOf(lat, lon) { for (const [k, [la0, lo0, la1, lo1]] of Object.entries(REGIONS)) if (lat >= la0 && lat <= la1 && lon >= lo0 && lon <= lo1) return k; return "Other / oceanic"; }
/** IATA flight number → candidate ICAO callsigns using the airline table (e.g. UA1 → UAL1, CX831 → CPA831). */
export function callsignCandidates(q, airlinesByIcao) {
  const s = String(q || "").toUpperCase().replace(/\s+/g, ""), out = new Set([s]); const m = /^([A-Z0-9]{2})(\d{1,4}[A-Z]?)$/.exec(s);
  if (m) for (const [icao, v] of Object.entries(airlinesByIcao || {})) if (v[0] === m[1]) out.add(icao + m[2].replace(/^0+(?=\d)/, ""));
  return [...out].filter((x) => /^[A-Z0-9]{2,8}$/.test(x)).slice(0, 8);
}
/** Classify a free-text query. */
export function classify(q) { const s = String(q || "").trim().toUpperCase(); if (/^[0-9A-F]{6}$/.test(s) && /[0-9]/.test(s)) return "hex"; if (/^(N[0-9][0-9A-Z]{0,4}|[A-Z0-9]{1,2}-[A-Z0-9]{2,5})$/.test(s)) return "reg"; if (/^[A-Z]{3,4}$/.test(s)) return "airport"; if (/^[A-Z0-9]{2,3}\d{1,4}[A-Z]?$/.test(s)) return "flight"; return "text"; }

/* ---------- fuel flow (port of OpenAP FuelFlow.enroute with clean drag, wave drag off — OpenAP's default) ---------- */
const G0 = 9.80665, R = 287.05287, T0 = 288.15, P0 = 101325, BETA = -0.0065, KTS = 0.514444, FT = 0.3048;
/** ISA density (kg/m³) for altitude in metres (troposphere + lower stratosphere). */
export function density(h) { const T = Math.max(T0 + BETA * h, 216.65), P = h <= 11000 ? P0 * (T / T0) ** (-G0 / (BETA * R)) : 22632.06 * Math.exp((-G0 / (R * 216.65)) * (h - 11000)); return P / (R * T); }
/** Resolve a type designator in the OpenAP set (directly or via OpenAP synonyms). */
export function resolveType(db, t) { const u = String(t || "").toUpperCase(); if (db.types[u]) return u; const s = db.synonyms[u]; return s && db.types[s] ? s : null; }
export function engineOf(db, name) { const u = String(name || "").toUpperCase(); return db.engines[u] || db.engines[Object.keys(db.engines).find((k) => k.startsWith(u)) || ""] || null; }
/** Estimated fuel flow (kg/s) at a flight state. Mass defaults to OEW + 60% of (MTOW − OEW) — an assumption. */
export function fuelFlow(db, type, tasKt, altFt, vsFpm = 0, massKg = null) {
  const code = resolveType(db, type); if (!code) return null; const a = db.types[code]; if (!a.drag || !a.wing?.area || !a.engine?.number) return null;
  const eng = engineOf(db, a.engine.default); if (!eng?.max_thrust) return null;
  const mass = massKg ?? a.oew + 0.6 * (a.mtow - a.oew), v = Math.max(1, tasKt) * KTS, h = Math.max(0, altFt) * FT, rho = density(h), qS = Math.max(1e-3, 0.5 * rho * v * v * a.wing.area);
  const gamma = Math.atan2(vsFpm * FT / 60, v), cl = (mass * G0 * Math.cos(gamma)) / qS, D = (a.drag.cd0 + a.drag.k * cl * cl) * qS, T = D + mass * G0 * Math.sin(gamma);
  let ratio = (T / a.engine.number) / eng.max_thrust;
  ratio = (Math.log(1 + Math.exp(50 * (ratio - 0.03))) - Math.log(1 + Math.exp(45 * (ratio - 1.2)))) / Math.log(1 + Math.exp(50)) + 0.03;
  let c, scale = 1; if (a.fuel) { c = a.fuel; if (c.engine !== a.engine.default) { const ref = engineOf(db, c.engine); scale = ref?.ff_to ? eng.ff_to / ref.ff_to : 1; } } else { c = db.defaultFuel; scale = eng.ff_to; }
  const ff = scale * (c.c1 - Math.exp(-c.c2 * (ratio * Math.exp(c.c3 * ratio) - Math.log(c.c1) / c.c2)));
  return { kgPerS: ff * a.engine.number, code, mass, thrustN: T, engine: a.engine.default, model: a.fuel ? "OpenAP aircraft fuel model" : "OpenAP default fuel model scaled by engine take-off fuel flow" };
}
/** CO₂ per kg of jet fuel (ICAO CORSIA default for Jet-A/Jet A-1). */
export const CO2_PER_KG_FUEL = 3.16;

/* ---------- geodesy & display policy (pure) ---------- */
export const EXTRAP_CAP_S = 60;   // never dead-reckon more than 60 s past the last observed position
export const STALE_S = 120;       // positions older than this are drawn dimmed and frozen
const KT = 0.514444, RE_M = 6371008.8, DEG = Math.PI / 180;
/** Great-circle destination from (lat, lon) along bearing for distance metres. */
export function dest(lat, lon, brg, m) { const d = m / RE_M, p1 = lat * DEG, l1 = lon * DEG, b = brg * DEG; const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b)); const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2)); return [p2 / DEG, ((l2 / DEG + 540) % 360) - 180]; }
export function gcKm(a, b, c, d) { const p1 = a * DEG, p2 = c * DEG, dp = (c - a) * DEG, dl = (d - b) * DEG; const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2; return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h))); }
/** Displayed position at wall time nowS: last observation advanced along track at ground speed, capped; stale → frozen. */
export function displayPos(a, nowS) {
  const age = nowS - a.ts, stale = age > STALE_S;
  if (stale || a.ground || !a.gs || a.track == null || age <= 0) return { lat: a.lat, lon: a.lon, age, stale, extrap: 0 };
  const dt = Math.min(age, EXTRAP_CAP_S), [lat, lon] = dest(a.lat, a.lon, a.track, a.gs * KT * dt);
  return { lat, lon, age, stale, extrap: dt };
}

