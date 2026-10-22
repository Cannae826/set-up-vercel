import raw from './dashboard-data.json'

export type Tick = {
  label: string
  symbol: string
  value: number
  change: number
  kind: 'pct' | 'bps'
  date: string
  spark: number[]
}

export type Perf = {
  name: string
  symbol: string
  last: number
  d1: number
  w1: number
  m1: number
  y1: number | null
}

export type DashboardData = {
  asOf: string
  updated: string | null
  source: string
  strip: Tick[]
  portfolio: {
    start: string
    end: string
    value: number
    series: [string, number][]
    annReturn: number
    vol: number
    sharpe: number
    maxDD: number
    allocation: { name: string; w: number }[]
    regions: { name: string; w: number; etf: string; ret1m: number }[]
  }
  markets: Perf[]
  fx: Perf[]
  commodities: Perf[]
  curve: { tenor: string; y: number; m1: number }[]
  macro: {
    fedFunds: number
    t10y2y: number
    breakeven10y: number
    hySpread: number
    unrate: number
    cpiYoY: number
    cpiDate: string
    asOf: string
  }
}

export const dashboard = raw as DashboardData

export function formatNumber(value: number, digits = 2) {
  return value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export function formatSigned(value: number, suffix = '%', digits = 2) {
  return `${value > 0 ? '+' : ''}${value.toFixed(digits)}${suffix}`
}

export function toneClass(value: number) {
  if (value > 0) return 'text-up'
  if (value < 0) return 'text-down'
  return 'text-muted-foreground'
}
