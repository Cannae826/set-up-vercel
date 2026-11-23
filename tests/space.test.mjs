// Space tests: frames, element sets, clock, ephemerides, CelesTrak loader (fake fetch, TEST-ONLY samples).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as F from "../public/space/frames.js";
import * as EPH from "../public/space/ephem.js";
import { createClock } from "../public/space/clock.js";
import * as CT from "../lib/space/celestrak.mjs";

const close = (a, b, e, msg) => assert.ok(Math.abs(a - b) <= e, `${msg ?? ""} ${a} vs ${b}`);
// Published ISS TLE used in the satellite.js README (2019).
const L1 = "1 25544U 98067A   19156.50900463  .00003075  00000-0  59442-4 0  9992";
const L2 = "2 25544  51.6433  59.2583 0008217  16.4489 347.6017 15.51174618173442";

test("GMST matches the J2000 reference value", () => {
  close(F.gmst(Date.UTC(2000, 0, 1, 12)) / F.DEG, 280.46061837, 1e-6, "GMST J2000");
  const d = F.gmst(Date.UTC(2026, 0, 2, 0)) - F.gmst(Date.UTC(2026, 0, 1, 0));
  close(((d + 2 * Math.PI) % (2 * Math.PI)) / F.DEG, 0.98564736, 1e-4, "sidereal advance per solar day");
});
test("TEME→ECF rotates once about Z and preserves length", () => {
  const p = { x: 7000, y: 0, z: 100 }, q = F.temeToEcf(p, Math.PI / 2);
  close(q.x, 0, 1e-9); close(q.y, -7000, 1e-9); assert.equal(q.z, 100); close(F.norm(q), F.norm(p), 1e-9);
  const back = F.temeToEcf(q, -Math.PI / 2); close(back.x, 7000, 1e-9);
});
test("geodetic conversions on WGS-84", () => {
  let g = F.ecfToGeodetic({ x: 6378.137, y: 0, z: 0 }); close(g.lat, 0, 1e-12); close(g.alt, 0, 1e-9);
  g = F.ecfToGeodetic({ x: 0, y: 0, z: 6356.752314245 + 400 }); close(g.lat / F.DEG, 90, 1e-9); close(g.alt, 400, 1e-6);
  for (const [la, lo, h] of [[51.5, -0.1, 0.03], [-33.9, 151.2, 420], [35.7, 139.7, 20200]]) {
    const r = F.ecfToGeodetic(F.geodeticToEcf(la * F.DEG, lo * F.DEG, h));
    close(r.lat / F.DEG, la, 1e-9); close(r.lon / F.DEG, lo, 1e-9); close(r.alt, h, 1e-6);
  }
});
test("TLE checksum and OMM → TLE round trip are exact", () => {
  assert.equal(F.checksum(L1), 2); assert.equal(F.checksum(L2), 2);
  const omm = F.parseTle("ISS (ZARYA)", L1, L2);
  assert.equal(omm.norad, 25544); assert.equal(omm.intl, "1998-067A"); close(omm.bstar, 5.9442e-5, 1e-12); close(omm.n, 15.51174618, 1e-9);
  assert.deepEqual(F.ommToTle(omm), [L1, L2]);
  assert.equal(F.expField(-1.2345e-3), "-12345-2"); assert.equal(F.expField(0), " 00000-0");
  const big = F.ommToTle({ ...omm, norad: 123456 }); assert.equal(big[0].slice(2, 7), "C3456"); assert.equal(big[0].length, 69);
});
test("staleness and orbit sampling window", () => {
  const ep = "2026-11-20T00:00:00.000000", t = F.epochMs(ep);
  assert.equal(F.staleness(ep, t + 2 * 86400000).level, "ok"); assert.equal(F.staleness(ep, t + 10 * 86400000).level, "aging"); assert.equal(F.staleness(ep, t - 20 * 86400000).level, "stale");
  const w = F.orbitWindow(15.5, 0); const P = (1440 / 15.5) * 60000;
  close(w[0], -P / 2, 1e-6); close(w[w.length - 1], P, 1e-6); assert.equal(w.length, 361);
});
test("simulation clock is separate from wall time", () => {
  let wall = 1000, perf = 0; const c = createClock(() => wall, () => perf);
  perf = 1000; assert.equal(c.now(), 2000);
  c.setRate(100); perf = 2000; assert.equal(c.now(), 2000 + 100000);
  c.pause(); perf = 9000; assert.equal(c.now(), 102000);
  c.play(); perf = 9010; assert.equal(c.now(), 103000);
  wall = 5; c.reset(); assert.equal(c.now(), 5);
});
test("planetary ephemeris: periods, Earth distance, Moon distance", () => {
  for (const [p, days] of [["Mercury", 87.969], ["Venus", 224.701], ["Earth", 365.256], ["Mars", 686.98], ["Jupiter", 4332.6], ["Saturn", 10759], ["Uranus", 30687], ["Neptune", 60190]]) close(EPH.periodDays(p), days, days * 0.003, p);
  close(F.norm(EPH.planetPos("Earth", Date.UTC(2026, 0, 3))), 0.9833, 0.0006, "perihelion");
  close(F.norm(EPH.planetPos("Earth", Date.UTC(2026, 6, 6))), 1.0167, 0.0006, "aphelion");
  const m = F.norm(EPH.planetPos("Mars", Date.UTC(2026, 3, 1))); assert.ok(m > 1.38 && m < 1.67);
  const path = EPH.orbitPath("Mercury", Date.UTC(2026, 0, 1)); const rs = path.map(F.norm);
  close(Math.min(...rs), 0.3075, 0.001); close(Math.max(...rs), 0.4667, 0.001);
  const moon = F.norm(EPH.moonPos(Date.UTC(2026, 5, 1))); assert.ok(moon > 356000 && moon < 407000);
});

