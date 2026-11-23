import type { Metadata } from 'next'
import { authConfigured, currentUser } from '@/lib/copilot/auth'
import { CopilotApp } from './copilot-app'
import { LoginForm } from './login-form'
import './copilot.css'

export const metadata: Metadata = {
  title: 'Simba Copilot — Simba Fund',
  robots: { index: false, follow: false },
}

export default async function CopilotPage() {
  const user = await currentUser() // reads cookies, so the page is rendered per request
  const configured = authConfigured()
  return (
    <div className="cp">
      <header className="cp-top">
        <a href="/" className="cp-logo">
          <b>Simba Fund</b>
          <span>Copilot</span>
        </a>
        <span className="cp-tag">Read-only · Beta</span>
      </header>
      {!configured ? (
        <main className="cp-center">
          <div className="cp-card">
            <h1>Simba Copilot is not set up yet</h1>
            <p className="cp-muted">
              Set <code>COPILOT_ADMIN_PASSWORD</code> and <code>COPILOT_SESSION_SECRET</code> (32+ characters) in the
              Vercel project&apos;s environment variables, then redeploy.
            </p>
          </div>
        </main>
      ) : user ? (
        <CopilotApp />
      ) : (
        <main className="cp-center">
          <LoginForm />
        </main>
      )}
    </div>
  )
}
