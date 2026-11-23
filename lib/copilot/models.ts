// The two models Simba Copilot can use, both through Vercel AI Gateway.
// Override the IDs with COPILOT_GPT_MODEL / COPILOT_CLAUDE_MODEL without code changes.

import 'server-only'
import { cached } from './cache'

export type ModelKey = 'gpt' | 'claude'

// USD per 1M tokens, from https://ai-gateway.vercel.sh/v1/models (checked 2026-11-23).
// Used only as a fallback when the live price list can't be read.
const FALLBACK_PRICES: Record<string, { input: number; output: number }> = {
  'openai/gpt-6-luna': { input: 0.1, output: 0.5 },
  'anthropic/claude-haiku-5.5': { input: 0.1, output: 0.5 },
}
// Unknown model and no live price: assume an expensive one so the budget check stays safe.
const CONSERVATIVE = { input: 5, output: 25 }

export function modelId(key: ModelKey): string {
  return key === 'claude'
    ? process.env.COPILOT_CLAUDE_MODEL || 'anthropic/claude-haiku-5.5'
    : process.env.COPILOT_GPT_MODEL || 'openai/gpt-6-luna'
}

export const MODEL_LABELS: Record<ModelKey, string> = { gpt: 'GPT', claude: 'Claude' }

type Price = { input: number; output: number; source: 'live' | 'fallback' | 'conservative' }

/** Price per 1M tokens. Reads the gateway's public model list once a day. */
export async function priceFor(id: string): Promise<Price> {
  try {
    const list = await cached('gw:models', 24 * 60 * 60_000, async () => {
      const r = await fetch('https://ai-gateway.vercel.sh/v1/models', { signal: AbortSignal.timeout(5000), cache: 'no-store' })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      const j = (await r.json()) as { data: { id: string; pricing?: { input?: string; output?: string } }[] }
      return Object.fromEntries(
        j.data
          .filter((m) => m.pricing?.input && m.pricing?.output)
          .map((m) => [m.id, { input: Math.round(Number(m.pricing!.input) * 1e10) / 1e4, output: Math.round(Number(m.pricing!.output) * 1e10) / 1e4 }]),
      ) as Record<string, { input: number; output: number }>
    })
    if (list[id]) return { ...list[id], source: 'live' }
  } catch {
    /* fall through */
  }
  return FALLBACK_PRICES[id] ? { ...FALLBACK_PRICES[id], source: 'fallback' } : { ...CONSERVATIVE, source: 'conservative' }
}

export function costUsd(price: { input: number; output: number }, inputTokens: number, outputTokens: number) {
  return (inputTokens * price.input + outputTokens * price.output) / 1e6
}
