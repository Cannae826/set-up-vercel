// @ts-check
/* Deterministic calculations for Global Macro. Pure functions, unit-tested in tests/global-macro.test.mjs.
 * Rules: never fill or interpolate missing observations; yields in percent → spreads in basis points. */

/** Last observation of an ascending [[x, v]] series, or null. */
export const latest = (s) => (s && s.length ? s[s.length - 1] : null);
/** Observation at exact x, or null. */
export const at = (s, x) => (s || []).find((o) => o[0] === x) ?? null;
/** Last observation on or before x (for dates as ISO strings or years). */
export function onOrBefore(s, x) { let r = null; for (const o of s || []) { if (o[0] <= x) r = o; else break; } return r; }
/** Percent → basis points, rounded to 0.1 bp to avoid float noise. */
export const bp = (pct) => Math.round(pct * 1000) / 10;

/** Curve slopes from one curve snapshot {tenor: yield%}. Null where a required tenor is missing (no interpolation).
 * Butterfly uses the standard 2s5s10s definition: 2×5Y − 2Y − 10Y. */
export function slopes(c) {
  const has = (...t) => t.every((k) => Number.isFinite(c?.[k]));
  return {
    s2s10: has("2Y", "10Y") ? bp(c["10Y"] - c["2Y"]) : null,
    s5s30: has("5Y", "30Y") ? bp(c["30Y"] - c["5Y"]) : null,
    fly2s5s10s: has("2Y", "5Y", "10Y") ? bp(2 * c["5Y"] - c["2Y"] - c["10Y"]) : null,
  };
}
/** Snapshot of a curve table ({tenors, dates, values}) on the last date ≤ `date` that has any observation. */
export function curveOn(t, date) {
  if (!t?.dates?.length) return null;
  let i = t.dates.length - 1;
  if (date) { while (i >= 0 && t.dates[i] > date) i--; }
  for (; i >= 0; i--) { const snap = {}; let n = 0; for (const k of t.tenors) { const v = t.values[k][i]; if (v != null) { snap[k] = v; n++; } } if (n) return { date: t.dates[i], values: snap }; }
  return null;
}
/** Tenor-by-tenor change a→b in bp (only tenors present in both). */
export function curveChange(a, b) { const o = {}; for (const k in b) if (Number.isFinite(a?.[k])) o[k] = bp(b[k] - a[k]); return o; }

/** Inner-join two [[date, v]] series on identical dates (non-synchronous dates are dropped, not matched). */
export function align(a, b) { const m = new Map(b.map((o) => [o[0], o[1]])); return a.filter((o) => m.has(o[0])).map((o) => [o[0], o[1], m.get(o[0])]); }
/** Spread a−b in bp on common dates. */
export const spreadBp = (a, b) => align(a, b).map(([d, x, y]) => [d, bp(x - y)]);
/** Cross rate on common dates: op "/" → a/b, "*" → a×b. */
export const cross = (a, op, b) => align(a, b).map(([d, x, y]) => [d, op === "/" ? x / y : x * y]);

/** Rebase a level series to 100 at its first observation ≥ baseX. Returns null if no base value. */
export function index100(s, baseX) { const b = (s || []).find((o) => o[0] >= baseX && o[1] !== 0); return b ? s.filter((o) => o[0] >= b[0]).map(([x, v]) => [x, (v / b[1]) * 100]) : null; }
/** Keep observations from the last `years` years relative to the series' own latest x (years or ISO dates). */
export function lastYears(s, years) {
  if (!years || !s?.length) return s || [];
  const l = s[s.length - 1][0];
  if (typeof l === "number") return s.filter((o) => o[0] > l - years);
  const d = new Date(l); d.setUTCFullYear(d.getUTCFullYear() - years); const cut = d.toISOString().slice(0, 10);
  return s.filter((o) => o[0] > cut);
}

/** Comparison list helpers (max 10, no duplicates). Return new arrays. */
export function addCountry(list, c, max = 10) { return !c || list.includes(c) || list.length >= max ? list : [...list, c]; }
export const removeCountry = (list, c) => list.filter((x) => x !== c);
export function moveCountry(list, c, d) { const i = list.indexOf(c), j = i + d; if (i < 0 || j < 0 || j >= list.length) return list; const o = list.slice(); [o[i], o[j]] = [o[j], o[i]]; return o; }

/** Ranking by each country's latest observation. Returns rows with year; `mixedYears` flags a mismatch. */
export function rank(data, codes, n = 15, dir = -1) {
  const rows = codes.map((c) => { const l = latest(data?.[c]); return l ? { code: c, year: l[0], value: l[1] } : null; }).filter(Boolean);
  rows.sort((a, b) => dir * (a.value - b.value));
  const top = rows.slice(0, n), years = new Set(top.map((r) => r.year));
  return { rows: top, mixedYears: years.size > 1, modalYear: mode(top.map((r) => r.year)) };
}
export function mode(a) { const m = new Map(); let best = null, n = 0; for (const x of a) { const k = (m.get(x) || 0) + 1; m.set(x, k); if (k > n) { n = k; best = x; } } return best; }

/** Sum of a level indicator over a balanced panel: only countries with a value in every year of [from, to].
 * Avoids composition jumps and never mixes in World Bank aggregates (caller passes country codes only). */
export function balancedSum(data, codes, from, to) {
  const yrs = []; for (let y = from; y <= to; y++) yrs.push(y);
  const panel = codes.filter((c) => { const m = new Map((data?.[c] || []).map((o) => [o[0], o[1]])); return yrs.every((y) => m.has(y)); });
  const series = yrs.map((y) => [y, panel.reduce((a, c) => a + /** @type {number} */ (at(data[c], y)?.[1] ?? 0), 0)]);
  return { panel, series };
}
/** Last policy decision from change points [[date, rate]]: date, new rate and change in bp (null if only one level known). */
export function lastChange(changes) {
  if (!changes?.length) return null;
  const [d, v] = changes[changes.length - 1], prev = changes.length > 1 ? changes[changes.length - 2][1] : null;
  return { date: d, rate: v, changeBp: prev == null ? null : bp(v - prev) };
}
/** Expand change points into a step series sampled at each change (for charts). */
export const stepSeries = (changes, last) => (last && changes?.length && last[0] !== changes[changes.length - 1][0] ? [...changes, last] : changes || []);
/** Percent change between the last observation and the last observation ≥ `days` calendar days earlier. */
export function pctChangeDays(s, days) {
  const l = latest(s); if (!l) return null;
  const d = new Date(l[0]); d.setUTCDate(d.getUTCDate() - days);
  const p = onOrBefore(s, d.toISOString().slice(0, 10)); return p ? ((l[1] / p[1]) - 1) * 100 : null;
}
/** Sqrt marker radius between rMin and rMax with value capped at `cap`. */
export const radius = (v, cap, rMin, rMax) => rMin + (rMax - rMin) * Math.sqrt(Math.min(Math.abs(v), cap) / (cap || 1));
/** p-th percentile of finite values (0..1). */
export function percentile(vals, p) { const a = vals.filter(Number.isFinite).map(Math.abs).sort((x, y) => x - y); if (!a.length) return 0; return a[Math.min(a.length - 1, Math.floor(p * (a.length - 1)))]; }
