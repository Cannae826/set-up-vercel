// Equity Derivatives data layer: free public sources only (no keys, no paid feeds, no scraping).
//   FRED (Federal Reserve Bank of St. Louis) republishes Cboe volatility indices (© Cboe, reprinted with permission),
//   S&P 500 / Nasdaq-100 / DJIA closes (© S&P Dow Jones Indices / Nasdaq; FRED limits history to ~10 years) and
//   US Treasury / SOFR rates (public domain). Option chains are NOT fetched: their redistribution terms are not
//   confirmed, so the Vol Surface workspace analyses a chain the user loads locally in the browser.
import { cached, parseFredCsv } from '../global-macro/sources.mjs'

export const CATALOG = {
  VIXCLS: ['Cboe VIX — S&P 500 30-day implied vol', 'index'], VXVCLS: ['Cboe VIX3M — S&P 500 3-month implied vol', 'index'],
  VXNCLS: ['Cboe Nasdaq-100 volatility (VXN)', 'index'], RVXCLS: ['Cboe Russell 2000 volatility (RVX)', 'index'], VXDCLS: ['Cboe DJIA volatility (VXD)', 'index'],
  VXEEMCLS: ['Cboe Emerging Markets ETF volatility (VXEEM)', 'etf'], VXFXICLS: ['Cboe China ETF volatility (VXFXI)', 'etf'], VXEWZCLS: ['Cboe Brazil ETF volatility (VXEWZ)', 'etf'],
  VXGDXCLS: ['Cboe Gold Miners ETF volatility (VXGDX)', 'etf'], VXXLECLS: ['Cboe Energy Sector ETF volatility (VXXLE)', 'etf'], VXSLVCLS: ['Cboe Silver ETF volatility (VXSLV)', 'etf'],
  GVZCLS: ['Cboe Gold ETF volatility (GVZ)', 'cross'], OVXCLS: ['Cboe Crude Oil ETF volatility (OVX)', 'cross'], EVZCLS: ['Cboe EuroCurrency ETF volatility (EVZ)', 'cross'],
  VXAPLCLS: ['Cboe Apple volatility (VXAPL)', 'single'], VXAZNCLS: ['Cboe Amazon volatility (VXAZN)', 'single'], VXGOGCLS: ['Cboe Google volatility (VXGOG)', 'single'], VXGSCLS: ['Cboe Goldman Sachs volatility (VXGS)', 'single'], VXIBMCLS: ['Cboe IBM volatility (VXIBM)', 'single'],
  SP500: ['S&P 500 index (close)', 'underlying'], NASDAQ100: ['Nasdaq-100 index (close)', 'underlying'], DJIA: ['Dow Jones Industrial Average (close)', 'underlying'],
  DGS3MO: ['US Treasury 3-month (CMT, %)', 'rate'], DGS1: ['US Treasury 1-year (CMT, %)', 'rate'], DGS2: ['US Treasury 2-year (CMT, %)', 'rate'], DGS10: ['US Treasury 10-year (CMT, %)', 'rate'], SOFR: ['SOFR (%)', 'rate'],
}
const UA = { 'User-Agent': 'SimbaFund-EquityDerivatives/1.0 (research dashboard)' }
export async function fred(ids, f = fetch) {
  const bad = ids.filter((id) => !CATALOG[id]); if (bad.length) throw Object.assign(new Error(`Unknown series ${bad.join(',')}`), { status: 400 })
  const series = {}, errors = {}
  await Promise.all(ids.map(async (id) => {
    try {
      series[id] = await cached(`eqd:fred:${id}`, 3 * 3600000, async () => {
        const r = await f(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=2018-01-01`, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(8000) })
        if (!r.ok) throw new Error(`fred.stlouisfed.org: HTTP ${r.status}`)
        const data = parseFredCsv(await r.text())[id] || []; if (!data.length) throw new Error('no observations')
        return { label: CATALOG[id][0], group: CATALOG[id][1], data, url: `https://fred.stlouisfed.org/series/${id}`, retrieved: new Date().toISOString() }
      })
    } catch (e) { errors[id] = String(e?.message || e) }
  }))
  return { source: 'FRED, Federal Reserve Bank of St. Louis (Cboe volatility indices © Cboe, reprinted with permission; index levels © S&P Dow Jones Indices / Nasdaq)', series, errors }
}
export async function handle(source, q, f = fetch) {
  try {
    if (source === 'catalog') return { status: 200, body: { catalog: CATALOG }, maxAge: 86400 }
    if (source === 'fred') { const ids = (q.get('ids') || '').split(',').filter(Boolean).slice(0, 40); if (!ids.length) return { status: 400, body: { error: 'ids required' }, maxAge: 0 }; const b = await fred(ids, f); const ok = Object.keys(b.series).length; return { status: ok ? 200 : 502, body: b, maxAge: ok && !Object.keys(b.errors).length ? 10800 : 0 } /* never cache failures */ }
    return { status: 404, body: { error: 'unknown source' }, maxAge: 0 }
  } catch (e) { return { status: e?.status || 502, body: { error: String(e?.message || e) }, maxAge: 0 } }
}
