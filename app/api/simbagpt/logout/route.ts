import { NextResponse } from 'next/server'
import { COOKIE } from '@/lib/simbagpt/auth'

export async function POST() {
  const res = NextResponse.json({ ok: true })
  res.cookies.delete(COOKIE)
  return res
}
