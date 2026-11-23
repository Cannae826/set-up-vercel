// One question → one model call. The server fetches the data first (cached, no LLM),
// hands the model a compact numbered source list, and asks for a cited answer.
// No tools, no agent loop, no model-to-model calls.

import 'server-only'
import { createHash } from 'node:crypto'
import { generateText } from 'ai'
import { cacheGet, cacheSet } from './cache'
import { getCompanyNews, getNews, getQuotes, type NewsCategory } from './finnhub'
import { getMacro, getTreasuries } from './fred'
import { costUsd, modelId, priceFor, type ModelKey } from './models'
import { recordCacheHit, reserve, settle, TAG } from './usage'
import type { DataPoint, Headline } from './types'

export interface AskInput {
  question: string
  model: ModelKey
  category: NewsCategory
  includeNews: boolean
  includeMarket: boolean
  symbol?: string
}

export interface Source {
  ref: string // "N1", "D3"
  kind: 'news' | 'data'
  title: string
  source: string
  url: string
  time: string | null // publication or observation time
  retrievedAt: string
  freshness?: string
}

const MAX_OUTPUT_TOKENS = 700
const ANSWER_TTL = 15 * 60_000

const INSTRUCTIONS = `You are Simba Copilot, a concise markets analyst for an investment team.
Use ONLY the numbered sources provided. Cite every fact inline like [N2] or [D4]. If the sources don't cover something, say so; never invent numbers, dates or events.
Default structure (skip parts that don't apply):
**What happened** – facts with citations.
**Why it matters** – your interpretation, labelled as interpretation.
**Transmission** – how it moves rates, equities, FX or crypto.
**Risks / scenarios** – forward-looking, labelled as scenarios, not predictions.
Mention when data is delayed or stale. Under 250 words. No trade recommendations.`

const fmtTime = (iso: string | null) => (iso ? iso.replace('T', ' ').replace(/:\d\d\.\d+Z$|:\d\dZ$/, 'Z') : 'n/a')

function dataLine(ref: string, d: DataPoint) {
  if (d.value == null) return `[${ref}] ${d.label}: UNAVAILABLE (${d.note})`
  const v = d.unit === '%' ? `${d.value}%` : d.unit === 'bp' ? `${d.value}bp` : `$${d.value}`
  const ch = d.change == null ? '' : d.unit === 'USD' ? ` chg ${d.change} (${d.changePct ?? '?'}%)` : ` chg ${d.change}bp`
  return `[${ref}] ${d.label} ${v}${ch}; observed ${fmtTime(d.observedAt)}; ${d.freshness}; ${d.source}`
}

function newsLine(ref: string, h: Headline) {
  const summary = h.summary ? ` — ${h.summary.slice(0, 220)}` : ''
  return `[${ref}] ${h.source}, ${fmtTime(h.publishedAt)}: ${h.headline}${summary}`
}

export async function gatherSources(input: AskInput) {
  const sources: Source[] = []
  const lines: string[] = []

  const [news, company, tre, macro, quotes] = await Promise.all([
    input.includeNews ? getNews(input.category, 8) : null,
    input.symbol ? getCompanyNews(input.symbol, 6) : null,
    input.includeMarket ? getTreasuries() : null,
    input.includeMarket ? getMacro() : null,
    input.includeMarket ? getQuotes() : null,
  ])

  let n = 0
  for (const res of [company, news]) {
    if (!res) continue
    if (res.status !== 'ok') lines.push(`(${res.provider} ${res.category} unavailable: ${res.error})`)
    for (const h of res.items) {
      const ref = `N${++n}`
      lines.push(newsLine(ref, h))
      sources.push({ ref, kind: 'news', title: h.headline, source: h.source, url: h.url, time: h.publishedAt, retrievedAt: res.retrievedAt })
    }
  }
  let d = 0
  const points = [...(tre?.rates ?? []), ...(tre?.curve ?? []), ...(macro ?? []), ...(quotes ?? [])]
  for (const p of points) {
    const ref = `D${++d}`
    lines.push(dataLine(ref, p))
    sources.push({ ref, kind: 'data', title: p.label, source: p.source, url: p.sourceUrl, time: p.observedAt, retrievedAt: p.retrievedAt, freshness: p.freshness })
  }
  return { sources, context: lines.join('\n') }
}

