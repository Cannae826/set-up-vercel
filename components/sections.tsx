import type { ReactElement } from 'react'
import { Mail, MapPin } from 'lucide-react'
import { Reveal } from '@/components/reveal'
import { Skyline } from '@/components/skyline'

/* ---------- shared pieces ---------- */
function Label({ n, children }: { n: string; children: string }) {
  return (
    <p className="flex items-center gap-4 text-xs font-medium uppercase tracking-[0.25em] text-gold">
      <span>{n}</span>
      <span className="h-px w-10 bg-gold/50" aria-hidden="true" />
      <span>{children}</span>
    </p>
  )
}
const Rule = () => <div className="h-px w-full bg-gradient-to-r from-gold/50 via-gold/15 to-transparent" aria-hidden="true" />

/* Small original line drawings for the three pillars (illustrative, not data). */
function CurveArt() {
  return (
    <svg viewBox="0 0 320 200" className="h-auto w-full" role="img" aria-label="Illustrative yield curves">
      {[40, 80, 120, 160].map((y) => <line key={y} x1="20" x2="300" y1={y} y2={y} stroke="#bbc8bc" strokeOpacity="0.12" />)}
      <path d="M20 150 C 70 100, 120 82, 180 74 S 270 64, 300 62" fill="none" stroke="#d49a36" strokeWidth="2" />
      <path d="M20 120 C 70 112, 120 108, 180 110 S 270 118, 300 124" fill="none" stroke="#bbc8bc" strokeOpacity="0.55" strokeWidth="1.5" strokeDasharray="4 5" />
      {[20, 80, 140, 200, 260, 300].map((x) => <line key={x} x1={x} x2={x} y1="168" y2="174" stroke="#bbc8bc" strokeOpacity="0.4" />)}
      <text x="20" y="192" fill="#bbc8bc" fillOpacity="0.6" fontSize="10" letterSpacing="2">MATURITY</text>
    </svg>
  )
}
function PayoffArt() {
  return (
    <svg viewBox="0 0 320 200" className="h-auto w-full" role="img" aria-label="Illustrative payoff profiles">
      <line x1="20" x2="300" y1="120" y2="120" stroke="#bbc8bc" strokeOpacity="0.25" />
      <line x1="160" x2="160" y1="24" y2="176" stroke="#bbc8bc" strokeOpacity="0.12" />
      <path d="M20 190 L300 50" fill="none" stroke="#bbc8bc" strokeOpacity="0.5" strokeWidth="1.5" strokeDasharray="4 5" />
      <path d="M20 140 L160 140 L300 50" fill="none" stroke="#d49a36" strokeWidth="2" />
      <text x="20" y="192" fill="#bbc8bc" fillOpacity="0.6" fontSize="10" letterSpacing="2">UNDERLYING</text>
    </svg>
  )
}
function StressArt() {
  const bars = [4, 7, 12, 20, 31, 42, 48, 44, 34, 23, 14, 8, 5, 3]
  return (
    <svg viewBox="0 0 320 200" className="h-auto w-full" role="img" aria-label="Illustrative loss distribution with a stress tail">
      <line x1="20" x2="300" y1="170" y2="170" stroke="#bbc8bc" strokeOpacity="0.25" />
      {bars.map((h, i) => (
        <rect key={i} x={24 + i * 19.5} y={170 - h * 2.8} width="13" height={h * 2.8} fill={i < 3 ? '#d49a36' : '#bbc8bc'} fillOpacity={i < 3 ? 0.9 : 0.28} />
      ))}
      <line x1="80" x2="80" y1="40" y2="170" stroke="#d49a36" strokeDasharray="3 4" />
      <text x="86" y="50" fill="#d49a36" fontSize="10" letterSpacing="2">STRESS</text>
      <text x="20" y="192" fill="#bbc8bc" fillOpacity="0.6" fontSize="10" letterSpacing="2">P&amp;L DISTRIBUTION</text>
    </svg>
  )
}

