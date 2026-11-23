// @ts-check
/* Approximate planetary positions: JPL "Keplerian Elements for Approximate Positions of the Major Planets"
 * (E. M. Standish, Table 1, valid 1800–2050; heliocentric, J2000 ecliptic). Accuracy is arc-minutes for the
 * inner planets and a fraction of a degree to ~10′ for outer planets — NOT a precise JPL DE ephemeris.
 * Moon: low-precision geocentric series (Astronomical Almanac style, ~0.3°). */
import { DEG } from "./frames.js";

// [a AU, e, I°, L°, long.peri°, long.node°] and rates per Julian century
export const ELEMENTS = {
  Mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  Venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  Earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  Mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  Jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  Saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  Uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  Neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
};
/** Physical data (mean radius km, sidereal rotation h (negative = retrograde), axial tilt °, display colour). */
export const BODIES = {
  Sun: { r: 695700, color: "#ffd27a" },
  Mercury: { r: 2439.7, rot: 1407.6, tilt: 0.03, color: "#9a948c" }, Venus: { r: 6051.8, rot: -5832.5, tilt: 177.4, color: "#d9c08a" },
  Earth: { r: 6371, rot: 23.934, tilt: 23.44, color: "#3d78b8" }, Mars: { r: 3389.5, rot: 24.623, tilt: 25.19, color: "#c1653e" },
  Jupiter: { r: 69911, rot: 9.925, tilt: 3.13, color: "#c9a77f" }, Saturn: { r: 58232, rot: 10.656, tilt: 26.73, color: "#d8c38f" },
  Uranus: { r: 25362, rot: -17.24, tilt: 97.77, color: "#8fd1d8" }, Neptune: { r: 24622, rot: 16.11, tilt: 28.32, color: "#4f6fd1" },
  Moon: { r: 1737.4, rot: 655.7, tilt: 6.68, color: "#bdbab4" },
};
const T = (ms) => (ms / 86400000 + 2440587.5 - 2451545.0) / 36525;
export function elementsAt(name, ms) { const [b, r] = ELEMENTS[name], t = T(ms); return b.map((v, k) => v + r[k] * t); }
/** Solve Kepler's equation (degrees in, radians out). */
export function kepler(Mdeg, e) { const M = (((Mdeg % 360) + 540) % 360 - 180) * DEG; let E = M + e * Math.sin(M); for (let k = 0; k < 12; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); return E; }
function orient(xp, yp, w, O, I) {
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
  return { x: (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp, y: (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp, z: sw * sI * xp + cw * sI * yp };
}
/** Heliocentric J2000-ecliptic position in AU. */
export function planetPos(name, ms) {
  const [a, e, I, L, wb, O] = elementsAt(name, ms), E = kepler(L - wb, e);
  return orient(a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), (wb - O) * DEG, O * DEG, I * DEG);
}
/** Closed orbit ellipse (AU) using the elements at time ms; n points. */
export function orbitPath(name, ms, n = 256) {
  const [a, e, I, , wb, O] = elementsAt(name, ms);
  return Array.from({ length: n + 1 }, (_, k) => { const E = (2 * Math.PI * k) / n; return orient(a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E), (wb - O) * DEG, O * DEG, I * DEG); });
}
/** Orbital period in days from the mean-longitude rate. */
export const periodDays = (name) => (360 * 36525) / ELEMENTS[name][1][3];
/** Geocentric Moon, ecliptic, km (low-precision series). */
export function moonPos(ms) {
  const d = ms / 86400000 + 2440587.5 - 2451545.0;
  const L = 218.316 + 13.176396 * d, M = 134.963 + 13.064993 * d, F = 93.272 + 13.22935 * d;
  const lon = (L + 6.289 * Math.sin(M * DEG)) * DEG, lat = 5.128 * Math.sin(F * DEG) * DEG, r = 385001 - 20905 * Math.cos(M * DEG);
  return { x: r * Math.cos(lat) * Math.cos(lon), y: r * Math.cos(lat) * Math.sin(lon), z: r * Math.sin(lat) };
}
