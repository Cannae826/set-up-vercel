// Space terminal: CelesTrak orbital elements (OMM JSON), normalised and cached. No keys, no paid services.
import { NextResponse } from 'next/server'
import { handle } from '@/lib/space/celestrak.mjs'

export const maxDuration = 60

export async function GET(_req: Request, ctx: { params: Promise<{ group: string }> }) {
  const { group } = await ctx.params
  const { status, body, maxAge } = await handle(group)
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': maxAge ? `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 6}` : 'no-store' },
  })
}
