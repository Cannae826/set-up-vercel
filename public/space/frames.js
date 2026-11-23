// @ts-check
/* Space: time, reference-frame and element-set utilities. Pure functions, unit-tested (tests/space.test.mjs).
 * Units: km and km/s for orbital state, radians internally, degrees only at the UI boundary.
 * Frames: SGP4 (satellite.js) outputs TEME. TEME → Earth-fixed uses a GMST rotation about Z
 * (polar motion neglected, the standard SGP4 practice). Each position is rotated exactly once. */
export const DEG = Math.PI / 180;
export const WGS84 = { a: 6378.137, f: 1 / 298.257223563 };
const E2 = WGS84.f * (2 - WGS84.f);
export const MU = 398600.4418; // km³/s²

export const julian = (ms) => ms / 86400000 + 2440587.5;
/** Greenwich mean sidereal time (IAU-82, as in Vallado / satellite.js gstime), radians in [0, 2π). */
export function gmst(ms) {
  const t = (julian(ms) - 2451545.0) / 36525;
  let s = -6.2e-6 * t * t * t + 0.093104 * t * t + (876600 * 3600 + 8640184.812866) * t + 67310.54841;
  let r = ((s * DEG) / 240) % (2 * Math.PI);
  return r < 0 ? r + 2 * Math.PI : r;
}
/** TEME (or any Earth-centred inertial-like frame) → Earth-fixed, rotating by θ = GMST. */
export function temeToEcf(p, theta) {
  const c = Math.cos(theta), s = Math.sin(theta);
  return { x: c * p.x + s * p.y, y: -s * p.x + c * p.y, z: p.z };
}
/** Earth-fixed km → geodetic {lat, lon (rad), alt (km)} on WGS-84. */
export function ecfToGeodetic(p) {
  const { a } = WGS84, lon = Math.atan2(p.y, p.x), r = Math.hypot(p.x, p.y);
  let lat = Math.atan2(p.z, r * (1 - E2)), n = a;
  for (let i = 0; i < 6; i++) { const s = Math.sin(lat); n = a / Math.sqrt(1 - E2 * s * s); lat = Math.atan2(p.z + E2 * n * s, r); }
  const s = Math.sin(lat), c = Math.cos(lat);
  n = a / Math.sqrt(1 - E2 * s * s);
  return { lat, lon, alt: r * c + (p.z + E2 * n * s) * s - n };
}
export function geodeticToEcf(lat, lon, alt) {
  const s = Math.sin(lat), n = WGS84.a / Math.sqrt(1 - E2 * s * s);
  return { x: (n + alt) * Math.cos(lat) * Math.cos(lon), y: (n + alt) * Math.cos(lat) * Math.sin(lon), z: (n * (1 - E2) + alt) * s };
}
export const norm = (v) => Math.hypot(v.x, v.y, v.z);
/** Orbital period (minutes) from mean motion (rev/day). */
export const periodMin = (n) => 1440 / n;

