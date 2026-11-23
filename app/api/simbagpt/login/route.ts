import { NextResponse, type NextRequest } from 'next/server'
import { authConfigured, checkPassword, COOKIE, loginBlocked, makeSession, noteLoginFailure } from '@/lib/simbagpt/auth'

export async function POST(req: NextRequest) {
  if (!authConfigured()) return NextResponse.json({ error: 'SimbaGPT login is not configured on the server.' }, { status: 503 })
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  if (loginBlocked(ip)) return NextResponse.json({ error: 'Too many attempts. Wait 15 minutes.' }, { status: 429 })
  const body = (await req.json().catch(() => ({}))) as { password?: unknown }
  if (typeof body.password !== 'string' || !checkPassword(body.password)) {
    noteLoginFailure(ip)
    return NextResponse.json({ error: 'Wrong password.' }, { status: 401 })
  }
  const s = makeSession('admin')
  const res = NextResponse.json({ ok: true })
  res.cookies.set(COOKIE, s.value, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: s.maxAge })
  return res
}
