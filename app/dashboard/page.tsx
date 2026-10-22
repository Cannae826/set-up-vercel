import type { Metadata } from 'next'
import { Allocation } from '@/components/dashboard/allocation'
import { PerfTable } from '@/components/dashboard/perf-table'
import { PortfolioOverview } from '@/components/dashboard/portfolio-overview'
import { RatesPanel } from '@/components/dashboard/rates-panel'
import { DashboardSidebar } from '@/components/dashboard/sidebar'
import { TickerStrip } from '@/components/dashboard/ticker-strip'
import { LionMark } from '@/components/lion-mark'
import { dashboard } from '@/lib/dashboard'

export const metadata: Metadata = {
  title: 'Dashboard — Simba Fund',
  description: 'Simba Fund global macro intelligence terminal: paper portfolio, markets, FX and US rates.',
}

export default function DashboardPage() {
  const asOf = new Date(`${dashboard.asOf}T00:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  })

  return (
    <div className="terminal flex min-h-screen bg-background text-foreground">
      <DashboardSidebar />
      <main id="overview" className="flex min-w-0 flex-1 flex-col gap-4 p-4 md:p-6">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-4">
          <div className="flex items-center gap-4">
            <LionMark className="size-12 lg:hidden" />
            <div>
              <h1 className="font-serif text-3xl font-semibold tracking-wide text-accent md:text-4xl">SIMBA FUND</h1>
              <p className="mt-1 text-xs uppercase tracking-[0.28em] text-muted-foreground">
                Global macro intelligence terminal
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-muted-foreground">
            <p>
              Closing data · <span className="font-medium text-foreground">{asOf}</span>
            </p>
            <p>Yahoo Finance & FRED snapshot</p>
          </div>
        </header>

        <TickerStrip ticks={dashboard.strip} />

        <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <PortfolioOverview portfolio={dashboard.portfolio} />
          <Allocation portfolio={dashboard.portfolio} />
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <div id="markets" className="xl:col-span-2">
            <PerfTable id="markets-table" title="Global markets" rows={dashboard.markets} />
          </div>
          <RatesPanel curve={dashboard.curve} macro={dashboard.macro} />
        </div>

        <div id="fx" className="grid gap-4 lg:grid-cols-2">
          <PerfTable id="fx-table" title="FX" rows={dashboard.fx} digits={4} />
          <PerfTable id="commodities-table" title="Commodities" rows={dashboard.commodities} />
        </div>

        <footer className="pt-2 text-xs text-muted-foreground">
          Paper portfolio for research only — not investment advice. Prices: {dashboard.source}.
        </footer>
      </main>
    </div>
  )
}