test("CelesTrak loader: whitelist, normalisation, cache, last-good on failure", async () => {
  const row = { OBJECT_NAME: "ISS (ZARYA)", OBJECT_ID: "1998-067A", EPOCH: "2026-11-22T10:00:00.000000", MEAN_MOTION: 15.5, ECCENTRICITY: 0.0004, INCLINATION: 51.64, RA_OF_ASC_NODE: 10, ARG_OF_PERICENTER: 20, MEAN_ANOMALY: 30, BSTAR: 0.0002, MEAN_MOTION_DOT: 0.0001, MEAN_MOTION_DDOT: 0, ELEMENT_SET_NO: 999, REV_AT_EPOCH: 12345, NORAD_CAT_ID: 25544, CLASSIFICATION_TYPE: "U", EPHEMERIS_TYPE: 0 };
  let fail = false, calls = 0;
  const fake = async (url) => { calls++; assert.match(url, /^https:\/\/celestrak\.org\/NORAD\/elements\/gp\.php\?GROUP=stations&FORMAT=json$/); return fail ? { ok: false, status: 503 } : { ok: true, status: 200, text: async () => JSON.stringify([row, { ...row, NORAD_CAT_ID: null }]) }; };
  assert.equal((await CT.handle("evil", fake)).status, 400);
  const r = await CT.handle("stations", fake);
  assert.equal(r.status, 200); assert.deepEqual(r.body.fields, F.FIELDS); assert.equal(r.body.rows.length, 1);
  assert.equal(F.rowToRec(r.body.rows[0]).norad, 25544); assert.ok(r.body.retrieved);
  await CT.handle("stations", fake); assert.equal(calls, 1, "cached");
  CT._expire("stations"); fail = true;
  const s = await CT.handle("stations", fake);
  assert.equal(s.status, 200); assert.equal(s.body.stale, true); assert.ok(s.body.error);
});
test("routes, Terminal nav and isolation", () => {
  const cfg = readFileSync(new URL("../next.config.mjs", import.meta.url), "utf8");
  assert.match(cfg, /'\/terminal\/space'/); assert.match(cfg, /\/terminal\/space\/:mode\(satellites\|solar-system\)/);
  const term = readFileSync(new URL("../public/terminal/index.html", import.meta.url), "utf8");
  assert.ok(term.includes('<div class="side-h">Space</div>') && term.includes('href="/terminal/space/satellites"'));
  assert.ok(term.includes('<div class="side-h">Global Macro</div>'), "Global Macro group untouched");
  const html = readFileSync(new URL("../public/space/index.html", import.meta.url), "utf8");
  assert.match(html, /simba\.beta\.in/);
});

test("satellite.js (vendored) agrees with our frames; ISS state is physical", async () => {
  const sat = await import("../public/space/vendor/satellite.esm.js");
  const omm = F.parseTle("ISS", L1, L2), [a, b] = F.ommToTle(omm), rec = sat.twoline2satrec(a, b);
  const t = F.epochMs(omm.epoch) + 3600_000, d = new Date(t);
  close(F.gmst(t), sat.gstime(d), 1e-7, "GMST vs satellite.js gstime");
  const pv = sat.propagate(rec, d), mine = F.temeToEcf(pv.position, F.gmst(t)), theirs = sat.eciToEcf(pv.position, sat.gstime(d));
  for (const k of ["x", "y", "z"]) close(mine[k], theirs[k], 1e-4, `ECF ${k} (km)`);
  const g = F.ecfToGeodetic(mine), g2 = sat.eciToGeodetic(pv.position, sat.gstime(d));
  close(g.lat, g2.latitude, 1e-3, "lat"); close(g.alt, g2.height, 25, "alt (WGS-84 vs satellite.js spherical-iterative)");
  assert.ok(g.alt > 380 && g.alt < 440, `ISS altitude ${g.alt}`); close(F.norm(pv.velocity), 7.66, 0.05, "ISS speed");
  // orbit samples close on themselves after one period in the inertial frame
  const w = F.orbitWindow(omm.n, t), P = F.periodMin(omm.n) * 60000;
  const p0 = sat.propagate(rec, new Date(t)).position, p1 = sat.propagate(rec, new Date(t + P)).position;
  assert.ok(Math.hypot(p0.x - p1.x, p0.y - p1.y, p0.z - p1.z) < 60, "one revolution later the inertial position nearly repeats"); assert.ok(w.length > 300);
});

test("Sun direction: solstice declination and scene mapping", () => {
  const s = F.sunEci(Date.UTC(2026, 5, 21, 12)); close(Math.asin(s.z) / F.DEG, 23.43, 0.05, "June solstice declination");
  const e = F.sunEci(Date.UTC(2026, 2, 20, 14, 46)); close(Math.asin(e.z) / F.DEG, 0, 0.1, "March equinox");
  assert.deepEqual(F.ecfToScene({ x: 6378, y: 1000, z: 2000 }), [6.378, 2, -1]);
});
