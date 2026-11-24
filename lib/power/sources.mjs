// Power Intelligence data layer. Free public sources only; no keys required for the default path.
//   NYISO MIS public CSVs (zonal DA/RT LBMP, load, fuel mix) — daily CSV, falling back to the monthly ZIP archive.
//   FRED CSV: Henry Hub natural gas spot price (DHHNGSP, source EIA).
//   EIA Open Data API v2 (optional): only if the owner sets EIA_API_KEY (free registration).
// Every record carries source, market, location, observation time (UTC + local), retrieval time, unit, currency,
// market type and status. Negative prices are kept; zero is a value, not "missing"; nothing is filled.
import { inflateRawSync } from 'node:zlib'
import { nyToUtc } from '../../public/power/models.js'
import * as SEC from './sec.mjs'

const UA = { 'User-Agent': 'SimbaFund-Power/1.0 (research dashboard)' }
const mem = new Map()
const inflight = new Map()
export function cached(key, ttl, load) {
  const h = mem.get(key); if (h && Date.now() - h.at < ttl) return Promise.resolve(h.v)
  if (inflight.has(key)) return inflight.get(key)
  const p = load().then((v) => { mem.set(key, { at: Date.now(), v }); return v }).finally(() => inflight.delete(key))
  inflight.set(key, p); return p
}
async function get(url, f, kind = 'text') {
  const r = await f(url, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(20000) })
  if (!r.ok) throw Object.assign(new Error(`${new URL(url).host}: HTTP ${r.status}`), { http: r.status })
  return kind === 'buf' ? Buffer.from(await r.arrayBuffer()) : kind === 'json' ? r.json() : r.text()
}

/* ---------- CSV + ZIP ---------- */
export function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(f); f = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = '' }
    else f += c
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row) }
  return rows.filter((r) => r.length > 1 || r[0] !== '')
}
/** Minimal ZIP reader (central directory; stored or deflate entries). Returns the named entry as text, or null. */
export function unzipEntry(buf, name) {
  let eocd = -1; for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  if (eocd < 0) throw new Error('Not a ZIP archive')
  const n = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16)
  for (let k = 0; k < n; k++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('Bad ZIP directory')
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42)
    const fname = buf.toString('utf8', p + 46, p + 46 + nlen)
    if (fname.split('/').pop() === name) {
      const lnlen = buf.readUInt16LE(off + 26), lxlen = buf.readUInt16LE(off + 28), start = off + 30 + lnlen + lxlen, data = buf.subarray(start, start + csize)
      return (method === 0 ? data : inflateRawSync(data)).toString('utf8')
    }
    p += 46 + nlen + xlen + clen
  }
  return null
}

/* ---------- NYISO ---------- */
export const NYISO_ZONES = ['CAPITL', 'CENTRL', 'DUNWOD', 'GENESE', 'H Q', 'HUD VL', 'LONGIL', 'MHK VL', 'MILLWD', 'N.Y.C.', 'NORTH', 'NPX', 'O H', 'PJM', 'WEST']
const DATASETS = {
  da: { folder: 'damlbmp', file: 'damlbmp_zone', type: 'Day-ahead (DAM) zonal LBMP', interval: 'hour-beginning (Time Stamp = interval start)', unit: '$/MWh' },
  rt: { folder: 'realtime', file: 'realtime_zone', type: 'Real-time (5-minute) zonal LBMP', interval: '5-minute, Time Stamp = interval end', unit: '$/MWh' },
  load: { folder: 'pal', file: 'pal', type: 'Real-time actual load', interval: 'instantaneous (5-minute)', unit: 'MW' },
  fuel: { folder: 'rtfuelmix', file: 'rtfuelmix', type: 'Real-time generation by fuel category', interval: 'instantaneous (5-minute)', unit: 'MW' },
}
/**
 * Normalise a NYISO CSV. Local times are Eastern prevailing time; if a "Time Zone" column exists it decides EDT/EST,
 * otherwise a repeated local stamp for the same location on the fall-back day is taken as the second (EST) hour.
 * Congestion is published with NYISO's sign convention (positive = relief); we flip it so congestion adds to price
 * (LBMP = energy + losses + congestion), as GridStatus does.
 */
