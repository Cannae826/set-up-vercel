'use client'

import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react'
import type { DataPoint, Headline, MarketResult, NewsResult } from '@/lib/simbagpt/types'
import type { Source } from '@/lib/simbagpt/ask'

type ModelKey = 'gpt' | 'claude'
type Category = 'general' | 'forex' | 'crypto' | 'merger'
const CATEGORIES: { key: Category; label: string }[] = [
  { key: 'general', label: 'Markets' },
  { key: 'forex', label: 'FX' },
  { key: 'crypto', label: 'Crypto' },
  { key: 'merger', label: 'M&A' },
]

interface Answer {
  question: string
  answer: string
  model: string
  sources: Source[]
  usage: { inputTokens: number; outputTokens: number; costUsd: number; costSource: string }
  cached: boolean
  answeredAt: string
}

interface Usage {
  budgetUsd: number
  perHourLimit: number
  month: string
  spentUsd: number
  gateway: { usd: number; inputTokens: number; outputTokens: number; requests: number } | null
  credits: { balance: number; totalUsed: number } | null
  instance: { usd: number; inputTokens: number; outputTokens: number; requests: number }
  recent: { at: string; model: string; inputTokens: number; outputTokens: number; costUsd: number; costSource: string; cached: boolean }[]
  models: { key: ModelKey; label: string; id: string; price: { input: number; output: number; source: string } }[]
}

const PRESETS = [
  'Summarize the most important headlines for markets today.',
  'Explain what the Treasury curve (2s10s, 5s30s) is signalling.',
  'Give me a short daily brief: rates, equities, macro and crypto.',
]

