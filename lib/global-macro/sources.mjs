// Global Macro data layer: official, free, no-key public sources only.
//   World Bank WDI (CC BY 4.0) · FRED CSV (Fed H.15 / H.10, OECD MEI) · BIS policy rates (cite BIS)
//   ECB Data Portal yield curves · Bank of Canada Valet.
// Plain ESM (no Next imports) so the parsers can be unit-tested with node. Values are passed through
// as published: missing observations are dropped, never filled, and nothing is interpolated.

const UA = { 'User-Agent': 'SimbaFund-GlobalMacro/1.0 (research dashboard)' }
const TIMEOUT_MS = 20000
const mem = new Map()
const inflight = new Map()

/** In-memory TTL cache (per server instance). Failures are not cached. */
export async function cached(key, ttlMs, load) {
  const hit = mem.get(key)
  if (hit && Date.now() - hit.at < ttlMs) return hit.value
  if (inflight.has(key)) return inflight.get(key)
  const p = load().then((v) => { mem.set(key, { at: Date.now(), value: v }); return v }).finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}
async function get(url, kind = 'text', fetchImpl = fetch) {
  const r = await fetchImpl(url, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!r.ok) throw new Error(`${new URL(url).host}: HTTP ${r.status}`)
  return kind === 'json' ? r.json() : r.text()
}
const isoDate = (d) => d.toISOString().slice(0, 10)
const yearsAgo = (n) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - n); return isoDate(d) }

/* ---------------- whitelists ---------------- */
export const WB_CODES = [
  'SP.POP.TOTL', 'SP.POP.GROW', 'EN.POP.DNST', 'SP.URB.TOTL.IN.ZS', 'SP.DYN.LE00.IN',
  'NY.GDP.MKTP.CD', 'NY.GDP.MKTP.PP.CD', 'NY.GDP.PCAP.CD', 'NY.GDP.PCAP.PP.CD', 'NY.GDP.MKTP.KD.ZG',
  'FP.CPI.TOTL.ZG', 'SL.UEM.TOTL.ZS', 'SL.TLF.CACT.ZS',
  'GC.DOD.TOTL.GD.ZS', 'GC.NLD.TOTL.GD.ZS', 'GC.XPN.TOTL.GD.ZS',
  'NE.EXP.GNFS.ZS', 'NE.IMP.GNFS.ZS', 'BN.CAB.XOKA.GD.ZS', 'BX.KLT.DINV.WD.GD.ZS', 'PA.NUS.FCRF',
]
/** World Bank aggregates we deliberately keep (labelled as aggregates, never summed with countries). */
export const WB_KEEP_AGGREGATES = ['EMU']

export const FRED_US_CURVE = { '3M': 'DGS3MO', '6M': 'DGS6MO', '1Y': 'DGS1', '2Y': 'DGS2', '3Y': 'DGS3', '5Y': 'DGS5', '7Y': 'DGS7', '10Y': 'DGS10', '20Y': 'DGS20', '30Y': 'DGS30' }
export const FRED_FX = ['DEXUSEU', 'DEXUSUK', 'DEXJPUS', 'DEXSZUS', 'DEXCAUS', 'DEXUSAL', 'DEXUSNZ', 'DEXSDUS', 'DEXNOUS', 'DEXDNUS']
export const FRED_10Y = ['US', 'EZ', 'DE', 'FR', 'IT', 'ES', 'GB', 'JP', 'CH', 'CA', 'AU', 'NZ', 'SE', 'NO', 'DK'].map((c) => `IRLTLT01${c}M156N`)
export const FRED_POLICY = ['DFEDTARU', 'DFEDTARL', 'ECBDFR']
export const FRED_IDS = new Set([...Object.values(FRED_US_CURVE), ...FRED_FX, ...FRED_10Y, ...FRED_POLICY])
export const BIS_AREAS = ['US', 'XM', 'GB', 'JP', 'CH', 'CA', 'AU', 'NZ', 'SE', 'NO', 'DK']
export const TENORS = ['3M', '6M', '1Y', '2Y', '3Y', '5Y', '7Y', '10Y', '20Y', '30Y']
const ECB_TENOR = { '3M': 'SR_3M', '6M': 'SR_6M', '1Y': 'SR_1Y', '2Y': 'SR_2Y', '3Y': 'SR_3Y', '5Y': 'SR_5Y', '7Y': 'SR_7Y', '10Y': 'SR_10Y', '20Y': 'SR_20Y', '30Y': 'SR_30Y' }
const BOC_TENOR = { '2Y': 'BD.CDN.2YR.DQ.YLD', '3Y': 'BD.CDN.3YR.DQ.YLD', '5Y': 'BD.CDN.5YR.DQ.YLD', '7Y': 'BD.CDN.7YR.DQ.YLD', '10Y': 'BD.CDN.10YR.DQ.YLD', 'Long': 'BD.CDN.LONG.DQ.YLD' }

