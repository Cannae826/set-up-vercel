// SIMBA Treasury — US Treasury market and fiscal data from official public sources, no keys:
//   FRED (St. Louis Fed): constant-maturity Treasury yields (H.15), TIPS real yields, breakevens, policy rates,
//     Fed balance sheet (H.4.1), fiscal aggregates (Monthly Treasury Statement, BEA).
//   Treasury Fiscal Data API (api.fiscaldata.treasury.gov): Debt to the Penny, Daily Treasury Statement operating
//     cash balance (TGA), average interest rates on Treasury securities. Public domain (US Government work).
//   TreasuryDirect TA_WS (www.treasurydirect.gov/TA_WS): auctioned and announced marketable securities.
import { cached, parseFredCsv } from '../global-macro/sources.mjs'

const UA = { 'User-Agent': 'SimbaFund-Treasury/1.0 (research dashboard; contact cifs@columbia.edu)' }
export const FRED = {
  DGS1MO: '1-month', DGS3MO: '3-month', DGS6MO: '6-month', DGS1: '1-year', DGS2: '2-year', DGS3: '3-year', DGS5: '5-year', DGS7: '7-year', DGS10: '10-year', DGS20: '20-year', DGS30: '30-year',
  DFII5: '5-year TIPS real yield', DFII10: '10-year TIPS real yield', DFII30: '30-year TIPS real yield', T5YIE: '5-year breakeven inflation', T10YIE: '10-year breakeven inflation', T5YIFR: '5y5y forward inflation expectation',
  THREEFYTP10: '10-year term premium (Kim–Wright)', DFF: 'Effective federal funds rate', SOFR: 'Secured Overnight Financing Rate', IORB: 'Interest on reserve balances',
  RRPONTSYD: 'Overnight reverse repo (Fed, $bn)', WRESBAL: 'Reserve balances with Fed banks (weekly, $mn)', WTREGEN: 'Treasury General Account (H.4.1 weekly, $mn)', TREAST: 'Fed holdings of Treasury securities (weekly, $mn)', WALCL: 'Fed total assets (weekly, $mn)',
  MTSDS133FMS: 'Federal surplus or deficit (monthly, $mn)', A091RC1Q027SBEA: 'Federal interest payments (quarterly SAAR, $bn)', FYGFDPUN: 'Federal debt held by the public (quarterly, $mn)',
}
export const CURVE = [['1M', 'DGS1MO', 1 / 12], ['3M', 'DGS3MO', 0.25], ['6M', 'DGS6MO', 0.5], ['1Y', 'DGS1', 1], ['2Y', 'DGS2', 2], ['3Y', 'DGS3', 3], ['5Y', 'DGS5', 5], ['7Y', 'DGS7', 7], ['10Y', 'DGS10', 10], ['20Y', 'DGS20', 20], ['30Y', 'DGS30', 30]]
export async function fred(ids, f = fetch) {
  const bad = ids.filter((id) => !FRED[id]); if (bad.length) throw Object.assign(new Error(`Unknown series ${bad.join(',')}`), { status: 400 })
  const series = {}, errors = {}
  await Promise.all(ids.map(async (id) => { try {
    series[id] = await cached(`tsy:fred:${id}`, 3 * 3600000, async () => { const r = await f(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=2015-01-01`, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(9000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); const data = parseFredCsv(await r.text())[id] || []; if (!data.length) throw new Error('no observations'); return { label: FRED[id], data, url: `https://fred.stlouisfed.org/series/${id}` } })
  } catch (e) { errors[id] = String(e?.message || e) } }))
  return { source: 'FRED, Federal Reserve Bank of St. Louis (US Treasury / Federal Reserve H.15, H.4.1; BEA; Monthly Treasury Statement)', series, errors }
}

/* ---------- Treasury Fiscal Data ---------- */
const FD = 'https://api.fiscaldata.treasury.gov/services/api/fiscal_service'
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : null }
const since = (years) => new Date(Date.now() - years * 365.25 * 864e5).toISOString().slice(0, 10)
async function fdGet(path, params, f) {
  const u = `${FD}${path}?${new URLSearchParams(params)}`.replace(/%5B/g, '[').replace(/%5D/g, ']')
  const r = await f(u, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(`fiscaldata ${path}: HTTP ${r.status}`)
  const j = await r.json(); if (!Array.isArray(j.data)) throw new Error(`fiscaldata ${path}: unexpected response`); return j.data
}
/** Debt to the Penny → [[date, heldByPublic, intragov, total]] ascending, in $. */
export async function debt(f = fetch) {
  return cached('tsy:debt', 3 * 3600000, async () => {
    const d = await fdGet('/v2/accounting/od/debt_to_penny', { fields: 'record_date,debt_held_public_amt,intragov_hold_amt,tot_pub_debt_out_amt', filter: `record_date:gte:${since(10)}`, sort: 'record_date', 'page[size]': '10000' }, f)
    return { source: 'U.S. Treasury, Fiscal Data — Debt to the Penny (daily)', url: 'https://fiscaldata.treasury.gov/datasets/debt-to-the-penny/', cols: ['date', 'public', 'intragov', 'total'], rows: d.map((x) => [x.record_date, num(x.debt_held_public_amt), num(x.intragov_hold_amt), num(x.tot_pub_debt_out_amt)]).filter((r) => r[3] != null) }
  })
}
/** DTS operating cash balance → TGA closing balance [[date, $mn]]. Since April 2022 the DTS reports the closing balance
 * as its own row; older rows use close_today_bal on the Federal Reserve Account. */
export function tgaRows(data) {
  const out = new Map()
  for (const x of data) {
    const t = String(x.account_type || '')
    if (/closing balance/i.test(t) || /federal reserve account/i.test(t)) { const v = num(x.close_today_bal) ?? num(x.open_today_bal); if (v != null && !out.has(x.record_date)) out.set(x.record_date, v) }
  }
  return [...out].sort((a, b) => (a[0] < b[0] ? -1 : 1))
}
export async function tga(f = fetch) {
  return cached('tsy:tga', 3 * 3600000, async () => {
    const d = await fdGet('/v1/accounting/dts/operating_cash_balance', { fields: 'record_date,account_type,close_today_bal,open_today_bal', filter: `record_date:gte:${since(4)}`, sort: 'record_date', 'page[size]': '10000' }, f)
    const rows = tgaRows(d); if (!rows.length) throw new Error('DTS: no TGA closing-balance rows recognised')
    return { source: 'U.S. Treasury, Daily Treasury Statement — Operating Cash Balance (TGA), $ millions', url: 'https://fiscaldata.treasury.gov/datasets/daily-treasury-statement/', rows }
  })
}
/** Average interest rates on marketable debt by security type → { desc: [[date, pct]] } monthly. */
export async function avgRates(f = fetch) {
  return cached('tsy:avg', 12 * 3600000, async () => {
    const d = await fdGet('/v2/accounting/od/avg_interest_rates', { fields: 'record_date,security_type_desc,security_desc,avg_interest_rate_amt', filter: `record_date:gte:${since(10)},security_type_desc:eq:Marketable`, sort: 'record_date', 'page[size]': '10000' }, f)
    const by = {}; for (const x of d) { const v = num(x.avg_interest_rate_amt); if (v == null) continue; (by[x.security_desc] ||= []).push([x.record_date, v]) }
    return { source: 'U.S. Treasury, Fiscal Data — Average Interest Rates on U.S. Treasury Securities (monthly)', url: 'https://fiscaldata.treasury.gov/datasets/average-interest-rates-treasury-securities/', series: by }
  })
}

/* ---------- TreasuryDirect auctions ---------- */
const TD = 'https://www.treasurydirect.gov/TA_WS/securities'
export const AUCT_COLS = ['auctionDate', 'issueDate', 'maturityDate', 'type', 'term', 'cusip', 'reopening', 'offering', 'tendered', 'accepted', 'btc', 'highYield', 'highRate', 'coupon', 'pd', 'direct', 'indirect', 'comp', 'announced']
const d10 = (s) => (s ? String(s).slice(0, 10) : null)
/** One TreasuryDirect security record → compact row (amounts in $, rates in %). Tolerant of missing fields. */
export function auctionRow(x) {
  const type = x.type || x.securityType || null, tips = /yes/i.test(x.tips || '') || type === 'TIPS', frn = /yes/i.test(x.floatingRate || '') || type === 'FRN', cmb = /yes/i.test(x.cashManagementBillCMB || '') || type === 'CMB'
  return [d10(x.auctionDate), d10(x.issueDate), d10(x.maturityDate), tips ? 'TIPS' : frn ? 'FRN' : cmb ? 'CMB' : type, x.securityTerm || null, x.cusip || null, /yes/i.test(x.reopening || '') ? 1 : 0,
    num(x.offeringAmount), num(x.totalTendered), num(x.totalAccepted), num(x.bidToCoverRatio), num(x.highYield), num(x.highInvestmentRate) ?? num(x.highDiscountRate) ?? num(x.highDiscountMargin), num(x.interestRate),
    num(x.primaryDealerAccepted), num(x.directBidderAccepted), num(x.indirectBidderAccepted), num(x.competitiveAccepted), d10(x.announcementDate)]
}
async function tdGet(path, params, f) {
  const r = await f(`${TD}/${path}?${new URLSearchParams({ format: 'json', ...params })}`, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(12000) }); if (!r.ok) throw new Error(`treasurydirect ${path}: HTTP ${r.status}`)
  const j = await r.json(); return Array.isArray(j) ? j : Array.isArray(j?.data) ? j.data : []
}
export const AUCT_TYPES = ['Bill', 'Note', 'Bond', 'TIPS', 'FRN', 'CMB']
/** Auction results. type ∈ AUCT_TYPES (optional), days ≤ 1500. */
export async function auctions(q, f = fetch) {
  const type = q.get('type') || '', days = Math.max(1, Math.min(1500, parseInt(q.get('days') || '21', 10) || 21))
  if (type && !AUCT_TYPES.includes(type)) throw Object.assign(new Error('unknown type'), { status: 400 })
  return cached(`tsy:auct:${type}:${days}`, 30 * 60000, async () => {
    const d = await tdGet('auctioned', { days: String(days), ...(type ? { type } : {}) }, f)
    const rows = d.map(auctionRow).filter((r) => r[0]); if (!rows.length && d.length) throw new Error('TreasuryDirect: records not recognised')
    return { source: 'TreasuryDirect (U.S. Treasury, Bureau of the Fiscal Service) — auction results', url: 'https://www.treasurydirect.gov/auctions/auction-query/', cols: AUCT_COLS, rows, note: d.length >= 250 ? 'TreasuryDirect returns at most 250 records per query; older auctions in the window are not shown.' : '' }
  })
}
/** Announced auctions that have not yet been held. */
export async function upcoming(f = fetch) {
  return cached('tsy:upcoming', 30 * 60000, async () => {
    let d = []; try { d = await tdGet('upcoming', {}, f) } catch { d = await tdGet('announced', { days: '14' }, f) }
    const today = new Date().toISOString().slice(0, 10), rows = d.map(auctionRow).filter((r) => r[0] && r[0] >= today).sort((a, b) => (a[0] < b[0] ? -1 : 1))
    return { source: 'TreasuryDirect — announced auctions', url: 'https://www.treasurydirect.gov/auctions/upcoming/', cols: AUCT_COLS, rows }
  })
}

export async function handle(source, q, f = fetch) {
  try {
    if (source === 'fred') { const ids = (q.get('ids') || '').split(',').filter(Boolean).slice(0, 24); if (!ids.length) return { status: 400, body: { error: 'ids required' }, maxAge: 0 }; const b = await fred(ids, f); const ok = Object.keys(b.series).length; return { status: ok ? 200 : 502, body: b, maxAge: ok && !Object.keys(b.errors).length ? 3600 : 0 } }
    if (source === 'debt') return { status: 200, body: await debt(f), maxAge: 3600 }
    if (source === 'tga') return { status: 200, body: await tga(f), maxAge: 3600 }
    if (source === 'avg-rates') return { status: 200, body: await avgRates(f), maxAge: 21600 }
    if (source === 'auctions') return { status: 200, body: await auctions(q, f), maxAge: 900 }
    if (source === 'upcoming') return { status: 200, body: await upcoming(f), maxAge: 900 }
    return { status: 404, body: { error: 'unknown source' }, maxAge: 0 }
  } catch (e) { return { status: e?.status || 502, body: { error: String(e?.message || e) }, maxAge: 0 } }
}
