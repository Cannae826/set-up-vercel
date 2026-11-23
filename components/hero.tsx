import Image from 'next/image'
import { ArrowRight } from 'lucide-react'

/* The original Simba Fund hero: same savanna image, crop, overlay and layout. Only the wording and buttons changed. */
export function Hero() {
  return (
    <section id="top" className="relative flex min-h-[92vh] items-end overflow-hidden bg-primary">
      <Image
        src="/images/savanna.png"
        alt="The savanna at golden hour with a lone acacia tree and a lion resting on the rocks"
        fill
        priority
        className="object-cover"
        sizes="100vw"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-primary via-primary/60 to-primary/10" aria-hidden="true" />
      <div className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-20 pt-40">
        <p className="hero-fade mb-6 text-sm font-medium uppercase tracking-[0.2em] text-accent">Global macro &amp; derivatives</p>
        <h1 className="hero-fade max-w-3xl text-balance font-serif text-5xl leading-[1.05] text-primary-foreground md:text-7xl">
          Understanding Markets.
          <br />
          Structuring Risk.
        </h1>
        <p className="hero-fade-2 mt-6 max-w-xl text-pretty text-lg leading-relaxed text-primary-foreground/80">
          Exploring global macroeconomic trends, derivatives strategies, and portfolio risk through research, technology, and
          market simulation.
        </p>
        <div className="hero-fade-3 mt-10 flex flex-wrap gap-4">
          <a
            href="#approach"
            className="inline-flex items-center gap-2 rounded-full bg-accent px-6 py-3 font-medium text-accent-foreground transition-opacity hover:opacity-90"
          >
            Our Approach
            <ArrowRight className="size-4" aria-hidden="true" />
          </a>
          <a
            href="#contact"
            className="inline-flex items-center rounded-full border border-primary-foreground/40 px-6 py-3 font-medium text-primary-foreground transition-colors hover:bg-primary-foreground/10"
          >
            Contact
          </a>
        </div>
      </div>
    </section>
  )
}
