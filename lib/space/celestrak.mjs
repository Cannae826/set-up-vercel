// CelesTrak GP (OMM JSON) loader for the Space terminal. Free public data; CelesTrak asks clients not to
// re-download a group more than once per ~2 hours, so groups are cached in memory for 2 h and at the CDN.
// If a refresh fails, the last good dataset is served with `stale: true` and the error.
const GROUPS = {
  stations: 'Space stations', starlink: 'Starlink', 'gps-ops': 'GPS (operational)', weather: 'Weather', resource: 'Earth observation',
}
const FIELDS = ['name', 'norad', 'intl', 'epoch', 'n', 'e', 'i', 'raan', 'argp', 'ma', 'bstar', 'ndot', 'nddot', 'elset', 'rev', 'cls']
const TTL = 2 * 3600_000
const mem = new Map()
const inflight = new Map()
export const _expire = (g) => { const v = mem.get(g); if (v) v.at = 0 }

const num = (v) => (v === null || v === undefined || v === '' ? null : Number(v))
export function normalise(list) {
  return (Array.isArray(list) ? list : [])
    .filter((o) => Number.isFinite(num(o.NORAD_CAT_ID)) && Number.isFinite(num(o.MEAN_MOTION)) && o.EPOCH && Number(o.EPHEMERIS_TYPE ?? 0) === 0)
    .map((o) => [String(o.OBJECT_NAME || '').trim(), num(o.NORAD_CAT_ID), o.OBJECT_ID || '', o.EPOCH, num(o.MEAN_MOTION), num(o.ECCENTRICITY), num(o.INCLINATION), num(o.RA_OF_ASC_NODE), num(o.ARG_OF_PERICENTER), num(o.MEAN_ANOMALY), num(o.BSTAR) ?? 0, num(o.MEAN_MOTION_DOT) ?? 0, num(o.MEAN_MOTION_DDOT) ?? 0, num(o.ELEMENT_SET_NO) ?? 999, num(o.REV_AT_EPOCH) ?? 0, o.CLASSIFICATION_TYPE || 'U'])
}
async function load(group, f) {
  const url = `https://celestrak.org/NORAD/elements/gp.php?GROUP=${group}&FORMAT=json`
  const r = await f(url, { headers: { 'User-Agent': 'SimbaFund-Space/1.0 (research visualisation)' }, cache: 'no-store', signal: AbortSignal.timeout(25000) })
  if (!r.ok) throw new Error(`CelesTrak HTTP ${r.status}`)
  const text = await r.text()
  let json; try { json = JSON.parse(text) } catch { throw new Error(`CelesTrak: ${text.slice(0, 80)}`) }
  const rows = normalise(json)
  if (!rows.length) throw new Error('CelesTrak returned no element sets')
  return { group, label: GROUPS[group], source: 'CelesTrak GP data (OMM JSON)', url: `https://celestrak.org/NORAD/elements/gp.php?GROUP=${group}&FORMAT=json`, retrieved: new Date().toISOString(), fields: FIELDS, count: rows.length, rows }
}
export async function handle(group, f = fetch) {
  if (!GROUPS[group]) return { status: 400, body: { error: 'Unknown group', groups: Object.keys(GROUPS) }, maxAge: 0 }
  const hit = mem.get(group)
  if (hit && Date.now() - hit.at < TTL) return { status: 200, body: hit.value, maxAge: 3600 }
  try {
    if (!inflight.has(group)) inflight.set(group, load(group, f).finally(() => inflight.delete(group)))
    const value = await inflight.get(group)
    mem.set(group, { at: Date.now(), value })
    return { status: 200, body: value, maxAge: 3600 }
  } catch (e) {
    if (hit) return { status: 200, body: { ...hit.value, stale: true, error: String(e?.message || e) }, maxAge: 300 }
    return { status: 502, body: { error: String(e?.message || e) }, maxAge: 0 }
  }
}
export const GROUP_LABELS = GROUPS
