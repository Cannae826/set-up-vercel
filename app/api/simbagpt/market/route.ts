// Market figures straight from FRED and Finnhub — no LLM involved.
import type { NextRequest } from 'next/server'
import { requireUser } from '@/lib/simbagpt/auth'
import { getQuote, getQuotes } from '@/lib/simbagpt/finnhub'
import { getMacro, getTreasuries } from '@/lib/simbagpt/fred'

export async function GET(req: NextRequest) {
  const auth = await requireUser()
  if (auth instanceof Response) return auth
  const symbol = req.nextUrl.searchParams.get('symbol')
  if (symbol) {
    if (!/^[A-Za-z0-9.:\-]{1,20}$/.test(symbol)) return Response.json({ error: 'Invalid symbol' }, { status: 400 })
    return Response.json({ quote: await getQuote(symbol) }, { headers: { 'Cache-Control': 'private, no-store' } })
  }
  const [tre, macro, equities] = await Promise.all([getTreasuries(), getMacro(), getQuotes()])
  return Response.json(
    { rates: tre.rates, curve: tre.curve, macro, equities, retrievedAt: new Date().toISOString() },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
