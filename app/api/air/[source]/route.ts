// SIMBA AIR live aviation data (adsb.lol, airplanes.live fallback, optional OpenSky; aviation news RSS).
// Responses are CDN-cached briefly so all viewers share one upstream snapshot. See lib/air/feeds.mjs.
import { NextResponse } from 'next/server'
import { handle } from '@/lib/air/feeds.mjs'

export const maxDuration = 60

export async function GET(req: Request, ctx: { params: Promise<{ source: string }> }) {
  const { source } = await ctx.params
  const { status, body, maxAge } = await handle(source, new URL(req.url).searchParams)
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': maxAge ? `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 2}` : 'no-store' },
  })
}