export type AskResult =
  | {
      ok: true
      answer: string
      model: string
      sources: Source[]
      usage: { inputTokens: number; outputTokens: number; costUsd: number; costSource: 'gateway' | 'estimate' }
      cached: boolean
      answeredAt: string
    }
  | { ok: false; status: number; error: string }

function gatewayCost(meta: unknown): number | null {
  const g = (meta as { gateway?: Record<string, unknown> } | undefined)?.gateway
  const c = g?.cost ?? g?.totalCost
  const n = typeof c === 'string' || typeof c === 'number' ? Number(c) : NaN
  return Number.isFinite(n) ? n : null
}

export async function ask(input: AskInput, user: string): Promise<AskResult> {
  const id = modelId(input.model)
  const { sources, context } = await gatherSources(input)
  if (!sources.length) return { ok: false, status: 503, error: 'No market data or news could be retrieved, so there is nothing to analyse. Check the provider status above.' }

  const prompt = `Sources (retrieved ${new Date().toISOString().slice(0, 16)}Z):\n${context}\n\nQuestion: ${input.question}`

  // Same question on the same data within 15 minutes → reuse the answer, no new tokens.
  const key = 'ans:' + createHash('sha256').update(id + '\n' + prompt.replace(/^Sources \(retrieved [^)]*\)/, '')).digest('hex')
  const hit = cacheGet<Extract<AskResult, { ok: true }>>(key, ANSWER_TTL)
  if (hit) {
    recordCacheHit({ at: new Date().toISOString(), user, model: id, inputTokens: 0, outputTokens: 0, costUsd: 0, costSource: 'estimate', cached: true })
    return { ...hit, cached: true, usage: { ...hit.usage, costUsd: 0, inputTokens: 0, outputTokens: 0 } }
  }

  const price = await priceFor(id)
  const estInput = Math.ceil((INSTRUCTIONS.length + prompt.length) / 3) // generous chars→tokens
  const worst = costUsd(price, estInput, MAX_OUTPUT_TOKENS)
  const r = await reserve(user, worst)
  if (!r.ok) return { ok: false, status: r.status, error: r.error }

  try {
    const res = await generateText({
      model: id,
      instructions: INSTRUCTIONS,
      prompt,
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      maxRetries: 1,
      timeout: 45_000,
      providerOptions: { gateway: { user, tags: [TAG] } },
    })
    const inputTokens = res.totalUsage.inputTokens ?? 0
    const outputTokens = res.totalUsage.outputTokens ?? 0
    const reported = gatewayCost(res.providerMetadata)
    const cost = reported ?? costUsd(price, inputTokens, outputTokens)
    const costSource: 'gateway' | 'estimate' = reported != null ? 'gateway' : 'estimate'
    const answeredAt = new Date().toISOString()
    settle(r.id, { at: answeredAt, user, model: id, inputTokens, outputTokens, costUsd: cost, costSource, cached: false })

    // Only return sources the answer actually cites (keeps the UI focused).
    const cited = new Set([...res.text.matchAll(/\[([ND]\d+)\]/g)].map((m) => m[1]))
    const used = sources.filter((s) => cited.has(s.ref))
    const out = { ok: true as const, answer: res.text, model: id, sources: used.length ? used : sources, usage: { inputTokens, outputTokens, costUsd: cost, costSource }, cached: false, answeredAt }
    cacheSet(key, out)
    return out
  } catch (e) {
    // Rejected before any generation (bad key, bad request, unknown model, policy,
    // rate limit) → nothing was billed. Otherwise count the worst case to stay safe.
    const err = e as { name?: string; statusCode?: number; lastError?: { name?: string; statusCode?: number } }
    const name = err.lastError?.name ?? err.name ?? ''
    const status = err.lastError?.statusCode ?? err.statusCode
    const unbilled =
      /Gateway(Authentication|InvalidRequest|ModelNotFound|AccessPolicyDenied|Forbidden|RateLimit|NotFound)Error/.test(name) ||
      (status != null && status >= 400 && status < 500) ||
      // Inside Next.js the same failures can surface as a generic GatewayError.
      /unauthenticated|api key|invalid request|model not found|forbidden|rate limit/i.test((e as Error).message ?? '')
    const billed = !unbilled
    settle(r.id, { at: new Date().toISOString(), user, model: id, inputTokens: 0, outputTokens: 0, costUsd: billed ? worst : 0, costSource: 'estimate', cached: false })
    const msg = (e as Error).message || 'Model request failed'
    return { ok: false, status: 502, error: `AI request failed: ${msg}` }
  }
}
