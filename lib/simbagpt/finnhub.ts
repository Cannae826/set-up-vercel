// Finnhub: market news, company news and quotes. Key is sent as a header from the
// server only (FINNHUB_API_KEY); it never reaches the browser.

import 'server-only'
import { cached } from './cache'
import { quoteFreshness } from './freshness'
import type { DataPoint, Headline, NewsResult } from './types'

const BASE = 'https://finnhub.io/api/v1'
export const NEWS_CATEGORIES = ['general', 'forex', 'crypto', 'merger'] as const
export type NewsCategory = (typeof NEWS_CATEGORIES)[number]

const NEWS_TTL = 10 * 60_000 // 10 min
const QUOTE_TTL = 2 * 60_000 // 2 min

async function finnhub<T>(path: string, params: Record<string, string>): Promise<T> {
  const key = process.env.FINNHUB_API_KEY
  if (!key) throw new Error('FINNHUB_API_KEY is not configured')
  const r = await fetch(`${BASE}${path}?${new URLSearchParams(params)}`, {
    headers: { 'X-Finnhub-Token': key },
    signal: AbortSignal.timeout(8000),
    cache: 'no-store',
  })
  if (r.status === 429) throw new Error('Finnhub rate limit reached')
  if (r.status === 401 || r.status === 403) throw new Error(`Finnhub refused the request (HTTP ${r.status}; check key or plan)`)
  if (!r.ok) throw new Error(`Finnhub HTTP ${r.status}`)
  return r.json() as Promise<T>
}

type RawNews = { id: number; headline: string; summary: string; source: string; url: string; datetime: number; category: string; related?: string }

function toHeadline(n: RawNews, category: string): Headline {
  return {
    id: String(n.id),
    headline: n.headline,
    summary: (n.summary || '').slice(0, 400),
    source: n.source || 'Unknown',
    url: n.url,
    publishedAt: new Date(n.datetime * 1000).toISOString(),
    category,
    related: n.related || undefined,
  }
}

export async function getNews(category: NewsCategory, limit = 20): Promise<NewsResult> {
  try {
    const { items, retrievedAt } = await cached(`fh:news:${category}`, NEWS_TTL, async () => {
      const raw = await finnhub<RawNews[]>('/news', { category })
      if (!Array.isArray(raw)) throw new Error('Unexpected Finnhub response')
      return {
        retrievedAt: new Date().toISOString(),
        items: raw.filter((n) => n.headline && n.url && n.datetime).map((n) => toHeadline(n, category)),
      }
    })
    items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    return { category, items: items.slice(0, limit), provider: 'Finnhub /news', retrievedAt, status: 'ok' }
  } catch (e) {
    return { category, items: [], provider: 'Finnhub /news', retrievedAt: new Date().toISOString(), status: 'unavailable', error: (e as Error).message }
  }
}

export async function getCompanyNews(symbol: string, limit = 15): Promise<NewsResult> {
  const sym = symbol.toUpperCase()
  const to = new Date()
  const from = new Date(to.getTime() - 7 * 86_400_000)
  const d = (x: Date) => x.toISOString().slice(0, 10)
  try {
    const { items, retrievedAt } = await cached(`fh:cnews:${sym}`, NEWS_TTL, async () => {
      const raw = await finnhub<RawNews[]>('/company-news', { symbol: sym, from: d(from), to: d(to) })
      if (!Array.isArray(raw)) throw new Error('Unexpected Finnhub response')
      return { retrievedAt: new Date().toISOString(), items: raw.filter((n) => n.headline && n.url).map((n) => toHeadline(n, sym)) }
    })
    items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    return { category: sym, items: items.slice(0, limit), provider: 'Finnhub /company-news', retrievedAt, status: 'ok' }
  } catch (e) {
    return { category: sym, items: [], provider: 'Finnhub /company-news', retrievedAt: new Date().toISOString(), status: 'unavailable', error: (e as Error).message }
  }
}

// ETFs as broad-market proxies: Finnhub's free plan quotes US-listed symbols.
export const DEFAULT_QUOTES = [
  { symbol: 'SPY', label: 'S&P 500 (SPY)' },
  { symbol: 'QQQ', label: 'Nasdaq 100 (QQQ)' },
  { symbol: 'DIA', label: 'Dow 30 (DIA)' },
  { symbol: 'IWM', label: 'Russell 2000 (IWM)' },
  { symbol: 'TLT', label: '20Y+ Treasuries (TLT)' },
  { symbol: 'GLD', label: 'Gold (GLD)' },
]

type RawQuote = { c: number; d: number | null; dp: number | null; pc: number; t: number }

export async function getQuote(symbol: string, label = symbol): Promise<DataPoint> {
  const sym = symbol.toUpperCase()
  const retrievedAt = new Date().toISOString()
  const sourceUrl = `https://finnhub.io/` // Finnhub has no public per-symbol page; link to provider
  try {
    const { q, at } = await cached(`fh:q:${sym}`, QUOTE_TTL, async () => ({
      q: await finnhub<RawQuote>('/quote', { symbol: sym }),
      at: new Date().toISOString(),
    }))
    // Finnhub returns zeros (t = 0) for symbols it doesn't cover on the plan.
    if (!q || !q.t || !q.c) throw new Error('No quote for this symbol on the current Finnhub plan')
    const observedAt = new Date(q.t * 1000).toISOString()
    const freshness = quoteFreshness(observedAt)
    return {
      id: sym,
      label,
      value: q.c,
      unit: 'USD',
      change: q.d,
      changePct: q.dp,
      source: 'Finnhub /quote',
      sourceUrl,
      observedAt,
      retrievedAt: at,
      freshness,
      note: freshness === 'fresh' ? 'Last trade per Finnhub; may lag the exchange depending on plan' : 'Last available print (market closed or delayed)',
    }
  } catch (e) {
    return { id: sym, label, value: null, unit: 'USD', source: 'Finnhub /quote', sourceUrl, observedAt: null, retrievedAt, freshness: 'unavailable', note: `Unavailable: ${(e as Error).message}` }
  }
}

export function getQuotes(list = DEFAULT_QUOTES): Promise<DataPoint[]> {
  return Promise.all(list.map((x) => getQuote(x.symbol, x.label)))
}
