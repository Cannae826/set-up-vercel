import { formatNumber, formatSigned, toneClass, type Perf } from '@/lib/dashboard'

export function PerfTable({
  id,
  title,
  rows,
  digits = 2,
}: {
  id: string
  title: string
  rows: Perf[]
  digits?: number
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="rounded-lg border border-border bg-card">
      <h2 id={`${id}-title`} className="px-5 pb-3 pt-5 text-lg font-semibold">
        {title}
      </h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-y border-border text-xs text-muted-foreground">
              <th scope="col" className="px-5 py-2 text-left font-medium">
                Instrument
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Last
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                1D
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                1W
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                1M
              </th>
              <th scope="col" className="px-5 py-2 text-right font-medium">
                1Y
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.symbol} className="border-b border-border/60 last:border-0 hover:bg-secondary/50">
                <th scope="row" className="px-5 py-2.5 text-left font-normal">
                  <span className="block">{r.name}</span>
                  <span className="block text-xs text-muted-foreground">{r.symbol}</span>
                </th>
                <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(r.last, digits)}</td>
                {[r.d1, r.w1, r.m1].map((v, i) => (
                  <td key={i} className={`px-3 py-2.5 text-right tabular-nums ${toneClass(v)}`}>
                    {formatSigned(v)}
                  </td>
                ))}
                <td className={`px-5 py-2.5 text-right tabular-nums ${r.y1 === null ? 'text-muted-foreground' : toneClass(r.y1)}`}>
                  {r.y1 === null ? '—' : formatSigned(r.y1)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
