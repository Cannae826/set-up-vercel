import type { Freshness } from './types'

const DAY = 86_400_000

/** Age in calendar days between an observation date (YYYY-MM-DD or ISO) and now. */
export function ageDays(observedAt: string, now = Date.now()): number {
  const t = Date.parse(observedAt.length === 10 ? observedAt + 'T00:00:00Z' : observedAt)
  return (now - t) / DAY
}

/** Weekdays strictly after `from` up to and including `to` (UTC dates). */
export function businessDaysBetween(from: string, to: Date): number {
  const d = new Date(from.slice(0, 10) + 'T00:00:00Z')
  const end = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate())
  let n = 0
  while (d.getTime() < end) {
    d.setUTCDate(d.getUTCDate() + 1)
    const w = d.getUTCDay()
    if (w !== 0 && w !== 6) n++
  }
  return n
}

/**
 * Daily FRED series (Treasury yields, fed funds). FRED posts day D during D+1 or D+2,
 * so on a Monday the newest point is normally Thursday's or Friday's.
 * Holidays aren't modelled, so a holiday can show one extra 'delayed' day.
 */
export function dailyFreshness(observedAt: string, now = Date.now()): Freshness {
  const b = businessDaysBetween(observedAt, new Date(now))
  if (b <= 2) return 'fresh'
  if (b <= 5) return 'delayed'
  return 'stale'
}

/** Monthly macro series dated the 1st of the month, released ~4–6 weeks after month end. */
export function monthlyFreshness(observedAt: string, now = Date.now()): Freshness {
  const d = ageDays(observedAt, now)
  if (d <= 80) return 'fresh'
  if (d <= 110) return 'delayed'
  return 'stale'
}

/** Exchange quotes: fresh if under 20 minutes old, otherwise a delayed or last-close print. */
export function quoteFreshness(observedAt: string, now = Date.now()): Freshness {
  const mins = (now - Date.parse(observedAt)) / 60_000
  if (mins <= 20) return 'fresh'
  if (mins <= 4 * 24 * 60) return 'delayed' // last close over a weekend / holiday
  return 'stale'
}
