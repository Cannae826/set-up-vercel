import type { Metadata } from 'next'
import Link from 'next/link'
import { LionMark } from '@/components/lion-mark'
import { LoginForm } from '@/components/login-form'

export const metadata: Metadata = {
  title: 'Member login — Simba Fund',
  description: 'Sign in to the Simba Fund global macro intelligence terminal.',
  robots: { index: false },
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams
  const safeNext = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard'

  return (
    <main className="terminal flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <div className="flex w-full max-w-sm flex-col gap-8">
        <div className="flex flex-col items-center gap-3 text-center">
          <LionMark className="size-24" />
          <div>
            <h1 className="font-serif text-3xl font-semibold tracking-[0.3em] text-foreground">SIMBA</h1>
            <p className="text-xs tracking-[0.5em] text-accent">FUND</p>
          </div>
          <p className="text-sm text-muted-foreground">Members only. Sign in to open the terminal.</p>
        </div>

        <div className="rounded-lg border border-border bg-card p-6">
          <LoginForm next={safeNext} />
        </div>

        <Link href="/" className="text-center text-sm text-muted-foreground transition-colors hover:text-foreground">
          Back to website
        </Link>
      </div>
    </main>
  )
}
