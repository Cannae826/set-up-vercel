// FRED (Federal Reserve Bank of St. Louis). Uses the official API when FRED_API_KEY
// is set; otherwise FRED's public CSV download of the same series (no key needed).
// Missing observations ('.' or blank — holidays) are skipped, never filled in.

import 'server-only'
import { cached } from './cache'
import { dailyFreshness, monthlyFreshness } from './freshness'
import type { DataPoint, Freshness } from './types'

type Obs = { date: string; value: number }
type Series = { obs: Obs[]; via: 'FRED API' | 'FRED CSV' }

const TTL = 60 * 60_000 // 1 hour: these series update at most once a day

function startDate(daysBack: number) {
  return new Date(Date.now() - daysBack * 86_400_000).toISOString().slice(0, 10)
}

async function fetchSeries(id: string, daysBack: number): Promise<Series> {
  const start = startDate(daysBack)
  const key = process.env.FRED_API_KEY
  const signal = AbortSignal.timeout(8000)
  if (key) {
    const u = new URL('https://api.stlouisfed.org/fred/series/observations')
    u.search = new URLSearchParams({ series_id: id, api_key: key, file_type: 'json', observation_start: start }).toString()
    const r = await fetch(u, { signal, cache: 'no-store' })
    if (!r.ok) throw new Error(`FRED API ${id}: HTTP ${r.status}`)
    const j = (await r.json()) as { observations?: { date: string; value: string }[] }
    const obs = (j.observations ?? [])
      .filter((o) => o.value !== '.' && o.value !== '')
      .map((o) => ({ date: o.date, value: Number(o.value) }))
      .filter((o) => Number.isFinite(o.value))
    return { obs, via: 'FRED API' }
  }
  const r = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${encodeURIComponent(id)}&cosd=${start}`, {
    signal,
    cache: 'no-store',
  })
  if (!r.ok) throw new Error(`FRED CSV ${id}: HTTP ${r.status}`)
  const text = await r.text()
  if (!text.startsWith('observation_date')) throw new Error(`FRED CSV ${id}: unexpected response`)
  const obs = text
    .trim()
    .split('\n')
    .slice(1)
    .map((line) => {
      const [date, v] = line.split(',')
      return { date, value: v ? Number(v) : NaN }
    })
    .filter((o) => /^\d{4}-\d{2}-\d{2}$/.test(o.date) && Number.isFinite(o.value))
  return { obs, via: 'FRED CSV' }
}

function getSeries(id: string, daysBack: number) {
  return cached(`fred:${id}:${daysBack}`, TTL, () => fetchSeries(id, daysBack))
}

const seriesUrl = (id: string) => `https://fred.stlouisfed.org/series/${id}`

function unavailable(id: string, label: string, unit: DataPoint['unit'], err: unknown, retrievedAt: string): DataPoint {
  return {
    id,
    label,
    value: null,
    unit,
    source: 'FRED',
    sourceUrl: seriesUrl(id),
    observedAt: null,
    retrievedAt,
    freshness: 'unavailable',
    note: `Unavailable: ${err instanceof Error ? err.message : 'request failed'}`,
  }
}

const TREASURIES = [
  { id: 'DGS2', label: 'US 2Y Treasury' },
  { id: 'DGS5', label: 'US 5Y Treasury' },
  { id: 'DGS10', label: 'US 10Y Treasury' },
  { id: 'DGS30', label: 'US 30Y Treasury' },
] as const

const DAILY_NOTE = 'Daily constant-maturity yield (Fed H.15); end of day, published with ~1 business-day lag'

export async function getTreasuries(): Promise<{ rates: DataPoint[]; curve: DataPoint[] }> {
  const retrievedAt = new Date().toISOString()
  const results = await Promise.allSettled(TREASURIES.map((t) => getSeries(t.id, 21)))
  const series: Record<string, Series | undefined> = {}

  const rates = TREASURIES.map((t, i): DataPoint => {
    const r = results[i]
    if (r.status === 'rejected' || r.value.obs.length === 0)
      return unavailable(t.id, t.label, '%', r.status === 'rejected' ? r.reason : new Error('no observations'), retrievedAt)
    series[t.id] = r.value
    const obs = r.value.obs
    const last = obs[obs.length - 1]
    const prev = obs[obs.length - 2]
    return {
      id: t.id,
      label: t.label,
      value: last.value,
      unit: '%',
      change: prev ? Math.round((last.value - prev.value) * 100) : null, // bp
      source: `FRED series ${t.id} (${r.value.via})`,
      sourceUrl: seriesUrl(t.id),
      observedAt: last.date,
      retrievedAt,
      freshness: dailyFreshness(last.date),
      note: DAILY_NOTE,
    }
  })

  const spread = (short: string, long: string, id: string, label: string): DataPoint => {
    const a = series[short]?.obs
    const b = series[long]?.obs
    const base = { id, label, unit: 'bp' as const, sourceUrl: seriesUrl(long), retrievedAt }
    if (!a || !b) return { ...base, value: null, source: 'Calculated from FRED', observedAt: null, freshness: 'unavailable', note: `Needs ${short} and ${long}` }
    // Use the latest date on which both legs have an observation.
    const bMap = new Map(b.map((o) => [o.date, o.value]))
    const common = a.filter((o) => bMap.has(o.date))
    if (!common.length) return { ...base, value: null, source: 'Calculated from FRED', observedAt: null, freshness: 'unavailable', note: 'No common observation date' }
    const calc = (o: Obs) => Math.round(((bMap.get(o.date) as number) - o.value) * 100)
    const last = common[common.length - 1]
    const prev = common[common.length - 2]
    return {
      ...base,
      value: calc(last),
      change: prev ? calc(last) - calc(prev) : null,
      source: `Calculated: ${long} − ${short} (FRED)`,
      observedAt: last.date,
      freshness: dailyFreshness(last.date),
      note: `${long} minus ${short} on the same date, in basis points`,
    }
  }

  return {
    rates,
    curve: [spread('DGS2', 'DGS10', '2s10s', '2s10s curve'), spread('DGS5', 'DGS30', '5s30s', '5s30s curve')],
  }
}

export async function getMacro(): Promise<DataPoint[]> {
  const retrievedAt = new Date().toISOString()
  const out: DataPoint[] = []

  const daily = async (id: string, label: string, note: string) => {
    try {
      const s = await getSeries(id, 21)
      const last = s.obs.at(-1)
      if (!last) throw new Error('no observations')
      const prev = s.obs.at(-2)
      out.push({
        id, label, value: last.value, unit: '%',
        change: prev ? Math.round((last.value - prev.value) * 100) : null,
        source: `FRED series ${id} (${s.via})`, sourceUrl: seriesUrl(id),
        observedAt: last.date, retrievedAt, freshness: dailyFreshness(last.date), note,
      })
    } catch (e) {
      out.push(unavailable(id, label, '%', e, retrievedAt))
    }
  }

  const monthly = async (id: string, label: string, note: string, yoy: boolean) => {
    try {
      const s = await getSeries(id, 500)
      let last = s.obs.at(-1)
      if (!last) throw new Error('no observations')
      let value = last.value
      let change: number | null = null
      let gap = ''
      if (yoy) {
        // Year-over-year % change needs the same month a year earlier. If that month was
        // never published, use the newest month that has one (and say so).
        const byDate = new Map(s.obs.map((o) => [o.date, o.value]))
        const yearAgo = (date: string) => `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`
        const usable = [...s.obs].reverse().find((o) => byDate.has(yearAgo(o.date)))
        if (!usable) throw new Error('year-ago observation missing')
        if (usable.date !== last.date) gap = `; ${yearAgo(last.date).slice(0, 7)} not published, so latest YoY shown is for ${usable.date.slice(0, 7)}`
        last = usable
        value = Math.round((usable.value / (byDate.get(yearAgo(usable.date)) as number) - 1) * 1000) / 10
      } else {
        const prev = s.obs.at(-2)
        change = prev ? Math.round((last.value - prev.value) * 100) : null
      }
      const f: Freshness = monthlyFreshness(last.date)
      out.push({
        id: yoy ? `${id}_YOY` : id, label, value, unit: '%', change,
        source: `FRED series ${id} (${s.via})${yoy ? ', YoY calculated' : ''}`, sourceUrl: seriesUrl(id),
        observedAt: last.date, retrievedAt, freshness: f, note: note + gap,
      })
    } catch (e) {
      out.push(unavailable(id, label, '%', e, retrievedAt))
    }
  }

  await Promise.all([
    daily('DFF', 'Effective fed funds rate', 'Daily (NY Fed); published next business day'),
    monthly('CPIAUCSL', 'CPI inflation (YoY)', 'Monthly (BLS), dated to the reference month; released mid-following month', true),
    monthly('UNRATE', 'Unemployment rate', 'Monthly (BLS), dated to the reference month; released early following month', false),
  ])
  const order = ['DFF', 'CPIAUCSL_YOY', 'CPIAUCSL', 'UNRATE']
  return out.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
}
