'use client'

import { useMemo, useState } from 'react'
import { formatNumber, formatSigned, toneClass, type DashboardData } from '@/lib/dashboard'
import { cn } from '@/lib/utils'

const ranges = [
  { key: '1W', days: 5 },
  { key: '1M', days: 21 },
  { key: '3M', days: 63 },
  { key: '6M', days: 126 },
  { key: '1Y', days: 252 },
] as const

type RangeKey = (typeof ranges)[number]['key']

const W = 720
const H = 240
const PAD = { l: 56, r: 8, t: 8, b: 24 }

export function PortfolioOverview({ portfolio }: { portfolio: DashboardData['portfolio'] }) {
  const [range, setRange] = useState<RangeKey>('1Y')
  const [hover, setHover] = useState<number | null>(null)

  const points = useMemo(() => {
    const days = ranges.find((r) => r.key === range)!.days
    return portfolio.series.slice(-(days + 1))
  }, [portfolio.series, range])

  const values = points.map((p) => p[1])
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const x = (i: number) => PAD.l + (i / (points.length - 1)) * (W - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - (v - min) / span) * (H - PAD.t - PAD.b)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ')
  const area = `${line} L${x(points.length - 1)},${H - PAD.b} L${PAD.l},${H - PAD.b} Z`
  const yTicks = Array.from({ length: 4 }, (_, i) => min + (span * i) / 3)
  const xTicks = Array.from({ length: 5 }, (_, i) => Math.round((i * (points.length - 1)) / 4))

  const first = values[0]
  const last = values[values.length - 1]
  const pnl = last - first
  const pnlPct = (last / first - 1) * 100
  const active = hover !== null ? points[hover] : null

  const fmtDate = (d: string) =>
    new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

  const stats = [
    { label: 'Annualized return', value: formatSigned(portfolio.annReturn), tone: toneClass(portfolio.annReturn) },
    { label: 'Volatility', value: `${portfolio.vol.toFixed(1)}%`, tone: '' },
    { label: 'Sharpe ratio', value: portfolio.sharpe.toFixed(2), tone: '' },
    { label: 'Max drawdown', value: `${portfolio.maxDD.toFixed(1)}%`, tone: 'text-down' },
  ]

  return (
    <section id="portfolio" aria-labelledby="portfolio-title" className="rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="portfolio-title" className="text-lg font-semibold">
            Portfolio overview <span className="font-normal text-muted-foreground">(paper)</span>
          </h2>
          <p className="text-xs text-muted-foreground">$100,000 seeded {fmtDate(portfolio.start)}, 2025 · 60/30/10 ETF mix</p>
        </div>
        <div role="group" aria-label="Time range" className="flex rounded-md bg-secondary p-0.5">
          {ranges.map((r) => (
            <button
              key={r.key}
              type="button"
              aria-pressed={range === r.key}
              onClick={() => setRange(r.key)}
              className={cn(
                'rounded px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground',
                range === r.key && 'bg-primary text-primary-foreground hover:text-primary-foreground',
              )}
            >
              {r.key}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-end gap-x-10 gap-y-4">
        <div>
          <p className="text-sm text-muted-foreground">Portfolio value</p>
          <p className="flex items-baseline gap-3">
            <span className="text-4xl font-semibold tabular-nums">${formatNumber(active ? active[1] : last, 0)}</span>
            <span className={`text-sm font-medium tabular-nums ${toneClass(pnl)}`}>
              {formatSigned(pnlPct)} ({pnl >= 0 ? '+' : '-'}${formatNumber(Math.abs(pnl), 0)})
            </span>
          </p>
          <p className="text-xs text-muted-foreground">{active ? fmtDate(active[0]) : `${range} change`}</p>
        </div>
        <dl className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-4">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="text-xs text-muted-foreground">{s.label}</dt>
              <dd className={`text-xl font-semibold tabular-nums ${s.tone}`}>{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-4 h-auto w-full"
        role="img"
        aria-label={`Portfolio value over ${range}, from $${formatNumber(first, 0)} to $${formatNumber(last, 0)}`}
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - rect.left) / rect.width) * W
          const i = Math.round(((px - PAD.l) / (W - PAD.l - PAD.r)) * (points.length - 1))
          setHover(Math.max(0, Math.min(points.length - 1, i)))
        }}
      >
        <defs>
          <linearGradient id="pv-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
          </linearGradient>
        </defs>
        {yTicks.map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} stroke="var(--border)" strokeDasharray="2 4" />
            <text x={PAD.l - 8} y={y(v) + 4} textAnchor="end" className="fill-muted-foreground text-[10px]">
              {formatNumber(v / 1000, 1)}k
            </text>
          </g>
        ))}
        {xTicks.map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[10px]">
            {fmtDate(points[i][0])}
          </text>
        ))}
        <path d={area} fill="url(#pv-fill)" />
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" />
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={H - PAD.b} stroke="var(--muted-foreground)" strokeOpacity={0.4} />
            <circle cx={x(hover)} cy={y(points[hover][1])} r={4} fill="var(--foreground)" stroke="var(--background)" strokeWidth={2} />
          </g>
        )}
      </svg>
    </section>
  )
}
