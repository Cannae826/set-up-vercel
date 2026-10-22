import type { DashboardData } from '@/lib/dashboard'

const W = 420
const H = 180
const PAD = { l: 36, r: 12, t: 12, b: 24 }

export function RatesPanel({ curve, macro }: { curve: DashboardData['curve']; macro: DashboardData['macro'] }) {
  const all = curve.flatMap((c) => [c.y, c.m1])
  const min = Math.floor(Math.min(...all) * 4) / 4 - 0.25
  const max = Math.ceil(Math.max(...all) * 4) / 4 + 0.25
  const x = (i: number) => PAD.l + (i / (curve.length - 1)) * (W - PAD.l - PAD.r)
  const y = (v: number) => PAD.t + (1 - (v - min) / (max - min)) * (H - PAD.t - PAD.b)
  const path = (key: 'y' | 'm1') => curve.map((c, i) => `${i ? 'L' : 'M'}${x(i)},${y(c[key])}`).join(' ')
  const ticks = Array.from({ length: 4 }, (_, i) => min + ((max - min) * i) / 3)

  const kpis = [
    { label: 'Fed funds', value: `${macro.fedFunds.toFixed(2)}%` },
    { label: '2s10s spread', value: `${Math.round(macro.t10y2y * 100)} bps` },
    { label: '10Y breakeven', value: `${macro.breakeven10y.toFixed(2)}%` },
    { label: 'HY OAS', value: `${macro.hySpread.toFixed(2)}%` },
    { label: 'CPI YoY', value: `${macro.cpiYoY.toFixed(1)}%` },
    { label: 'Unemployment', value: `${macro.unrate.toFixed(1)}%` },
  ]

  return (
    <section id="rates" aria-labelledby="rates-title" className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="rates-title" className="text-lg font-semibold">
          US Treasury curve
        </h2>
        <p className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-cyan" aria-hidden="true" /> Today
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 border-t border-dashed border-muted-foreground" aria-hidden="true" /> 1M ago
          </span>
        </p>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Treasury yields: ${curve.map((c) => `${c.tenor} ${c.y.toFixed(2)}%`).join(', ')}`}
      >
        {ticks.map((t) => (
          <g key={t}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} stroke="var(--border)" strokeDasharray="2 4" />
            <text x={PAD.l - 6} y={y(t) + 3} textAnchor="end" className="fill-muted-foreground text-[10px]">
              {t.toFixed(1)}
            </text>
          </g>
        ))}
        <path d={path('m1')} fill="none" stroke="var(--muted-foreground)" strokeDasharray="4 4" strokeWidth={1.5} />
        <path d={path('y')} fill="none" stroke="var(--cyan)" strokeWidth={2} />
        {curve.map((c, i) => (
          <g key={c.tenor}>
            <circle cx={x(i)} cy={y(c.y)} r={3} fill="var(--cyan)" />
            <text x={x(i)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[10px]">
              {c.tenor}
            </text>
          </g>
        ))}
      </svg>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md bg-border sm:grid-cols-3">
        {kpis.map((k) => (
          <div key={k.label} className="bg-secondary px-3 py-2.5">
            <dt className="text-xs text-muted-foreground">{k.label}</dt>
            <dd className="text-base font-semibold tabular-nums">{k.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted-foreground">FRED data as of {macro.asOf}; CPI as of {macro.cpiDate.slice(0, 7)}.</p>
    </section>
  )
}