// ---------- formatting helpers ----------
const tz = { timeZone: 'America/New_York' } as const
function when(iso: string | null) {
  if (!iso) return '—'
  if (iso.length === 10) return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
  return new Date(iso).toLocaleString('en-US', { ...tz, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ' ET'
}
function ago(iso: string) {
  const s = (Date.now() - Date.parse(iso)) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  return `${Math.floor(s / 86400)}d ago`
}
function val(d: DataPoint) {
  if (d.value == null) return '—'
  if (d.unit === '%') return d.value.toFixed(2) + '%'
  if (d.unit === 'bp') return (d.value > 0 ? '+' : '') + d.value + ' bp'
  return d.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function chg(d: DataPoint) {
  if (d.value == null || d.change == null) return null
  const up = d.change > 0
  const txt = d.unit === 'USD' ? `${up ? '+' : ''}${d.changePct?.toFixed(2)}%` : `${up ? '+' : ''}${d.change} bp`
  return <span className={d.change === 0 ? 'cp-flat' : up ? 'cp-up' : 'cp-down'}>{txt}</span>
}
const usd = (n: number) => (n < 0.01 && n > 0 ? '$' + n.toFixed(5) : '$' + n.toFixed(n < 1 ? 4 : 2))

async function getJSON<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init)
  const j = await r.json().catch(() => ({}))
  if (r.status === 401) location.reload()
  if (!r.ok) throw new Error((j as { error?: string }).error || `HTTP ${r.status}`)
  return j as T
}

// Renders **bold** and [N1]/[D2] citations as links, without injecting HTML.
function RichText({ text, sources }: { text: string; sources: Source[] }) {
  const byRef = new Map(sources.map((s) => [s.ref, s]))
  return (
    <>
      {text.split('\n').map((line, i) => {
        const parts = line.split(/(\*\*[^*]+\*\*|\[[ND]\d+\])/g).filter(Boolean)
        const bullet = /^\s*[-*•]\s+/.test(line)
        const body: ReactNode[] = parts.map((p, j) => {
          if (p.startsWith('**')) return <strong key={j}>{p.slice(2, -2)}</strong>
          const m = p.match(/^\[([ND]\d+)\]$/)
          if (m) {
            const s = byRef.get(m[1])
            return s ? (
              <a key={j} className="cp-cite" href={s.url} target="_blank" rel="noopener noreferrer" title={`${s.title} — ${s.source}`}>
                {m[1]}
              </a>
            ) : (
              <span key={j} className="cp-cite">{m[1]}</span>
            )
          }
          return <Fragment key={j}>{j === 0 && bullet ? p.replace(/^\s*[-*•]\s+/, '') : p}</Fragment>
        })
        if (!line.trim()) return <div key={i} className="cp-gap" />
        return bullet ? <li key={i}>{body}</li> : <p key={i}>{body}</p>
      })}
    </>
  )
}

function Badge({ f }: { f: string }) {
  return <span className={`cp-badge ${f}`}>{f}</span>
}

function DataTable({ title, rows }: { title: string; rows: DataPoint[] }) {
  return (
    <div className="cp-block">
      <h3>{title}</h3>
      <table className="cp-table">
        <tbody>
          {rows.map((d) => (
            <tr key={d.id} title={d.note}>
              <td>
                <a href={d.sourceUrl} target="_blank" rel="noopener noreferrer">{d.label}</a>
                <div className="cp-sub">{d.value == null ? d.note : `${d.source} · obs ${when(d.observedAt)}`}</div>
              </td>
              <td className="cp-num">{val(d)}</td>
              <td className="cp-num">{chg(d)}</td>
              <td className="cp-r"><Badge f={d.freshness} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ---------- panels ----------
function MarketPanel() {
  const [data, setData] = useState<MarketResult | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [sym, setSym] = useState('')
  const [quote, setQuote] = useState<DataPoint | null>(null)

  const load = useCallback(async () => {
    setBusy(true)
    setErr('')
    try {
      setData(await getJSON<MarketResult>('/api/simbagpt/market'))
    } catch (e) {
      setErr((e as Error).message)
    }
    setBusy(false)
  }, [])
  useEffect(() => {
    load()
  }, [load])

  return (
    <section className="cp-panel" aria-labelledby="mk-h">
      <div className="cp-head">
        <h2 id="mk-h">Market data</h2>
        <span className="cp-sub">{data ? `Retrieved ${when(data.retrievedAt)}` : busy ? 'Loading…' : ''}</span>
        <button className="cp-btn" onClick={load} disabled={busy}>{busy ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      <p className="cp-note">Direct from FRED and Finnhub — no AI involved. Yields are end-of-day with a ~1 business-day lag; quotes may be delayed.</p>
      {err && <p className="cp-err">Market data unavailable: {err}</p>}
      {data && (
        <div className="cp-grid2">
          <DataTable title="US Treasuries" rows={[...data.rates, ...data.curve]} />
          <DataTable title="Macro" rows={data.macro} />
          <DataTable title="Equities & ETFs" rows={data.equities} />
          <div className="cp-block">
            <h3>Quote lookup</h3>
            <form
              className="cp-row"
              onSubmit={async (e) => {
                e.preventDefault()
                if (!sym.trim()) return
                try {
                  setQuote((await getJSON<{ quote: DataPoint }>(`/api/simbagpt/market?symbol=${encodeURIComponent(sym.trim())}`)).quote)
                } catch (e2) {
                  setErr((e2 as Error).message)
                }
              }}
            >
              <input className="cp-input" placeholder="Ticker, e.g. AAPL" value={sym} onChange={(e) => setSym(e.target.value.toUpperCase())} maxLength={20} aria-label="Ticker" />
              <button className="cp-btn">Get quote</button>
            </form>
            {quote && <DataTable title="" rows={[quote]} />}
          </div>
        </div>
      )}
    </section>
  )
}

function NewsPanel({ category, setCategory }: { category: Category; setCategory: (c: Category) => void }) {
  const [news, setNews] = useState<NewsResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const load = useCallback(async (c: Category) => {
    setBusy(true)
    setErr('')
    try {
      setNews(await getJSON<NewsResult>(`/api/simbagpt/news?category=${c}`))
    } catch (e) {
      setErr((e as Error).message)
    }
    setBusy(false)
  }, [])
  useEffect(() => {
    load(category)
  }, [category, load])

  return (
    <section className="cp-panel" aria-labelledby="nw-h">
      <div className="cp-head">
        <h2 id="nw-h">Market news</h2>
        <span className="cp-sub">
          {news?.status === 'ok' ? `${news.provider} · retrieved ${when(news.retrievedAt)}` : busy ? 'Loading…' : ''}
        </span>
        <button className="cp-btn" onClick={() => load(category)} disabled={busy}>{busy ? 'Refreshing…' : 'Refresh'}</button>
      </div>
      <div className="cp-seg" role="group" aria-label="News category">
        {CATEGORIES.map((c) => (
          <button key={c.key} aria-pressed={category === c.key} onClick={() => setCategory(c.key)}>{c.label}</button>
        ))}
      </div>
      {err && <p className="cp-err">News unavailable: {err}</p>}
      {news?.status === 'unavailable' && <p className="cp-err">News unavailable: {news.error}</p>}
      <ul className="cp-news">
        {news?.items.map((h: Headline) => (
          <li key={h.id}>
            <a href={h.url} target="_blank" rel="noopener noreferrer">{h.headline}</a>
            <div className="cp-sub">
              {h.source} · <time dateTime={h.publishedAt} title={h.publishedAt}>{when(h.publishedAt)} ({ago(h.publishedAt)})</time>
            </div>
          </li>
        ))}
        {news?.status === 'ok' && news.items.length === 0 && <li className="cp-sub">No headlines returned for this category.</li>}
      </ul>
    </section>
  )
}

function UsagePanel({ usage, reload }: { usage: Usage | null; reload: () => void }) {
  if (!usage) return <section className="cp-panel"><h2>Token usage</h2><p className="cp-sub">Loading…</p></section>
  const pct = Math.min(100, (usage.spentUsd / usage.budgetUsd) * 100)
  return (
    <section className="cp-panel" aria-labelledby="us-h">
      <div className="cp-head">
        <h2 id="us-h">Token usage &amp; cost</h2>
        <button className="cp-btn" onClick={reload}>Refresh</button>
      </div>
      <div className="cp-meter" role="meter" aria-valuemin={0} aria-valuemax={usage.budgetUsd} aria-valuenow={usage.spentUsd} aria-label="Monthly AI spend">
        <div style={{ width: pct + '%' }} className={pct > 80 ? 'hot' : ''} />
      </div>
      <p className="cp-kv">
        <b>{usd(usage.spentUsd)}</b> of {usd(usage.budgetUsd)} monthly budget ({usage.month}) · limit {usage.perHourLimit} AI requests/hour
      </p>
      <dl className="cp-stats">
        <div><dt>Gateway month-to-date</dt><dd>{usage.gateway ? `${usd(usage.gateway.usd)} · ${usage.gateway.requests} req` : 'Spend report needs Vercel Pro'}</dd></div>
        <div><dt>Gateway credit balance</dt><dd>{usage.credits ? '$' + usage.credits.balance.toFixed(2) : 'unavailable'}</dd></div>
        <div><dt>This server instance</dt><dd>{usage.instance.requests} req · {usage.instance.inputTokens.toLocaleString()} in / {usage.instance.outputTokens.toLocaleString()} out</dd></div>
      </dl>
      <h3>Models</h3>
      <ul className="cp-models">
        {usage.models.map((m) => (
          <li key={m.key}><b>{m.label}</b> <code>{m.id}</code> <span className="cp-sub">${m.price.input}/M in · ${m.price.output}/M out ({m.price.source} price)</span></li>
        ))}
      </ul>
      {usage.recent.length > 0 && (
        <>
          <h3>Recent AI requests</h3>
          <table className="cp-table small">
            <thead><tr><th>Time</th><th>Model</th><th className="cp-num">In</th><th className="cp-num">Out</th><th className="cp-num">Cost</th></tr></thead>
            <tbody>
              {usage.recent.map((r, i) => (
                <tr key={i}>
                  <td>{when(r.at)}</td>
                  <td><code>{r.model.split('/')[1]}</code></td>
                  <td className="cp-num">{r.inputTokens}</td>
                  <td className="cp-num">{r.outputTokens}</td>
                  <td className="cp-num">{r.cached ? 'cached' : usd(r.costUsd) + (r.costSource === 'estimate' ? '*' : '')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="cp-sub">* estimated from token counts × list price. Others are costs reported by AI Gateway.</p>
        </>
      )}
    </section>
  )
}

function AskPanel({ category, onAnswered }: { category: Category; onAnswered: () => void }) {
  const [model, setModel] = useState<ModelKey>('gpt')
  const [q, setQ] = useState('')
  const [includeNews, setIncludeNews] = useState(true)
  const [includeMarket, setIncludeMarket] = useState(true)
  const [symbol, setSymbol] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [answers, setAnswers] = useState<Answer[]>([])

  async function submit(question: string) {
    if (!question.trim() || busy) return
    setBusy(true)
    setErr('')
    try {
      const a = await getJSON<Answer>('/api/simbagpt/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, model, category, includeNews, includeMarket, symbol }),
      })
      setAnswers((xs) => [{ ...a, question }, ...xs].slice(0, 10))
      setQ('')
    } catch (e) {
      setErr((e as Error).message)
    }
    setBusy(false)
    onAnswered()
  }

  return (
    <section className="cp-panel cp-ask" aria-labelledby="ask-h">
      <div className="cp-head">
        <h2 id="ask-h">Ask SimbaGPT</h2>
        <div className="cp-seg" role="group" aria-label="Model">
          {(['gpt', 'claude'] as const).map((m) => (
            <button key={m} aria-pressed={model === m} onClick={() => setModel(m)}>{m === 'gpt' ? 'GPT' : 'Claude'}</button>
          ))}
        </div>
      </div>
      <p className="cp-note">The AI runs only when you press Ask. It sees the headlines and figures retrieved above and must cite them.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit(q)
        }}
      >
        <textarea className="cp-input" rows={3} maxLength={600} placeholder="e.g. Why did the 10-year move this week, and what does it mean for equities?" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Question" />
        <div className="cp-row wrap">
          <label className="cp-check"><input type="checkbox" checked={includeNews} onChange={(e) => setIncludeNews(e.target.checked)} /> {CATEGORIES.find((c) => c.key === category)?.label} news</label>
          <label className="cp-check"><input type="checkbox" checked={includeMarket} onChange={(e) => setIncludeMarket(e.target.checked)} /> Rates, macro &amp; ETFs</label>
          <input className="cp-input narrow" placeholder="+ ticker news" value={symbol} onChange={(e) => setSymbol(e.target.value.toUpperCase())} maxLength={10} aria-label="Optional ticker for company news" />
          <button className="cp-btn primary" disabled={busy || q.trim().length < 3}>{busy ? 'Thinking…' : 'Ask'}</button>
        </div>
      </form>
      <div className="cp-presets">
        {PRESETS.map((p) => (
          <button key={p} className="cp-chip" onClick={() => submit(p)} disabled={busy}>{p}</button>
        ))}
      </div>
      {err && <p className="cp-err" role="alert">{err}</p>}
      {answers.map((a) => (
        <article key={a.answeredAt + a.question} className="cp-answer">
          <h3>{a.question}</h3>
          <div className="cp-md"><RichText text={a.answer} sources={a.sources} /></div>
          <details>
            <summary>Sources ({a.sources.length})</summary>
            <ol className="cp-sources">
              {a.sources.map((s) => (
                <li key={s.ref}>
                  <span className="cp-cite">{s.ref}</span>{' '}
                  <a href={s.url} target="_blank" rel="noopener noreferrer">{s.title}</a>
                  <span className="cp-sub"> — {s.source} · {s.kind === 'news' ? 'published' : 'observed'} {when(s.time)} · retrieved {when(s.retrievedAt)}{s.freshness ? ` · ${s.freshness}` : ''}</span>
                </li>
              ))}
            </ol>
          </details>
          <p className="cp-sub">
            {a.model} · {a.cached ? 'cached answer (no new tokens)' : `${a.usage.inputTokens} in / ${a.usage.outputTokens} out tokens · ${usd(a.usage.costUsd)}${a.usage.costSource === 'estimate' ? ' (est.)' : ''}`} · {when(a.answeredAt)}
          </p>
        </article>
      ))}
    </section>
  )
}

export function SimbaGPTApp() {
  const [category, setCategory] = useState<Category>('general')
  const [usage, setUsage] = useState<Usage | null>(null)
  const loadUsage = useCallback(async () => {
    try {
      setUsage(await getJSON<Usage>('/api/simbagpt/usage'))
    } catch {
      /* panel shows loading */
    }
  }, [])
  useEffect(() => {
    loadUsage()
  }, [loadUsage])

  return (
    <main className="cp-main">
      <div className="cp-titlebar">
        <h1>Simba<em>GPT</em></h1>
        <p className="cp-muted">Real market news and data from Finnhub and FRED, with optional AI summaries that cite their sources. Not investment advice.</p>
        <button
          className="cp-btn ghost"
          onClick={async () => {
            await fetch('/api/simbagpt/logout', { method: 'POST' })
            location.reload()
          }}
        >
          Sign out
        </button>
      </div>
      <div className="cp-layout">
        <div className="cp-col">
          <NewsPanel category={category} setCategory={setCategory} />
          <MarketPanel />
        </div>
        <div className="cp-col">
          <AskPanel category={category} onAnswered={loadUsage} />
          <UsagePanel usage={usage} reload={loadUsage} />
        </div>
      </div>
    </main>
  )
}