/* ---------------- parsers (pure) ---------------- */
/** RFC-4180-ish CSV: handles quoted fields with commas and doubled quotes. */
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
const num = (v) => (v === '' || v == null || v === '.' || v === 'NaN' ? NaN : Number(v))

export function parseWbCountries(json) {
  const rows = Array.isArray(json) ? json[1] ?? [] : []
  return rows
    .filter((c) => c.region && c.region.value !== 'Aggregates' && /^[A-Z]{3}$/.test(c.id))
    .map((c) => ({ iso3: c.id, iso2: c.iso2Code, name: c.name, wbRegion: c.region.value, income: c.incomeLevel?.value || null, capital: c.capitalCity || null, lat: num(c.latitude), lon: num(c.longitude) }))
}
/** pages: array of WB JSON responses ([meta, rows]). Returns {name, lastUpdated, data:{ISO3:[[year,value]...]}} */
export function parseWbIndicator(pages, keep) {
  const data = {}; let name = null, lastUpdated = null
  for (const p of pages) {
    if (!Array.isArray(p)) continue
    lastUpdated ||= p[0]?.lastupdated || null
    for (const r of p[1] ?? []) {
      name ||= r.indicator?.value || null
      const c = r.countryiso3code, y = Number(r.date), v = r.value
      if (!c || (keep && !keep.has(c)) || v == null || !Number.isFinite(Number(v)) || !Number.isFinite(y)) continue
      ;(data[c] ||= []).push([y, Number(v)])
    }
  }
  for (const k in data) data[k].sort((a, b) => a[0] - b[0])
  return { name, lastUpdated, data }
}
/** FRED fredgraph.csv: first column is the date, later columns are series ids. */
export function parseFredCsv(text) {
  const rows = parseCsv(text.trim()); if (!rows.length) return {}
  const head = rows[0]; if (!/date/i.test(head[0])) throw new Error('FRED CSV: unexpected header')
  const out = {}; head.slice(1).forEach((id) => (out[id] = []))
  for (const r of rows.slice(1)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r[0])) continue
    head.slice(1).forEach((id, j) => { const v = num(r[j + 1]); if (Number.isFinite(v)) out[id].push([r[0], v]) })
  }
  return out
}
/** SDMX-CSV (ECB csvdata / BIS csv): groups rows by `keyCol`, returns {key:[[TIME_PERIOD, value]...]} sorted. */
export function parseSdmxCsv(text, keyCol) {
  const rows = parseCsv(text.trim()); const h = rows[0] || []
  const ti = h.indexOf('TIME_PERIOD'), vi = h.indexOf('OBS_VALUE'), ki = h.indexOf(keyCol)
  if (ti < 0 || vi < 0 || ki < 0) throw new Error(`SDMX CSV: missing TIME_PERIOD/OBS_VALUE/${keyCol}`)
  const out = {}
  for (const r of rows.slice(1)) { const v = num(r[vi]); if (Number.isFinite(v)) (out[r[ki]] ||= []).push([r[ti], v]) }
  for (const k in out) out[k].sort((a, b) => (a[0] < b[0] ? -1 : 1))
  return out
}
/** Daily policy-rate series → change points + latest observation (keeps payload small, loses nothing). */
export function changePoints(series) {
  const ch = []; for (const [d, v] of series) if (!ch.length || ch[ch.length - 1][1] !== v) ch.push([d, v])
  return { changes: ch, last: series.length ? series[series.length - 1] : null }
}
export function parseBocJson(json, map) {
  const out = Object.fromEntries(Object.keys(map).map((t) => [t, []]))
  for (const o of json?.observations ?? []) for (const [t, id] of Object.entries(map)) { const v = num(o[id]?.v); if (Number.isFinite(v)) out[t].push([o.d, v]) }
  return out
}
/** {tenor:[[date,v]]} → {tenors, dates, values:{tenor:[v|null aligned to dates]}} — only dates where at least one tenor exists. */
export function toCurveTable(byTenor) {
  const tenors = Object.keys(byTenor).filter((t) => byTenor[t].length)
  const dates = [...new Set(tenors.flatMap((t) => byTenor[t].map((o) => o[0])))].sort()
  const idx = new Map(dates.map((d, i) => [d, i]))
  const values = {}
  for (const t of tenors) { const a = new Array(dates.length).fill(null); for (const [d, v] of byTenor[t]) a[idx.get(d)] = v; values[t] = a }
  return { tenors, dates, values }
}

