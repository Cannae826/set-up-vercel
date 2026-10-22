import { Compass, Handshake, Hourglass, Leaf, Landmark, Cpu, HeartPulse, Sprout } from 'lucide-react'

const stats = [
  { value: 'Pre-seed', label: 'to Series A' },
  { value: '10+ yrs', label: 'holding horizon' },
  { value: '1', label: 'partner per founder' },
]

const principles = [
  {
    icon: Compass,
    title: 'Conviction early',
    body: 'We lead rounds when the vision is clear, even before the metrics are.',
  },
  {
    icon: Hourglass,
    title: 'Built for the long haul',
    body: 'No pressure for quick exits. We measure success in decades, not quarters.',
  },
  {
    icon: Handshake,
    title: 'Hands on, never in the way',
    body: 'Hiring, fundraising, and go-to-market support when you want it.',
  },
]

const sectors = [
  { icon: Landmark, label: 'Fintech & inclusion' },
  { icon: Cpu, label: 'Applied AI & software' },
  { icon: HeartPulse, label: 'Health access' },
  { icon: Sprout, label: 'Climate & agriculture' },
]

export function Stats() {
  return (
    <section aria-label="Fund at a glance" className="border-b border-border bg-card">
      <dl className="mx-auto grid max-w-6xl grid-cols-1 divide-y divide-border px-6 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col gap-1 py-8 sm:px-8 first:sm:pl-0">
            <dt className="order-2 text-sm text-muted-foreground">{stat.label}</dt>
            <dd className="order-1 font-serif text-3xl text-primary">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function Approach() {
  return (
    <section id="approach" className="mx-auto max-w-6xl px-6 py-24">
      <div className="flex flex-col gap-12 md:flex-row md:gap-20">
        <div className="md:w-2/5">
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-accent">Our approach</p>
          <h2 className="mt-4 text-balance font-serif text-4xl leading-tight text-primary md:text-5xl">
            Strength, loyalty, and patience.
          </h2>
          <p className="mt-6 leading-relaxed text-muted-foreground">
            Like the pride, we move together. Simba Fund partners with a small number of companies each year so every
            founder gets real attention.
          </p>
        </div>
        <ul className="flex flex-col gap-8 md:w-3/5">
          {principles.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-5 border-b border-border pb-8 last:border-0">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-secondary text-primary">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-serif text-xl text-primary">{title}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function Focus() {
  return (
    <section id="focus" className="bg-primary py-24 text-primary-foreground">
      <div className="mx-auto max-w-6xl px-6">
        <div className="flex items-center gap-3 text-accent">
          <Leaf className="size-4" aria-hidden="true" />
          <p className="text-sm font-medium uppercase tracking-[0.2em]">Where we invest</p>
        </div>
        <h2 className="mt-4 max-w-2xl text-balance font-serif text-4xl leading-tight md:text-5xl">
          Companies that expand access and build lasting value.
        </h2>
        <ul className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {sectors.map(({ icon: Icon, label }) => (
            <li
              key={label}
              className="flex flex-col gap-6 rounded-2xl border border-primary-foreground/15 p-6 transition-colors hover:bg-primary-foreground/5"
            >
              <Icon className="size-6 text-accent" aria-hidden="true" />
              <span className="text-lg">{label}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export function Contact() {
  return (
    <section id="contact" className="mx-auto max-w-6xl px-6 py-24">
      <div className="flex flex-col items-start gap-8 rounded-3xl bg-secondary p-10 md:flex-row md:items-center md:justify-between md:p-16">
        <div className="max-w-xl">
          <h2 className="text-balance font-serif text-4xl leading-tight text-primary">Building something brave?</h2>
          <p className="mt-4 leading-relaxed text-muted-foreground">
            Send us a short note and your deck. We read every pitch and reply within two weeks.
          </p>
        </div>
        <a
          href="mailto:hello@simbafund.com?subject=Pitch%20for%20Simba%20Fund"
          className="rounded-full bg-primary px-8 py-4 font-medium text-primary-foreground transition-opacity hover:opacity-90"
        >
          hello@simbafund.com
        </a>
      </div>
    </section>
  )
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-6 py-8 text-sm text-muted-foreground sm:flex-row sm:justify-between">
        <span className="font-serif text-base text-primary">Simba Fund</span>
        <span>{`© ${new Date().getFullYear()} Simba Fund. All rights reserved.`}</span>
      </div>
    </footer>
  )
}
