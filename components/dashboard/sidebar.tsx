import Link from 'next/link'
import { LionMark } from '@/components/lion-mark'
import { BarChart3, Globe2, Home, Landmark, LayoutDashboard, LineChart, LogOut, PieChart } from 'lucide-react'
import { logout } from '@/app/login/actions'

const items = [
  { href: '#overview', label: 'Dashboard', icon: LayoutDashboard },
  { href: '#portfolio', label: 'Portfolio', icon: PieChart },
  { href: '#markets', label: 'Markets', icon: BarChart3 },
  { href: '#fx', label: 'FX & Commodities', icon: Globe2 },
  { href: '#rates', label: 'Rates & Macro', icon: Landmark },
]

export function DashboardSidebar() {
  return (
    <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-sidebar lg:flex">
      <Link href="/" className="flex flex-col items-center gap-3 px-6 pb-6 pt-8">
        <LionMark className="size-24" />
        <span className="flex flex-col items-center">
          <span className="font-serif text-2xl font-semibold tracking-[0.3em] text-foreground">SIMBA</span>
          <span className="text-xs tracking-[0.5em] text-accent">FUND</span>
          <span className="sr-only">Simba Fund home</span>
        </span>
      </Link>
      <nav aria-label="Dashboard" className="flex-1 px-3">
        <ul className="flex flex-col gap-1">
          {items.map((item, i) => (
            <li key={item.href}>
              <a
                href={item.href}
                aria-current={i === 0 ? 'page' : undefined}
                className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground aria-[current=page]:bg-secondary aria-[current=page]:text-foreground"
              >
                <item.icon className="size-4" aria-hidden="true" />
                {item.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <div className="border-t border-border p-3">
        <Link
          href="/"
          className="flex items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
        >
          <Home className="size-4" aria-hidden="true" />
          Back to website
        </Link>
        <form action={logout}>
          <button
            type="submit"
            className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <LogOut className="size-4" aria-hidden="true" />
            Sign out
          </button>
        </form>
        <p className="flex items-center gap-2 px-3 pt-2 text-xs text-muted-foreground">
          <LineChart className="size-3.5" aria-hidden="true" />
          Paper portfolio only
        </p>
      </div>
    </aside>
  )
}