export function parseNyiso(text, kind) {
  const rows = parseCsv(text.trim()); const h = rows[0] || []
  const col = (name) => h.findIndex((x) => x.trim().toLowerCase() === name.toLowerCase())
  const ti = col('Time Stamp') >= 0 ? col('Time Stamp') : col('Timestamp'), zi = col('Time Zone'), ni = col('Name'), fi = col('Fuel Category')
  if (ti < 0) throw new Error('NYISO CSV: no Time Stamp column')
  const seen = new Map(), out = []
  for (const r of rows.slice(1)) {
    const stamp = r[ti]; if (!stamp) continue
    const loc = kind === 'fuel' ? r[fi] : r[ni]
    let zone = zi >= 0 ? r[zi] : null
    if (!zone) { const k = `${loc}|${stamp}`; zone = seen.has(k) ? 'EST' : null; seen.set(k, 1) }
    const rec = { t: new Date(nyToUtc(stamp, zone)).toISOString(), local: stamp, loc }
    if (kind === 'da' || kind === 'rt') { rec.lbmp = num(r[col('LBMP ($/MWHr)')]); rec.losses = num(r[col('Marginal Cost Losses ($/MWHr)')]); const c = num(r[col('Marginal Cost Congestion ($/MWHr)')]); rec.congestion = c == null ? null : -c }
    else if (kind === 'load') rec.mw = num(r[col('Load')])
    else rec.mw = num(r[col('Gen MW')])
    out.push(rec)
  }
  return out
}
const num = (v) => { if (v == null) return null; const s = String(v).trim(); if (s === '') return null; const x = Number(s); return Number.isFinite(x) ? x : null }
const ymd = (s) => (/^\d{8}$/.test(s) ? s : null)
const todayNy = () => { const d = new Date(Date.now() - 5 * 3600000); return d.toISOString().slice(0, 10).replace(/-/g, '') }
export async function nyiso(kind, date, f = fetch) {
  const ds = DATASETS[kind]; if (!ds) throw Object.assign(new Error('Unknown NYISO dataset'), { status: 400 })
  if (!ymd(date)) throw Object.assign(new Error('date must be YYYYMMDD'), { status: 400 })
  const recent = date >= todayNy().slice(0, 8) // today: data still arriving
  return cached(`nyiso:${kind}:${date}`, recent ? 5 * 60000 : 7 * 86400000, async () => {
    const base = `https://mis.nyiso.com/public/csv/${ds.folder}/`
    let text = null, via = 'daily CSV', url = `${base}${date}${ds.file}.csv`
    try { text = await get(url, f) } catch (e) {
      if (e.http !== 404) throw e
      url = `${base}${date.slice(0, 6)}01${ds.file}_csv.zip`; via = 'monthly ZIP archive'
      text = unzipEntry(await get(url, f, 'buf'), `${date}${ds.file}.csv`)
      if (text == null) throw Object.assign(new Error(`NYISO has not published ${kind.toUpperCase()} data for ${date}`), { status: 404 })
    }
    const records = parseNyiso(text, kind)
    if (!records.length) throw new Error('NYISO file contained no observations')
    return { source: 'NYISO Market Information System (public)', market: 'NYISO', dataset: ds.type, interval: ds.interval, unit: ds.unit, currency: kind === 'da' || kind === 'rt' ? 'USD' : null,
      marketType: kind === 'da' ? 'Day-ahead' : kind === 'rt' ? 'Real-time' : 'Operational', status: recent ? 'Observed (intraday, may be revised)' : 'Historical (published)',
      timeBasis: 'Eastern prevailing time in source; t = UTC', date, url, via, retrieved: new Date().toISOString(), records }
  })
}
/** Daily DA summaries for one zone over the last N days (≤ 31), plus every hourly price for empirical risk. */
export async function nyisoHistory(zone, days, f = fetch) {
  if (!NYISO_ZONES.includes(zone)) throw Object.assign(new Error('Unknown zone'), { status: 400 })
  const n = Math.max(1, Math.min(31, days | 0)), out = [], errors = []
  const dates = Array.from({ length: n }, (_, i) => { const d = new Date(Date.now() - 5 * 3600000 - (i + 1) * 86400000); return d.toISOString().slice(0, 10).replace(/-/g, '') }).reverse()
  for (let i = 0; i < dates.length; i += 4) {
    await Promise.all(dates.slice(i, i + 4).map(async (d) => {
      try { const r = await nyiso('da', d, f); const hrs = r.records.filter((x) => x.loc === zone && x.lbmp != null); if (hrs.length) out.push({ date: d, hours: hrs.map((x) => [x.t, x.lbmp]) }) } catch (e) { errors.push({ date: d, error: String(e?.message || e) }) }
    }))
  }
  out.sort((a, b) => (a.date < b.date ? -1 : 1))
  return { source: 'NYISO Market Information System (public)', market: 'NYISO', location: zone, dataset: 'Day-ahead (DAM) zonal LBMP', unit: '$/MWh', currency: 'USD', status: 'Historical (published)', retrieved: new Date().toISOString(), days: out, errors }
}

