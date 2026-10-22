import { ArrowDown, ArrowUp } from 'lucide-react'
import { formatNumber, formatSigned, toneClass, type Tick } from '@/lib/dashboard'
import { Sparkline } from './charts'

export function TickerStrip({ ticks }: { ticks: Tick[] }) {
  return (
    <section aria-label="Market snapshot" className="overflow-hidden rounded-lg border border-border">
      <ul className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4 xl:grid-cols-8">
        {ticks.map((t) => {
          const up = t.change >= 0
          const change = t.kind === 'bps' ? formatSigned(t.change, ' bps', 0) : formatSigned(t.change)
          return (
            <li key={t.symbol} className="flex items-center justify-between gap-2 bg-card px-4 py-3">
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{t.label}</p>
                <p className="mt-1 text-base font-semibold tabular-nums">
                  {formatNumber(t.value)}
                  {t.kind === 'bps' ? '%' : ''}
                </p>
                <p className={`flex items-center gap-0.5 text-xs tabular-nums ${toneClass(t.change)}`}>
                  {up ? <ArrowUp className="size-3" aria-hidden="true" /> : <ArrowDown className="size-3" aria-hidden="true" />}
                  {change}
                </p>
              </div>
              <Sparkline values={t.spark} positive={up} className="hidden sm:block" />
            </li>
          )
        })}
      </ul>
    </section>
  )
}
