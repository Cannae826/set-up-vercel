export const SESSION_COOKIE = 'simba_session'
export const SESSION_MAX_AGE = 60 * 60 * 12

const encoder = new TextEncoder()

function toBase64Url(bytes: Uint8Array) {
  let binary = ''
  for (const b of bytes) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(value: string) {
  const binary = atob(value.replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(binary, (c) => c.charCodeAt(0))
}

// Falls back to a key derived from the admin credentials so only the two original
// SIMBA_ADMIN_* variables are required; changing the password signs everyone out.
function secret() {
  const explicit = process.env.SIMBA_SESSION_SECRET
  if (explicit) return explicit
  const user = process.env.SIMBA_ADMIN_USER
  const pass = process.env.SIMBA_ADMIN_PASSWORD
  return user && pass ? `simba:${user}:${pass}` : null
}

async function hmac(data: string, key: string) {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data)))
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

export async function createSessionToken(username: string) {
  const key = secret()
  if (!key) throw new Error('Login is not configured.')
  const payload = toBase64Url(
    encoder.encode(JSON.stringify({ u: username, exp: Date.now() + SESSION_MAX_AGE * 1000 })),
  )
  return `${payload}.${toBase64Url(await hmac(payload, key))}`
}

export async function verifySessionToken(token: string | undefined) {
  const key = secret()
  if (!key || !token) return null
  const [payload, signature] = token.split('.')
  if (!payload || !signature) return null
  try {
    if (!timingSafeEqual(fromBase64Url(signature), await hmac(payload, key))) return null
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as { u?: string; exp?: number }
    if (!data.u || !data.exp || data.exp < Date.now()) return null
    return { username: data.u }
  } catch {
    return null
  }
}

export async function credentialsMatch(username: string, password: string) {
  const expectedUser = process.env.SIMBA_ADMIN_USER
  const expectedPass = process.env.SIMBA_ADMIN_PASSWORD
  if (!expectedUser || !expectedPass) return false
  // Compare digests so the check takes the same time regardless of input length.
  const [a, b, c, d] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(username)),
    crypto.subtle.digest('SHA-256', encoder.encode(expectedUser)),
    crypto.subtle.digest('SHA-256', encoder.encode(password)),
    crypto.subtle.digest('SHA-256', encoder.encode(expectedPass)),
  ])
  const userOk = timingSafeEqual(new Uint8Array(a), new Uint8Array(b))
  const passOk = timingSafeEqual(new Uint8Array(c), new Uint8Array(d))
  return userOk && passOk
}

export function loginConfigured() {
  return Boolean(process.env.SIMBA_ADMIN_USER && process.env.SIMBA_ADMIN_PASSWORD)
}
