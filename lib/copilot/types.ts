// Shared types for Simba Copilot. Every figure carries where it came from and when.

export type Freshness = 'fresh' | 'delayed' | 'stale' | 'unavailable'

export interface DataPoint {
  id: string // e.g. "DGS10", "SPY", "2s10s"
  label: string // e.g. "US 10Y Treasury"
  value: number | null // null when unavailable — never filled in with a guess
  unit: '%' | 'bp' | 'USD'
  change?: number | null // vs previous observation, same unit (bp for yields)
  changePct?: number | null
  source: string // e.g. "FRED (H.15) via FRED API"
  sourceUrl: string
  observedAt: string | null // date/time of the observation itself (ISO)
  retrievedAt: string // when this server fetched it (ISO)
  freshness: Freshness
  note: string // delay labelling, e.g. "End of day; published with ~1 business-day lag"
}

export interface Headline {
  id: string
  headline: string
  summary: string
  source: string // publisher, as reported by Finnhub
  url: string
  publishedAt: string // ISO
  category: string
  related?: string
}

export interface NewsResult {
  category: string
  items: Headline[]
  provider: string
  retrievedAt: string
  status: 'ok' | 'unavailable'
  error?: string
}

export interface MarketResult {
  rates: DataPoint[]
  curve: DataPoint[]
  macro: DataPoint[]
  equities: DataPoint[]
  retrievedAt: string
}
