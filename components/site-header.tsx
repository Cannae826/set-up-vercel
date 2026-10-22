import { LionMark } from '@/components/lion-mark'

const links = [
  { href: '#approach', label: 'Approach' },
  { href: '#focus', label: 'Focus' },
  { href: '#contact', label: 'Contact' },
  { href: '/dashboard', label: 'Dashboard' },
]

export function SiteHeader() {
  return (
    <header className="absolute inset-x-0 top-0 z-20">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <a href="#" className="flex items-center gap-3 font-serif text-2xl font-semibold tracking-tight text-primary-foreground">
          <LionMark className="size-10 bg-primary-foreground" />
          Simba Fund
        </a>
        <nav aria-label="Main">
          <ul className="flex items-center gap-6 text-sm text-primary-foreground/85">
            {links.map((link) => (
              <li key={link.href} className="hidden sm:block">
                <a href={link.href} className="transition-colors hover:text-primary-foreground">
                  {link.label}
                </a>
              </li>
            ))}
            <li>
              <a
                href="#contact"
                className="rounded-full bg-accent px-4 py-2 font-medium text-accent-foreground transition-opacity hover:opacity-90"
              >
                Pitch us
              </a>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  )
}
