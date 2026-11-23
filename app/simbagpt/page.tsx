import type { Metadata } from 'next'
import { authConfigured, currentUser } from '@/lib/simbagpt/auth'
import { SimbaGPTApp } from './simbagpt-app'
import { LoginForm } from './login-form'
import './simbagpt.css'

export const metadata: Metadata = {
  title: 'SimbaGPT — Simba Fund',
  robots: { index: false, follow: false },
}

export default async function SimbaGPTPage() {
  const user = await currentUser() // reads cookies, so the page is rendered per request
  const configured = authConfigured()
  return (
    <div className="cp">
      <header className="cp-top">
        <a href="/" className="cp-logo">
          <b>Simba Fund</b>
          <span>SimbaGPT</span>
        </a>
        <span className="cp-tag">Read-only · Beta</span>
      </header>
      {!configured ? (
        <main className="cp-center">
          <div className="cp-card">
            <h1>SimbaGPT is not set up yet</h1>
            <p className="cp-muted">
              Set <code>SIMBAGPT_ADMIN_PASSWORD</code> and <code>SIMBAGPT_SESSION_SECRET</code> (32+ characters) in the
              Vercel project&apos;s environment variables, then redeploy.
            </p>
          </div>
        </main>
      ) : user ? (
        <SimbaGPTApp />
      ) : (
        <main className="cp-center">
          <LoginForm />
        </main>
      )}
    </div>
  )
}
