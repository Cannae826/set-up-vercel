// Headlines straight from Finnhub — no LLM involved.
import type { NextRequest } from 'next/server'
import { requireUser } from '@/lib/simbagpt/auth'
import { getCompanyNews, getNews, NEWS_CATEGORIES, type NewsCategory } from '@/lib/simbagpt/finnhub'

export async function GET(req: NextRequest) {
  const auth = await requireUser()
  if (auth instanceof Response) return auth
  const p = req.nextUrl.searchParams
  const symbol = p.get('symbol')
  if (symbol) {
    if (!/^[A-Za-z0-9.\-]{1,10}$/.test(symbol)) return Response.json({ error: 'Invalid symbol' }, { status: 400 })
    return Response.json(await getCompanyNews(symbol), { headers: { 'Cache-Control': 'private, no-store' } })
  }
  const cat = (p.get('category') || 'general') as NewsCategory
  if (!NEWS_CATEGORIES.includes(cat)) return Response.json({ error: 'Unknown category' }, { status: 400 })
  return Response.json(await getNews(cat), { headers: { 'Cache-Control': 'private, no-store' } })
}
