import { formatNumber, formatSigned, toneClass, type DashboardData } from '@/lib/dashboard'
import { Donut } from './charts'

const COLORS: Record<string, string> = {
  Equities: '#e0a84e',
  'Fixed Income': '#6fae8a',
  Commodities: '#d9c9a3',
  Cash: '#b5653a',
}

export function Allocation({ portfolio }: { portfolio: DashboardData['portfolio'] }) {
  const equityTotal = portfolio.regions.reduce((s, r) => s + r.w, 0)
  return (
    <section aria-labelledby="allocation-title" className="flex flex-col gap-6 rounded-lg border border-border bg-card p-5">
      <h2 id="allocation-title" className="text-lg font-semibold">
        Asset allocation
      </h2>
      <div className="flex flex-wrap items-center gap-6">
        <div className="relative">
          <Donut
            label="Asset allocation: 60% equities, 30% fixed income, 10% commodities"
            segments={portfolio.allocation.map((a) => ({ value: a.w, color: COLORS[a.name] }))}
          />
          <p className="absolute inset-0 flex items-center justify-center text-lg font-semibold tabular-nums">
            ${formatNumber(portfolio.value / 1000, 1)}k
          </p>
        </div>
        <ul className="flex min-w-36 flex-1 flex-col gap-3 text-sm">
          {portfolio.allocation.map((a) => (
            <li key={a.name} className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2">
                <span className="size-2.5 rounded-full" style={{ backgroundColor: COLORS[a.name] }} aria-hidden="true" />
                {a.name}
              </span>
              <span className="tabular-nums text-muted-foreground">{a.w}%</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="text-sm font-medium">
          Regional exposure <span className="font-normal text-muted-foreground">(equities, 1M return)</span>
        </h3>
        <ul className="mt-3 flex flex-col gap-2.5">
          {portfolio.regions.map((r) => (
            <li key={r.name} className="grid grid-cols-[4.5rem_1fr_3rem_3.5rem] items-center gap-3 text-xs">
              <span className="text-muted-foreground">{r.name}</span>
              <span className="h-2 overflow-hidden rounded-full bg-secondary">
                <span
                  className="block h-full rounded-full bg-primary"
                  style={{ width: `${(r.w / equityTotal) * 100}%` }}
                />
              </span>
              <span className="text-right tabular-nums">{Math.round((r.w / equityTotal) * 100)}%</span>
              <span className={`text-right tabular-nums ${toneClass(r.ret1m)}`}>{formatSigned(r.ret1m, '%', 1)}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