/* ---------- 01 About ---------- */
export function About() {
  return (
    <section id="about" className="bg-gradient-to-b from-primary to-forest-800 py-24 text-cream md:py-32">
      <Reveal className="mx-auto grid max-w-6xl gap-12 px-6 md:grid-cols-2 md:gap-20">
        <div className="flex flex-col gap-8">
          <Label n="01">About Simba Fund</Label>
          <h2 className="text-balance font-serif text-4xl leading-[1.1] md:text-5xl">A Global Perspective on Markets and Risk.</h2>
        </div>
        <div className="flex flex-col gap-6 text-lg leading-relaxed text-sage md:pt-14">
          <Rule />
          <p>
            Simba Fund is a research-driven investment simulation platform focused on understanding global macroeconomic
            developments, exploring derivatives strategies, and evaluating portfolio risk.
          </p>
          <p>
            Our work combines macroeconomic research, market analysis, and quantitative tools to examine how changes in monetary
            policy, liquidity, and market structure influence asset prices and portfolio exposures.
          </p>
        </div>
      </Reveal>
    </section>
  )
}

/* ---------- 02 Approach ---------- */
type Pillar = { n: string; title: string; Art: () => ReactElement; body: string; topics: string[] }
const pillars: Pillar[] = [
  {
    n: 'I', title: 'Global Macro Research', Art: CurveArt,
    body: 'We examine the interaction between economic fundamentals, policy decisions, and market pricing to understand evolving global market conditions.',
    topics: ['Central bank policy', 'Inflation', 'Labor markets', 'Government bonds', 'Yield curves', 'Foreign exchange', 'Global liquidity', 'Cross-asset relationships'],
  },
  {
    n: 'II', title: 'Derivatives & Trade Structuring', Art: PayoffArt,
    body: 'We explore how derivatives and market instruments can express investment views, manage exposures, and evaluate relative value.',
    topics: ['Equity index futures', 'ETFs', 'Total return swaps', 'Equity baskets', 'Interest rate derivatives', 'Relative-value strategies', 'Hedging structures'],
  },
  {
    n: 'III', title: 'Risk Management', Art: StressArt,
    body: 'Risk evaluation is integrated into our research process, from understanding market exposures to testing portfolio resilience under changing conditions.',
    topics: ['Market risk', 'Portfolio concentration', 'Stress testing', 'Scenario analysis', 'Liquidity considerations', 'Counterparty exposure', 'Sensitivity analysis'],
  },
]
export function Approach() {
  return (
    <section id="approach" className="bg-forest-800 py-24 text-cream md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal className="flex max-w-3xl flex-col gap-8">
          <Label n="02">Investment Approach</Label>
          <h2 className="text-balance font-serif text-4xl leading-[1.1] md:text-5xl">Research-Led. Risk-Aware. Market-Focused.</h2>
        </Reveal>
        <div className="mt-20 flex flex-col gap-24 md:gap-32">
          {pillars.map((p, i) => (
            <Reveal key={p.title} className="grid items-center gap-10 md:grid-cols-2 md:gap-20">
              <div className={`flex flex-col gap-6 ${i % 2 ? 'md:order-2' : ''}`}>
                <span className="font-serif text-2xl text-gold">{p.n}.</span>
                <h3 className="font-serif text-3xl leading-tight md:text-4xl">{p.title}</h3>
                <p className="text-lg leading-relaxed text-sage">{p.body}</p>
                <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-cream/75">
                  {p.topics.map((t) => (
                    <li key={t} className="flex items-center gap-2"><span className="size-1 rounded-full bg-gold/70" aria-hidden="true" />{t}</li>
                  ))}
                </ul>
              </div>
              <div className={`border-l border-gold/25 pl-8 ${i % 2 ? 'md:order-1' : ''}`}>
                <p.Art />
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------- 03 Research capabilities ---------- */
type Area = { title: string; topics: string[] }
const areas: Area[] = [
  { title: 'Global Macro & Rates', topics: ['Monetary policy', 'Government bonds', 'Yield curves', 'Rates derivatives', 'Macro relative value'] },
  {
    title: 'Equity Derivatives & Delta One', topics: ['Equity index futures', 'ETFs', 'Equity baskets', 'Total return swaps', 'Index exposure', 'Hedging and financing']
  },
  { title: 'Digital Assets', topics: ['Crypto market structure', 'Spot and derivatives', 'Basis analysis', 'Market liquidity', 'Simulated strategies'] },
  { title: 'Climate & Energy Markets', topics: ['Energy transition', 'Climate risk', 'Commodities', 'Carbon markets', 'Scenario analysis'] },
]
export function Strategies() {
  return (
    <section id="strategies" className="bg-gradient-to-b from-forest-800 to-forest-850 py-24 text-cream md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal className="flex max-w-3xl flex-col gap-8">
          <Label n="03">Research Capabilities</Label>
          <h2 className="text-balance font-serif text-4xl leading-[1.1] md:text-5xl">Across Markets. Across Strategies.</h2>
        </Reveal>
        <div className="mt-16 border-t border-gold/25">
          {areas.map((a, i) => (
            <Reveal key={a.title} className="grid gap-6 border-b border-gold/15 py-10 md:grid-cols-[5rem_1fr_1.2fr] md:gap-10">
              <span className="font-serif text-xl text-gold/80">{String(i + 1).padStart(2, '0')}</span>
              <div className="flex flex-col gap-4">
                <h3 className="font-serif text-2xl leading-tight md:text-3xl">{a.title}</h3>
              </div>
              <p className="text-base leading-relaxed text-sage md:pt-1">{a.topics.join(' · ')}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------- 04 Research & technology ---------- */
const capabilities = [
  { title: 'Market monitoring', body: 'Cross-asset dashboards that follow rates, currencies, equities, commodities and macro releases in one view.' },
  { title: 'Portfolio simulation', body: 'Paper portfolios and trade ideas tracked against benchmarks, with returns, volatility and drawdowns.' },
  { title: 'Exposure & risk analytics', body: 'Product, counterparty and concentration views for Delta One structures, with stress tests and scenario analysis.' },
  { title: 'Scenario analysis', body: 'Market shocks, volatility and collateral assumptions applied consistently across positions and risk measures.' },
  { title: 'Climate & energy research', body: 'Climate-risk mapping and energy-transition analysis linked to market exposures.' },
  { title: 'AI-assisted research', body: 'Source-backed market summaries and macro research assistance. In development.' },
]
export function Technology() {
  return (
    <section id="research" className="bg-gradient-to-b from-forest-850 to-forest-900 py-24 text-cream md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal className="grid gap-12 md:grid-cols-2 md:gap-20">
          <div className="flex flex-col gap-8">
            <Label n="04">Research &amp; Technology</Label>
            <h2 className="text-balance font-serif text-4xl leading-[1.1] md:text-5xl">Where Research Meets Market Simulation.</h2>
          </div>
          <div className="flex flex-col gap-6 md:pt-14">
            <Rule />
            <p className="text-lg leading-relaxed text-sage">
              Our research is supported by an internal research and simulation environment, built to connect macro analysis,
              derivatives structuring and risk measurement in one place. It is used for research and education, not for live
              trading.
            </p>
          </div>
        </Reveal>
        <div className="mt-16 grid gap-x-12 gap-y-10 border-t border-gold/25 pt-12 sm:grid-cols-2 lg:grid-cols-3">
          {capabilities.map((c, i) => (
            <Reveal key={c.title} className="flex flex-col gap-3">
              <span className="font-serif text-lg text-gold">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="font-serif text-2xl">{c.title}</h3>
              <p className="leading-relaxed text-sage">{c.body}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------- 06 Philosophy ---------- */
const principles = [
  { title: 'Intellectual Curiosity', body: 'Asking why markets move, not only how much, and following the evidence across asset classes.' },
  { title: 'Analytical Discipline', body: 'Clear assumptions, transparent methods and conclusions that can be tested and challenged.' },
  { title: 'Risk Awareness', body: 'Treating uncertainty as part of every view, and asking what happens when we are wrong.' },
]
export function Philosophy() {
  return (
    <section aria-labelledby="philosophy-h" className="bg-forest-900 py-24 text-cream md:py-32">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal className="grid gap-12 md:grid-cols-2 md:gap-20">
          <div className="flex flex-col gap-8">
            <Label n="05">Our Philosophy</Label>
            <h2 id="philosophy-h" className="text-balance font-serif text-4xl leading-[1.1] md:text-5xl">Independent Thinking. Disciplined Analysis.</h2>
          </div>
          <p className="text-lg leading-relaxed text-sage md:pt-14">
            We believe that understanding financial markets requires intellectual curiosity, rigorous analysis, and an appreciation
            for uncertainty. Our approach emphasizes evidence, thoughtful debate, and disciplined risk evaluation.
          </p>
        </Reveal>
        <div className="mt-16 grid gap-10 border-t border-gold/25 pt-12 md:grid-cols-3">
          {principles.map((p, i) => (
            <Reveal key={p.title} className="flex flex-col gap-4">
              <span className="font-serif text-lg text-gold">{String(i + 1).padStart(2, '0')}</span>
              <h3 className="font-serif text-2xl">{p.title}</h3>
              <p className="leading-relaxed text-sage">{p.body}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}

/* ---------- 07 Global perspective (New York) + contact ---------- */
export const CONTACT = {
  email: 'cifs@columbia.edu',
  location: 'Columbia University, 116th Street & Broadway, New York, NY 10027, USA',
}
export function NewYork() {
  return (
    <section id="contact" aria-labelledby="ny-h" className="relative overflow-hidden bg-forest-900 text-cream">
      <div className="absolute inset-0" aria-hidden="true">
        <Skyline />
        <div className="absolute inset-0 bg-gradient-to-b from-forest-900 via-forest-900/25 to-forest-950/90" />
      </div>
      <div className="relative mx-auto flex min-h-[88vh] max-w-6xl flex-col justify-between gap-20 px-6 pb-16 pt-28 md:pt-36">
        <Reveal className="flex max-w-3xl flex-col gap-8">
          <Label n="06">Global Perspective</Label>
          <h2 id="ny-h" className="text-balance font-serif text-4xl leading-[1.1] md:text-6xl">
            Rooted in Curiosity.
            <br />
            Focused on Global Markets.
          </h2>
          <p className="max-w-xl text-lg leading-relaxed text-sage">
            From macroeconomic research to derivatives and risk analysis, Simba Fund explores the forces shaping financial markets
            around the world.
          </p>
          <p className="text-xs uppercase tracking-[0.3em] text-gold/80">New York · Global Markets</p>
        </Reveal>
        <Reveal className="grid gap-8 border-t border-gold/30 pt-10 md:grid-cols-[1fr_1.4fr]">
          <h3 className="font-serif text-2xl">Contact</h3>
          <dl className="grid gap-6 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <dt className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-sage/80"><Mail className="size-3.5 text-gold" aria-hidden="true" />Email</dt>
              <dd><a href={`mailto:${CONTACT.email}`} className="text-lg text-cream underline decoration-gold/50 underline-offset-4 transition-colors hover:text-gold">{CONTACT.email}</a></dd>
            </div>
            <div className="flex flex-col gap-2">
              <dt className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-sage/80"><MapPin className="size-3.5 text-gold" aria-hidden="true" />Location</dt>
              <dd className="leading-relaxed text-cream/90">
                <address className="not-italic">Columbia University<br />116th Street &amp; Broadway<br />New York, NY 10027, USA</address>
              </dd>
            </div>
          </dl>
        </Reveal>
      </div>
    </section>
  )
}

/* ---------- footer ---------- */
const footerLinks = [
  { href: '#about', label: 'About' }, { href: '#approach', label: 'Approach' }, { href: '#strategies', label: 'Strategies' },
  { href: '#research', label: 'Research' }, { href: '#contact', label: 'Contact' },
]
export function SiteFooter() {
  return (
    <footer className="bg-forest-950 text-cream">
      <div className="mx-auto flex max-w-6xl flex-col gap-10 px-6 py-14">
        <div className="flex flex-col justify-between gap-8 md:flex-row">
          <div className="flex flex-col gap-2">
            <span className="font-serif text-xl tracking-[0.18em]">SIMBA FUND</span>
            <span className="text-sm text-sage">Global Macro · Derivatives · Risk Research</span>
          </div>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-cream/80">
              {footerLinks.map((l) => <li key={l.href}><a href={l.href} className="transition-colors hover:text-gold">{l.label}</a></li>)}
            </ul>
          </nav>
        </div>
        <div className="grid gap-2 text-sm text-sage">
          <p>Contact: <a href={`mailto:${CONTACT.email}`} className="text-cream/90 transition-colors hover:text-gold">{CONTACT.email}</a></p>
          <p>Location: Columbia University, 116th Street &amp; Broadway, New York, NY 10027</p>
        </div>
        <Rule />
        <div className="flex flex-col gap-3 text-xs leading-relaxed text-sage/75">
          <p>
            Simba Fund is a research and simulation platform. Content and simulated strategies are for educational and informational
            purposes and do not represent live investment management or investment advice.
          </p>
          <p>Simba Fund is an independent student research project. It is not operated, sponsored or endorsed by Columbia University.</p>
          <p>{`© ${new Date().getFullYear()} Simba Fund`}</p>
        </div>
      </div>
    </footer>
  )
}
