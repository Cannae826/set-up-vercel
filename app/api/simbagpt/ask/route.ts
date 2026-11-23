// The only route that calls an LLM — and only when the user asks a question.
import { z } from 'zod'
import { ask } from '@/lib/simbagpt/ask'
import { requireUser } from '@/lib/simbagpt/auth'
import { NEWS_CATEGORIES } from '@/lib/simbagpt/finnhub'

export const maxDuration = 60

const Body = z.object({
  question: z.string().trim().min(3).max(600),
  model: z.enum(['gpt', 'claude']),
  category: z.enum(NEWS_CATEGORIES).default('general'),
  includeNews: z.boolean().default(true),
  includeMarket: z.boolean().default(true),
  symbol: z.string().regex(/^[A-Za-z0-9.\-]{1,10}$/).optional().or(z.literal('').transform(() => undefined)),
})

export async function POST(req: Request) {
  const auth = await requireUser()
  if (auth instanceof Response) return auth
  const parsed = Body.safeParse(await req.json().catch(() => null))
  if (!parsed.success) return Response.json({ error: 'Invalid request: ' + parsed.error.issues.map((i) => i.path.join('.') + ' ' + i.message).join('; ') }, { status: 400 })
  const r = await ask(parsed.data, auth.user)
  if (!r.ok) return Response.json({ error: r.error }, { status: r.status })
  return Response.json(r, { headers: { 'Cache-Control': 'private, no-store' } })
}
