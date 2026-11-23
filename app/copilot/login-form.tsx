'use client'
import { useState } from 'react'

export function LoginForm() {
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <form
      className="cp-card"
      onSubmit={async (e) => {
        e.preventDefault()
        setBusy(true)
        setErr('')
        const r = await fetch('/api/copilot/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) })
        if (r.ok) location.reload()
        else {
          setErr(((await r.json().catch(() => ({}))) as { error?: string }).error || 'Sign-in failed')
          setBusy(false)
        }
      }}
    >
      <h1>Sign in to Simba Copilot</h1>
      <p className="cp-muted">Admin access only. This is a separate, server-checked login.</p>
      <label className="cp-field">
        <span>Password</span>
        <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
      </label>
      {err && <p className="cp-err" role="alert">{err}</p>}
      <button className="cp-btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  )
}
