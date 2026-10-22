import { cn } from '@/lib/utils'

function scale(values: number[], height: number, pad = 2) {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  return (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2)
}

export function Sparkline({
  values,
  positive,
  className,
}: {
  values: number[]
  positive: boolean
  className?: string
}) {
  const width = 80
  const height = 28
  const y = scale(values, height)
  const step = width / (values.length - 1)
  const d = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${(i * step).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={cn('h-7 w-20', positive ? 'text-up' : 'text-down', className)}
      aria-hidden="true"
    >
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  )
}

export function Donut({
  segments,
  label,
}: {
  segments: { value: number; color: string }[]
  label: string
}) {
  const r = 42
  const circumference = 2 * Math.PI * r
  const total = segments.reduce((s, x) => s + x.value, 0) || 1
  let offset = 0
  return (
    <svg viewBox="0 0 120 120" className="size-40 shrink-0 -rotate-90" role="img" aria-label={label}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="var(--secondary)" strokeWidth={16} />
      {segments
        .filter((s) => s.value > 0)
        .map((s, i) => {
          const len = (s.value / total) * circumference
          const el = (
            <circle
              key={i}
              cx="60"
              cy="60"
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={16}
              strokeDasharray={`${len} ${circumference - len}`}
              strokeDashoffset={-offset}
            />
          )
          offset += len
          return el
        })}
    </svg>
  )
}