/* ---------- element sets ---------- */
/** CelesTrak OMM fields carried by our API, in this order. */
export const FIELDS = ["name", "norad", "intl", "epoch", "n", "e", "i", "raan", "argp", "ma", "bstar", "ndot", "nddot", "elset", "rev", "cls"];
export const rowToRec = (r) => Object.fromEntries(FIELDS.map((k, j) => [k, r[j]]));
/** Epoch string "YYYY-MM-DDTHH:MM:SS.ffffff" (UTC) → ms since 1970 (sub-ms kept as fraction). */
export function epochMs(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(s); if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) + Number(m[6]) * 1000;
}
export function checksum(line) { let s = 0; for (const ch of line.slice(0, 68)) { if (ch >= "0" && ch <= "9") s += +ch; else if (ch === "-") s += 1; } return s % 10; }
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // Alpha-5: I and O omitted
function satnum(id) { if (id <= 99999) return String(id).padStart(5, "0"); const h = Math.floor(id / 10000); return ALPHA[h - 10] + String(id % 10000).padStart(4, "0"); }
/** TLE "assumed decimal point" exponent field, e.g. 5.9442e-5 → " 59442-4". */
export function expField(v) {
  if (!v) return " 00000-0";
  let e = Math.floor(Math.log10(Math.abs(v))) + 1, m = Math.round((Math.abs(v) / 10 ** e) * 1e5);
  if (m >= 100000) { m = 10000; e++; }
  return `${v < 0 ? "-" : " "}${String(m).padStart(5, "0")}${e < 0 ? "-" : "+"}${Math.abs(e)}`;
}
const f = (v, w, d) => v.toFixed(d).padStart(w, " ");
/** OMM (CelesTrak GP JSON fields) → TLE lines, so any satellite.js version can initialise SGP4. */
export function ommToTle(r) {
  const ms = epochMs(r.epoch), d = new Date(ms), y = d.getUTCFullYear();
  const doy = (ms - Date.UTC(y, 0, 1)) / 86400000 + 1;
  const intl = (r.intl || "").replace(/^\d{2}(\d{2})-(\d{3})(\w*)$/, "$1$2$3").padEnd(8, " ").slice(0, 8);
  const nd = `${r.ndot < 0 ? "-" : " "}${Math.abs(r.ndot).toFixed(8).slice(1)}`;
  let l1 = `1 ${satnum(r.norad)}${r.cls || "U"} ${intl} ${String(y % 100).padStart(2, "0")}${doy.toFixed(8).padStart(12, "0")} ${nd} ${expField(r.nddot)} ${expField(r.bstar)} 0 ${String((r.elset ?? 999) % 10000).padStart(4, " ")}`;
  let l2 = `2 ${satnum(r.norad)} ${f(r.i, 8, 4)} ${f(r.raan, 8, 4)} ${r.e.toFixed(7).slice(2)} ${f(r.argp, 8, 4)} ${f(r.ma, 8, 4)} ${f(r.n, 11, 8)}${String((r.rev ?? 0) % 100000).padStart(5, " ")}`;
  return [l1 + checksum(l1), l2 + checksum(l2)];
}
/** Minimal TLE → OMM-like parser (used in tests to round-trip ommToTle). */
export function parseTle(name, l1, l2) {
  const ex = (s) => { const m = s.trim(); if (!m || /^[+-]?0+[+-]0$/.test(m)) return 0; const sign = m[0] === "-" ? -1 : 1, b = m.replace(/^[+-]/, ""); return sign * Number(`0.${b.slice(0, 5)}e${b.slice(5)}`); };
  const yy = +l1.slice(18, 20), day = +l1.slice(20, 32), y = yy < 57 ? 2000 + yy : 1900 + yy;
  const ms = Date.UTC(y, 0, 1) + (day - 1) * 86400000, d = new Date(Math.floor(ms)), us = Math.round((ms - Math.floor(ms / 1000) * 1000) * 1000);
  const epoch = `${d.toISOString().slice(0, 19)}.${String(us).padStart(6, "0")}`;
  const id = l1.slice(9, 17).trim(), intl = id ? `${+id.slice(0, 2) < 57 ? 20 : 19}${id.slice(0, 2)}-${id.slice(2, 5)}${id.slice(5)}` : "";
  return { name, norad: +l1.slice(2, 7), cls: l1[7], intl, epoch, ndot: +l1.slice(33, 43), nddot: ex(l1.slice(44, 52)), bstar: ex(l1.slice(53, 61)), elset: +l1.slice(64, 68),
    i: +l2.slice(8, 16), raan: +l2.slice(17, 25), e: +`0.${l2.slice(26, 33)}`, argp: +l2.slice(34, 42), ma: +l2.slice(43, 51), n: +l2.slice(52, 63), rev: +l2.slice(63, 68) };
}

/* ---------- data quality ---------- */
/** Age of an element set relative to the simulation time. */
export function staleness(epoch, simMs) {
  const days = (simMs - epochMs(epoch)) / 86400000, a = Math.abs(days);
  return { days, level: a <= 3 ? "ok" : a <= 14 ? "aging" : "stale" };
}
/** Orbit sampling window around time t0: half a revolution back, one forward; steps scale with period. */
export function orbitWindow(n, t0, perRev = 240) {
  const P = periodMin(n) * 60000, steps = Math.round(perRev * 1.5), dt = (1.5 * P) / steps;
  return Array.from({ length: steps + 1 }, (_, k) => t0 - P / 2 + k * dt);
}
/** Unit vector to the Sun in an Earth-centred inertial (equator/equinox of date ≈ TEME) frame; low-precision
 * Astronomical Almanac formula (~0.01°), used only for scene lighting. */
export function sunEci(ms) {
  const n = julian(ms) - 2451545.0, L = (280.46 + 0.9856474 * n) * DEG, g = (357.528 + 0.9856003 * n) * DEG;
  const lam = L + (1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG, eps = (23.439 - 4e-7 * n) * DEG;
  return { x: Math.cos(lam), y: Math.cos(eps) * Math.sin(lam), z: Math.sin(eps) * Math.sin(lam) };
}
/** Earth-fixed (x, y, z) km → Three.js scene units (1 unit = 1,000 km; Y up). */
export const ecfToScene = (p) => [p.x / 1000, p.z / 1000, -p.y / 1000];
