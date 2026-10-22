import { SiteHeader } from '@/components/site-header'
import { Hero } from '@/components/hero'
import { Approach, Contact, Focus, SiteFooter, Stats } from '@/components/sections'

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <Stats />
        <Approach />
        <Focus />
        <Contact />
      </main>
      <SiteFooter />
    </>
  )
}
