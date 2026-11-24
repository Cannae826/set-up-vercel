// SEC EDGAR (free, public): ticker → CIK resolution and XBRL company facts. Fair-access: declared User-Agent,
// ≤ ~4 requests/second from this server, 24 h caching, last good copy served if SEC is temporarily unavailable.
import { CONCEPTS, annualFacts } from '../../public/power/equity.js'

const UA = () => ({ 'User-Agent': process.env.SEC_USER_AGENT || 'Simba Fund research dashboard (cifs@columbia.edu)', Accept: 'application/json' })
const DAY = 86400000
const mem = new Map()
let last = 0
async function getJson(url, f) {
  const wait = Math.max(0, last + 250 - Date.now()); last = Date.now() + wait; if (wait) await new Promise((r) => setTimeout(r, wait))
  const r = await f(url, { headers: UA(), cache: 'no-store', signal: AbortSignal.timeout(25000) })
  if (!r.ok) throw Object.assign(new Error(`SEC HTTP ${r.status}`), { status: r.status === 404 ? 404 : 502 })
  return r.json()
}
async function cached(key, ttl, load) {
  const h = mem.get(key); if (h && Date.now() - h.at < ttl) return h.v
  try { const v = await load(); mem.set(key, { at: Date.now(), v }); return v } catch (e) { if (h) return { ...h.v, stale: true, staleError: String(e.message || e) }; throw e }
}
export async function tickerMap(f = fetch) {
  return cached('tickers', DAY, async () => {
    const j = await getJson('https://www.sec.gov/files/company_tickers.json', f), map = {}
    for (const v of Object.values(j)) map[String(v.ticker).toUpperCase()] = { cik: Number(v.cik_str), title: v.title }
    return { source: 'SEC company_tickers.json', retrieved: new Date().toISOString(), map }
  })
}
export function extract(json) {
  const concepts = {}; for (const c of Object.keys(CONCEPTS)) { const r = annualFacts(json, c); if (r) concepts[c] = r }
  const byEnd = (c) => new Map((concepts[c]?.rows || []).map((r) => [r.end, r.val]))
  const oi = byEnd('operatingIncome'), da = byEnd('da'), ocf = byEnd('ocf'), cx = byEnd('capex')
  const ebitda = [...oi].filter(([e]) => da.has(e)).map(([e, v]) => ({ end: e, val: v + da.get(e) }))
  const fcf = [...ocf].filter(([e]) => cx.has(e)).map(([e, v]) => ({ end: e, val: v - cx.get(e) }))
  return { entity: json.entityName, concepts, derived: { ebitda, fcf } }
}
export async function facts(ticker, f = fetch) {
  const t = String(ticker || '').toUpperCase(); if (!/^[A-Z.\-]{1,6}$/.test(t)) throw Object.assign(new Error('Bad ticker'), { status: 400 })
  const tm = await tickerMap(f), hit = tm.map[t]
  if (!hit) return { ticker: t, resolved: false, note: 'Ticker not found in SEC company_tickers.json (may not file with the SEC under this symbol)', retrieved: new Date().toISOString() }
  return cached(`facts:${hit.cik}`, DAY, async () => {
    const cik10 = String(hit.cik).padStart(10, '0'), j = await getJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik10}.json`, f)
    return { ticker: t, resolved: true, cik: hit.cik, secTitle: hit.title, source: 'SEC EDGAR XBRL company facts', url: `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik10}.json`, filings: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik10}&type=10-K`, retrieved: new Date().toISOString(), ...extract(j) }
  })
}
export async function batch(tickers, f = fetch) {
  const list = [...new Set(tickers)].slice(0, 40), out = {}
  for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(async (t) => { try { out[t] = await facts(t, f) } catch (e) { out[t] = { ticker: t, error: String(e.message || e) } } }))
  return { source: 'SEC EDGAR', retrieved: new Date().toISOString(), companies: out }
}
