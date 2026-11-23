// Server-side access control for Simba Copilot (admin-only to start).
// A password from COPILOT_ADMIN_PASSWORD exchanges for an HMAC-signed, httpOnly
// session cookie (secret: COPILOT_SESSION_SECRET). If either is missing, Copilot
// stays locked. This is independent of the terminal's browser-only demo login.

import 'server-only'
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'

export const COOKIE = 'simba_copilot'
const MAX_AGE = 12 * 60 * 60 // 12 hours

const secret = () => process.env.COPILOT_SESSION_SECRET || ''
export const authConfigured = () => !!process.env.COPILOT_ADMIN_PASSWORD && secret().length >= 32

const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url')
const sign = (payload: string) => createHmac('sha256', secret()).update(payload).digest('base64url')

function safeEqual(a: string, b: string) {
  const x = createHash('sha256').update(a).digest()
  const y = createHash('sha256').update(b).digest()
  return timingSafeEqual(x, y)
}

export function checkPassword(password: string) {
  return authConfigured() && safeEqual(password, process.env.COPILOT_ADMIN_PASSWORD as string)
}

export function makeSession(user = 'admin') {
  const payload = b64(JSON.stringify({ u: user, exp: Math.floor(Date.now() / 1000) + MAX_AGE }))
  return { value: `${payload}.${sign(payload)}`, maxAge: MAX_AGE }
}

export function readSession(token: string | undefined): { user: string } | null {
  if (!token || !authConfigured()) return null
  const [payload, sig] = token.split('.')
  if (!payload || !sig || !safeEqual(sig, sign(payload))) return null
  try {
    const { u, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString())
    if (typeof u !== 'string' || typeof exp !== 'number' || exp < Date.now() / 1000) return null
    return { user: u }
  } catch {
    return null
  }
}

export async function currentUser() {
  return readSession((await cookies()).get(COOKIE)?.value)
}

/** For route handlers: returns the user or a 401 Response. */
export async function requireUser(): Promise<{ user: string } | Response> {
  const s = await currentUser()
  return s ?? Response.json({ error: 'Sign in to Simba Copilot first.' }, { status: 401 })
}

// Simple login throttle: 5 failures per IP per 15 minutes (per instance).
const fails = new Map<string, number[]>()
export function loginBlocked(ip: string) {
  const now = Date.now()
  const list = (fails.get(ip) ?? []).filter((t) => now - t < 15 * 60_000)
  fails.set(ip, list)
  return list.length >= 5
}
export function noteLoginFailure(ip: string) {
  fails.set(ip, [...(fails.get(ip) ?? []), Date.now()])
}
