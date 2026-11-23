// Token and cost tracking without a database.
//
// - Every AI request is tagged "simba-copilot" in AI Gateway, so the gateway's own
//   records are the durable history (dashboard, and the spend report API on Pro).
// - This module keeps a small in-memory log for the page and enforces:
//     * a monthly budget (COPILOT_MONTHLY_BUDGET_USD, default $5), using the gateway
//       spend report when available, otherwise this instance's log;
//     * a per-user hourly request limit (COPILOT_MAX_REQUESTS_PER_HOUR, default 30).
// - In-memory state is per server instance and resets on redeploy. The hard,
//   cross-instance cap is the prepaid AI Gateway credit balance: keep auto top-up off.

import 'server-only'
import { gateway } from 'ai'
import { cached } from './cache'

export const TAG = 'simba-copilot'

export interface UsageRecord {
  at: string
  user: string
  model: string
  inputTokens: number
  outputTokens: number
  costUsd: number
  costSource: 'gateway' | 'estimate'
  cached: boolean
}

const log: UsageRecord[] = []
const pending = new Map<string, number>() // reservation id -> reserved USD
const hits = new Map<string, number[]>() // user -> request timestamps

export const budgetUsd = () => Number(process.env.COPILOT_MONTHLY_BUDGET_USD || 5)
const perHour = () => Number(process.env.COPILOT_MAX_REQUESTS_PER_HOUR || 30)

const monthStart = () => new Date().toISOString().slice(0, 8) + '01'
const today = () => new Date().toISOString().slice(0, 10)

function localMonthSpend() {
  const m = monthStart()
  return log.filter((r) => r.at >= m).reduce((s, r) => s + r.costUsd, 0)
}

/** Month-to-date spend for Copilot-tagged requests from AI Gateway (Pro/Enterprise only). */
async function gatewayMonthSpend(): Promise<{ usd: number; inputTokens: number; outputTokens: number; requests: number } | null> {
  try {
    return await cached('gw:spend', 5 * 60_000, async () => {
      const r = await gateway.getSpendReport({ startDate: monthStart(), endDate: today(), groupBy: 'model', tags: [TAG] })
      return r.results.reduce(
        (a, x) => ({
          usd: a.usd + x.totalCost,
          inputTokens: a.inputTokens + (x.inputTokens ?? 0),
          outputTokens: a.outputTokens + (x.outputTokens ?? 0),
          requests: a.requests + (x.requestCount ?? 0),
        }),
        { usd: 0, inputTokens: 0, outputTokens: 0, requests: 0 },
      )
    })
  } catch {
    return null
  }
}

async function credits(): Promise<{ balance: number; totalUsed: number } | null> {
  try {
    return await cached('gw:credits', 5 * 60_000, async () => {
      const c = await gateway.getCredits()
      return { balance: Number(c.balance), totalUsed: Number(c.totalUsed) }
    })
  } catch {
    return null
  }
}

export type Reservation = { ok: true; id: string } | { ok: false; status: 402 | 429; error: string }

/** Check limits and hold the worst-case cost of one request until it settles. */
export async function reserve(user: string, worstCaseUsd: number): Promise<Reservation> {
  const now = Date.now()
  const recent = (hits.get(user) ?? []).filter((t) => now - t < 3_600_000)
  if (recent.length >= perHour()) return { ok: false, status: 429, error: `Hourly limit reached (${perHour()} AI requests). Try again later.` }

  const report = await gatewayMonthSpend()
  // Synchronous from here on, so concurrent requests on this instance can't both pass.
  const spent = Math.max(report?.usd ?? 0, localMonthSpend())
  const held = [...pending.values()].reduce((a, b) => a + b, 0)
  if (spent + held + worstCaseUsd > budgetUsd())
    return { ok: false, status: 402, error: `Monthly AI budget of $${budgetUsd().toFixed(2)} reached ($${spent.toFixed(4)} spent). Raise COPILOT_MONTHLY_BUDGET_USD to continue.` }

  recent.push(now)
  hits.set(user, recent)
  const id = crypto.randomUUID()
  pending.set(id, worstCaseUsd)
  return { ok: true, id }
}

export function settle(id: string, rec?: UsageRecord) {
  pending.delete(id)
  if (rec) {
    log.push(rec)
    if (log.length > 500) log.shift()
  }
}

export function recordCacheHit(rec: UsageRecord) {
  log.push(rec)
  if (log.length > 500) log.shift()
}

export async function usageSummary() {
  const [report, bal] = await Promise.all([gatewayMonthSpend(), credits()])
  const m = monthStart()
  const mine = log.filter((r) => r.at >= m)
  const local = mine.reduce(
    (a, r) => ({ usd: a.usd + r.costUsd, inputTokens: a.inputTokens + r.inputTokens, outputTokens: a.outputTokens + r.outputTokens, requests: a.requests + (r.cached ? 0 : 1) }),
    { usd: 0, inputTokens: 0, outputTokens: 0, requests: 0 },
  )
  return {
    budgetUsd: budgetUsd(),
    perHourLimit: perHour(),
    month: m.slice(0, 7),
    gateway: report, // null when the spend report API isn't available on the plan
    credits: bal,
    instance: local, // since this server instance started
    spentUsd: Math.max(report?.usd ?? 0, local.usd),
    recent: log.slice(-20).reverse(),
  }
}
