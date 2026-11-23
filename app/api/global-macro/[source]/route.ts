// Global Macro public-data proxy: official free sources, cached in memory and at the CDN.
// No API keys, no paid services, no AI calls. See lib/global-macro/sources.mjs.
import { NextResponse } from 'next/server'
import { handle } from '@/lib/global-macro/sources.mjs'

export const maxDuration = 60

export async function GET(req: Request, ctx: { params: Promise<{ source: string }> }) {
  const { source } = await ctx.params
  const { status, body, maxAge } = (await handle(source, new URL(req.url).searchParams))
  return NextResponse.json(body, {
    status,
    headers: {
      'Cache-Control': maxAge ? `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 4}` : 'no-store',
    },
  })
}
