import { SiteHeader } from '@/components/site-header'
import { Hero } from '@/components/hero'
import { About, Approach, NewYork, Philosophy, SiteFooter, Strategies, Technology } from '@/components/sections'

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main>
        <Hero />
        <About />
        <Approach />
        <Strategies />
        <Technology />
        <Philosophy />
        <NewYork />
      </main>
      <SiteFooter />
    </>
  )
}