/* ---------- Henry Hub (FRED) ---------- */
export async function henryHub(f = fetch) {
  return cached('fred:DHHNGSP', 6 * 3600000, async () => {
    const t = await get('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DHHNGSP&cosd=2024-01-01', f)
    const rows = parseCsv(t.trim()); if (!/date/i.test(rows[0]?.[0] || '')) throw new Error('FRED CSV: unexpected header')
    const data = rows.slice(1).map((r) => [r[0], num(r[1])]).filter((r) => r[1] != null)
    if (!data.length) throw new Error('FRED: no observations')
    return { source: 'U.S. EIA via FRED (DHHNGSP)', market: 'Henry Hub, Louisiana (spot)', unit: '$/MMBtu', currency: 'USD', status: 'Historical (daily, published with a lag)', url: 'https://fred.stlouisfed.org/series/DHHNGSP', retrieved: new Date().toISOString(), data }
  })
}

/* ---------- EIA (optional) ---------- */
export async function eiaPlants(state, f = fetch, key = process.env.EIA_API_KEY) {
  if (!key) throw Object.assign(new Error('EIA_API_KEY is not configured. Register free at eia.gov/opendata and add it in Vercel to enable the plant inventory.'), { status: 501 })
  if (!/^[A-Z]{2}$/.test(state || '')) throw Object.assign(new Error('state must be a 2-letter code'), { status: 400 })
  return cached(`eia:860m:${state}`, 7 * 86400000, async () => {
    const q = new URLSearchParams({ api_key: key, frequency: 'monthly', 'data[0]': 'nameplate-capacity-mw', 'data[1]': 'net-summer-capacity-mw', 'facets[stateid][]': state, 'sort[0][column]': 'period', 'sort[0][direction]': 'desc', length: '5000' })
    const j = await get(`https://api.eia.gov/v2/electricity/operating-generator-capacity/data/?${q}`, f, 'json')
    const rows = j?.response?.data; if (!Array.isArray(rows)) throw new Error(j?.error || 'EIA: unexpected response')
    const latest = rows[0]?.period, cur = rows.filter((r) => r.period === latest)
    return { source: 'U.S. EIA Form 860M via EIA Open Data API', dataset: 'electricity/operating-generator-capacity', period: latest, unit: 'MW', status: 'Historical (monthly inventory)', retrieved: new Date().toISOString(),
      generators: cur.map((r) => ({ plantId: r.plantid, plant: r.plantName, entity: r.entityName, generator: r.generatorid, technology: r.technology, fuel: r['energy-source-desc'] || r.energy_source_code, primeMover: r.prime_mover_code, status: r.statusDescription || r.status, nameplateMW: num(r['nameplate-capacity-mw']), summerMW: num(r['net-summer-capacity-mw']), opYearMonth: r['operating-year-month'], county: r.county, ba: r['balancing-authority-code'] })) }
  })
}

/* ---------- dispatcher ---------- */
export async function handle(source, q, f = fetch) {
  try {
    if (source === 'nyiso') { const r = await nyiso(q.get('kind') || '', q.get('date') || '', f); return { status: 200, body: r, maxAge: r.status.startsWith('Observed') ? 300 : 86400 } }
    if (source === 'nyiso-history') return { status: 200, body: await nyisoHistory(q.get('zone') || 'N.Y.C.', Number(q.get('days') || 30), f), maxAge: 3600 }
    if (source === 'henry-hub') return { status: 200, body: await henryHub(f), maxAge: 21600 }
    if (source === 'sec-facts') { const r = await SEC.facts(q.get('ticker') || '', f); return { status: 200, body: r, maxAge: r.stale ? 300 : 21600 } }
    if (source === 'sec-batch') return { status: 200, body: await SEC.batch((q.get('tickers') || '').split(',').filter(Boolean), f), maxAge: 21600 }
    if (source === 'eia-plants') return { status: 200, body: await eiaPlants(q.get('state') || '', f), maxAge: 86400 }
    return { status: 404, body: { error: 'Unknown source' }, maxAge: 0 }
  } catch (e) { return { status: e?.status || 502, body: { error: String(e?.message || e) }, maxAge: 0 } }
}