/* ---------------- loaders ---------------- */
const DAY = 86400000
export async function wbCountries(f = fetch) {
  return cached('wb:countries', 7 * DAY, async () => {
    const j = await get('https://api.worldbank.org/v2/country?format=json&per_page=400', 'json', f)
    return { source: 'World Bank', url: 'https://data.worldbank.org/country', retrieved: new Date().toISOString(), countries: parseWbCountries(j) }
  })
}
export async function wbIndicator(code, f = fetch) {
  if (!WB_CODES.includes(code)) throw Object.assign(new Error('Unknown indicator'), { status: 400 })
  return cached(`wb:${code}`, DAY, async () => {
    const { countries } = await wbCountries(f)
    const keep = new Set([...countries.map((c) => c.iso3), ...WB_KEEP_AGGREGATES])
    const base = `https://api.worldbank.org/v2/country/all/indicator/${code}?format=json&date=1960:2030&per_page=20000`
    const first = await get(base, 'json', f)
    const pages = [first], n = Number(first?.[0]?.pages) || 1
    for (let p = 2; p <= Math.min(n, 10); p++) pages.push(await get(`${base}&page=${p}`, 'json', f))
    const r = parseWbIndicator(pages, keep)
    if (!Object.keys(r.data).length) throw new Error(`World Bank ${code}: no observations returned`)
    return { source: 'World Bank, World Development Indicators', license: 'CC BY 4.0', indicator: code, url: `https://data.worldbank.org/indicator/${code}`, retrieved: new Date().toISOString(), ...r }
  })
}
export async function fredSeries(ids, f = fetch) {
  const bad = ids.filter((id) => !FRED_IDS.has(id)); if (bad.length) throw Object.assign(new Error(`Unknown FRED series ${bad.join(',')}`), { status: 400 })
  const series = {}, errors = {}
  await Promise.all(ids.map(async (id) => {
    try {
      series[id] = await cached(`fred:${id}`, 3 * 3600000, async () => {
        const from = id.startsWith('IRLTLT') ? '1990-01-01' : id.startsWith('DEX') ? yearsAgo(20) : id.startsWith('DGS') ? yearsAgo(5) : '1999-01-01'
        const t = await get(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${from}`, 'text', f)
        const p = parseFredCsv(t)[id] || []
        if (!p.length) throw new Error('no observations')
        return { data: p, url: `https://fred.stlouisfed.org/series/${id}`, retrieved: new Date().toISOString() }
      })
    } catch (e) { errors[id] = String(e?.message || e) }
  }))
  return { source: 'FRED, Federal Reserve Bank of St. Louis', series, errors }
}
export async function bisPolicy(f = fetch) {
  return cached('bis:cbpol', 6 * 3600000, async () => {
    const url = `https://stats.bis.org/api/v1/data/WS_CBPOL/D.${BIS_AREAS.join('+')}/all?startPeriod=2000-01-01&detail=dataonly&format=csv`
    const by = parseSdmxCsv(await get(url, 'text', f), 'REF_AREA')
    const rates = {}; for (const a of BIS_AREAS) if (by[a]) rates[a] = changePoints(by[a])
    if (!Object.keys(rates).length) throw new Error('BIS: no policy-rate observations returned')
    return { source: 'Bank for International Settlements, central bank policy rates (WS_CBPOL)', url: 'https://data.bis.org/topics/CBPOL', retrieved: new Date().toISOString(), rates }
  })
}
export const CURVES = {
  US: { label: 'US Treasury', instrument: 'Constant-maturity Treasury par yields (H.15)', source: 'Board of Governors H.15 via FRED', url: 'https://www.federalreserve.gov/releases/h15/' },
  EA_AAA: { label: 'Euro area AAA', instrument: 'Zero-coupon spot rates, Svensson fit, AAA-rated euro-area central government bonds', source: 'ECB Data Portal (YC)', url: 'https://data.ecb.europa.eu/data/datasets/YC' },
  EA_ALL: { label: 'Euro area all issuers', instrument: 'Zero-coupon spot rates, Svensson fit, all euro-area central government bonds', source: 'ECB Data Portal (YC)', url: 'https://data.ecb.europa.eu/data/datasets/YC' },
  CA: { label: 'Canada', instrument: 'Benchmark Government of Canada bond yields (Long = long-term benchmark)', source: 'Bank of Canada Valet', url: 'https://www.bankofcanada.ca/rates/interest-rates/canadian-bonds/' },
}
export async function curve(m, f = fetch) {
  const meta = CURVES[m]; if (!meta) throw Object.assign(new Error('Unknown curve'), { status: 400 })
  return cached(`curve:${m}`, 3 * 3600000, async () => {
    let byTenor
    if (m === 'US') {
      const r = await fredSeries(Object.values(FRED_US_CURVE), f)
      byTenor = Object.fromEntries(Object.entries(FRED_US_CURVE).map(([t, id]) => [t, r.series[id]?.data ?? []]))
    } else if (m === 'CA') {
      const j = await get(`https://www.bankofcanada.ca/valet/observations/${Object.values(BOC_TENOR).join(',')}/json?start_date=${yearsAgo(3)}`, 'json', f)
      byTenor = parseBocJson(j, BOC_TENOR)
    } else {
      const key = `B.U2.EUR.4F.${m === 'EA_AAA' ? 'G_N_A' : 'G_N_C'}.SV_C_YM.${Object.values(ECB_TENOR).join('+')}`
      const by = parseSdmxCsv(await get(`https://data-api.ecb.europa.eu/service/data/YC/${key}?format=csvdata&detail=dataonly&startPeriod=${yearsAgo(3)}`, 'text', f), 'DATA_TYPE_FM')
      byTenor = Object.fromEntries(Object.entries(ECB_TENOR).map(([t, k]) => [t, by[k] ?? []]))
    }
    const table = toCurveTable(byTenor)
    if (!table.dates.length) throw new Error(`${meta.label}: no observations returned`)
    return { market: m, ...meta, unit: 'percent', retrieved: new Date().toISOString(), ...table }
  })
}

/* ---------------- dispatcher used by the Next route and the tests ---------------- */
export async function handle(source, q, f = fetch) {
  try {
    if (source === 'countries') return ok(await wbCountries(f), 86400)
    if (source === 'wb') return ok(await wbIndicator(q.get('ind') || '', f), 43200)
    if (source === 'fred') { const ids = (q.get('ids') || '').split(',').filter(Boolean).slice(0, 40); return ok(await fredSeries(ids, f), 10800) }
    if (source === 'bis') return ok(await bisPolicy(f), 10800)
    if (source === 'cesium-config') return ok({ ionToken: process.env.CESIUM_ION_TOKEN || null }, 300)
    if (source === 'curve') return ok(await curve(q.get('m') || '', f), 10800)
    return { status: 404, body: { error: 'Unknown source' }, maxAge: 0 }
  } catch (e) {
    return { status: e?.status || 502, body: { error: String(e?.message || e) }, maxAge: 0 }
  }
}
const ok = (body, maxAge) => ({ status: 200, body, maxAge })
