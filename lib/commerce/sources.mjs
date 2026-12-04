// Shared public-data proxy for SIMBA AIR and PICN. Free sources only, no keys:
//   FRED (St. Louis Fed): Census monthly retail sales by kind of business, US Gulf Coast jet fuel (EIA via FRED),
//   BTS airline statistics, CPI airline fares.  OpenSky Network live aircraft states (anonymous REST API;
//   free for research / non-commercial use, attribution required, rate-limited).
import { cached, parseFredCsv } from '../global-macro/sources.mjs'

export const FRED = {
  RSAFS: 'Retail & food services sales, total (Census, $m, SA)', RSGCS: 'Grocery stores sales (Census, $m, SA)', RSHPCS: 'Health & personal care stores sales (Census, $m, SA)',
  RSGMS: 'General merchandise stores sales (Census, $m, SA)', RSGASS: 'Gasoline stations sales (Census, $m, SA)', RSNSR: 'Nonstore retailers sales (Census, $m, SA)', RSFSDP: 'Food services & drinking places sales (Census, $m, SA)',
  DJFUELUSGULF: 'Kerosene-type jet fuel, US Gulf Coast ($/gal, EIA)', LOADFACTOR: 'US air carrier load factor (BTS, %)', AIRRPMTSID11: 'Air revenue passenger-miles (BTS TSI, SA)', CUSR0000SETG01: 'CPI: airline fares (BLS, SA)',
}
const UA = { 'User-Agent': 'SimbaFund-Commerce/1.0 (research dashboard)' }
export async function fred(ids, f = fetch) {
  const bad = ids.filter((id) => !FRED[id]); if (bad.length) throw Object.assign(new Error(`Unknown series ${bad.join(',')}`), { status: 400 })
  const series = {}, errors = {}
  await Promise.all(ids.map(async (id) => { try {
    series[id] = await cached(`com:fred:${id}`, 6 * 3600000, async () => { const r = await f(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=2015-01-01`, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); const data = parseFredCsv(await r.text())[id] || []; if (!data.length) throw new Error('no observations'); return { label: FRED[id], data, url: `https://fred.stlouisfed.org/series/${id}` } })
  } catch (e) { errors[id] = String(e?.message || e) } }))
  return { source: 'FRED, Federal Reserve Bank of St. Louis (Census, EIA, BTS, BLS)', series, errors }
}
/** OpenSky state vectors → compact rows [icao24, callsign, country, lon, lat, baroAlt(m), onGround, velocity(m/s), heading]. */
export async function opensky(q, f = fetch) {
  const box = ['lamin', 'lomin', 'lamax', 'lomax'].map((k) => q.get(k)).filter((v) => v != null && v !== '')
  const url = `https://opensky-network.org/api/states/all${box.length === 4 ? `?lamin=${box[0]}&lomin=${box[1]}&lamax=${box[2]}&lomax=${box[3]}` : ''}`
  return cached(`com:opensky:${box.join(',')}`, 30000, async () => {
    const r = await f(url, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(`opensky-network.org: HTTP ${r.status}`)
    const j = await r.json(), rows = (j.states || []).filter((s) => s[5] != null && s[6] != null).map((s) => [s[0], String(s[1] || '').trim(), s[2], +s[5].toFixed(3), +s[6].toFixed(3), s[7] == null ? null : Math.round(s[7]), !!s[8], s[9] == null ? null : Math.round(s[9]), s[10] == null ? null : Math.round(s[10])])
    return { source: 'The OpenSky Network (https://opensky-network.org) — live ADS-B/Mode S state vectors; research and non-commercial use', time: j.time, count: rows.length, rows }
  })
}
export async function handle(source, q, f = fetch) {
  try {
    if (source === 'fred') { const ids = (q.get('ids') || '').split(',').filter(Boolean).slice(0, 20); const b = await fred(ids, f); const ok = Object.keys(b.series).length; return { status: ok ? 200 : 502, body: b, maxAge: ok && !Object.keys(b.errors).length ? 21600 : 0 } }
    if (source === 'opensky') return { status: 200, body: await opensky(q, f), maxAge: 30 }
    return { status: 404, body: { error: 'unknown source' }, maxAge: 0 }
  } catch (e) { return { status: e?.status || 502, body: { error: String(e?.message || e) }, maxAge: 0 } }
}
