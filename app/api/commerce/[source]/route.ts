// Shared SIMBA AIR / PICN public-data proxy (FRED, OpenSky; no keys, no paid services). See lib/commerce/sources.mjs.
import { NextResponse } from 'next/server'
import { handle } from '@/lib/commerce/sources.mjs'

export const maxDuration = 60

export async function GET(req: Request, ctx: { params: Promise<{ source: string }> }) {
  const { source } = await ctx.params
  const { status, body, maxAge } = await handle(source, new URL(req.url).searchParams)
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': maxAge ? `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 4}` : 'no-store' },
  })
}
