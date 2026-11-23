'use client'

import { useEffect, useState } from 'react'
import { Menu, X } from 'lucide-react'

const links = [
  { href: '#top', label: 'Home' },
  { href: '#about', label: 'About' },
  { href: '#approach', label: 'Approach' },
  { href: '#strategies', label: 'Strategies' },
  { href: '#research', label: 'Research & Technology' },
  { href: '#contact', label: 'Contact' },
]

/* Transparent over the lion hero; deep forest green once the page scrolls. Collapsible menu on small screens. */
export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const solid = scrolled || open

  return (
    <header
      className={`fixed inset-x-0 top-0 z-30 transition-colors duration-500 ${
        solid ? 'bg-forest-850/95 shadow-[0_1px_0_rgba(212,154,54,0.18)] backdrop-blur' : 'bg-transparent'
      }`}
    >
      <div className={`mx-auto flex max-w-6xl items-center justify-between px-6 transition-[padding] duration-500 ${scrolled ? 'py-4' : 'py-6'}`}>
        <a href="#top" className="font-serif text-2xl font-semibold tracking-tight text-primary-foreground">
          Simba Fund
        </a>
        <nav aria-label="Main">
          <ul className="hidden items-center gap-6 text-sm text-primary-foreground/85 lg:flex">
            {links.slice(1, -1).map((link) => (
              <li key={link.href}>
                <a href={link.href} className="transition-colors hover:text-gold">
                  {link.label}
                </a>
              </li>
            ))}
            <li>
              <a href="/terminal" className="transition-colors hover:text-gold">
                Terminal
              </a>
            </li>
            <li>
              <a href="/global-macro" className="transition-colors hover:text-gold">
                Global Macro
              </a>
            </li>
            <li>
              <a href="/simbagpt" className="transition-colors hover:text-gold">
                SimbaGPT
              </a>
            </li>
            <li>
              <a
                href="#contact"
                className="rounded-full bg-accent px-4 py-2 font-medium text-accent-foreground transition-opacity hover:opacity-90"
              >
                Contact
              </a>
            </li>
          </ul>
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-full text-primary-foreground transition-colors hover:bg-primary-foreground/10 lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            aria-label={open ? 'Close menu' : 'Open menu'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-5" aria-hidden="true" /> : <Menu className="size-5" aria-hidden="true" />}
          </button>
        </nav>
      </div>
      {open && (
        <div id="mobile-menu" className="border-t border-gold/20 bg-forest-850 lg:hidden">
          <ul className="mx-auto flex max-w-6xl flex-col px-6 py-4">
            {links.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="block py-3 text-base text-primary-foreground/90 transition-colors hover:text-gold"
                >
                  {link.label}
                </a>
              </li>
            ))}
            <li className="mt-2 border-t border-gold/20 pt-3">
              <a href="/terminal" className="block py-3 text-base text-gold transition-colors hover:text-cream">
                Terminal
              </a>
              <a href="/global-macro" className="block py-3 text-base text-gold transition-colors hover:text-cream">
                Global Macro
              </a>
            </li>
            <li>
              <a href="/simbagpt" className="block py-3 text-base text-gold transition-colors hover:text-cream">
                SimbaGPT
              </a>
            </li>
          </ul>
        </div>
      )}
    </header>
  )
}
