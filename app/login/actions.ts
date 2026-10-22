'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  SESSION_COOKIE,
  SESSION_MAX_AGE,
  createSessionToken,
  credentialsMatch,
  loginConfigured,
} from '@/lib/session'

export type LoginState = { error?: string; username?: string }

function safeNext(value: FormDataEntryValue | null) {
  const next = typeof value === 'string' ? value : ''
  return next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get('username') ?? '').trim().slice(0, 100)
  const password = String(formData.get('password') ?? '').slice(0, 200)

  if (!loginConfigured()) {
    return { username, error: 'Login isn’t set up yet. Add SIMBA_ADMIN_USER and SIMBA_ADMIN_PASSWORD.' }
  }
  if (!username || !password) {
    return { username, error: 'Enter your username and password.' }
  }
  if (!(await credentialsMatch(username, password))) {
    return { username, error: 'That username and password don’t match.' }
  }

  const jar = await cookies()
  jar.set(SESSION_COOKIE, await createSessionToken(username), {
    httpOnly: true,
    secure: process.env.SIMBA_SECURE_COOKIES !== '0',
    sameSite: 'none',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  })
  redirect(safeNext(formData.get('next')))
}

export async function logout() {
  const jar = await cookies()
  jar.delete(SESSION_COOKIE)
  redirect('/login')
}
