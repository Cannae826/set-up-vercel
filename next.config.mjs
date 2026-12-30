/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      { source: '/terminal', destination: '/terminal/index.html' },
      { source: '/climate', destination: '/climate/index.html' },
      { source: '/delta-one', destination: '/delta-one/index.html' },
      { source: '/delta-one-3d', destination: '/delta-one-3d/index.html' },
      { source: '/delta-one-3d/:page(clients|products|risk|network)', destination: '/delta-one-3d/index.html' },
      { source: '/terminal/energy/power-360', destination: '/power/index.html' },
      { source: '/terminal/energy/power-360/:path*', destination: '/power/index.html' },
      { source: '/terminal/energy/power', destination: '/power/index.html' },
      { source: '/terminal/energy/power/:ws(regions|generation|dispatch|congestion|storage|data-centers|trading|project-finance|risk|infrastructure|data-center-atlas|plant-atlas|satellite-research|exposure|equities)', destination: '/power/index.html' },
      { source: '/terminal/energy/power/equities/:sub', destination: '/power/index.html' },
      { source: '/terminal/air', destination: '/air/index.html' },
      { source: '/terminal/air/:ws(live|flts|airp|airl|splc|acft|flet|rout|fuel|carg|mro|leas|risk|esg|news|data)', destination: '/air/index.html' },
      { source: '/terminal/treasury', destination: '/treasury/index.html' },
      { source: '/terminal/treasury/:ws(curve|real|auctions|debt|liquidity|calc|rv|data)', destination: '/treasury/index.html' },
      { source: '/terminal/equity-derivatives', destination: '/eqd/index.html' },
      { source: '/terminal/equity-derivatives/:ws(surface|pricing|variance|book|requests|method)', destination: '/eqd/index.html' },
      { source: '/terminal/space', destination: '/space/index.html' },
      { source: '/terminal/space/:mode(satellites|solar-system)', destination: '/space/index.html' },
      { source: '/terminal/:page(global-macro|live-earth|countries|compare|g10-rates|macro-trends)', destination: '/global-macro/index.html' },
    ]
  },
  async redirects() {
    return [
      { source: '/dashboard', destination: '/terminal', permanent: false },
      { source: '/login', destination: '/terminal', permanent: false },
      { source: '/global-macro', destination: '/terminal/global-macro', permanent: false },
      // SIMBA AIR: earlier workspace slugs → current function codes (old bookmarks and open tabs)
      ...[['flights', 'live'], ['traffic', 'carg'], ['fleet', 'flet'], ['airlines', 'airl'], ['airline', 'airl'], ['airports', 'airp'], ['airport', 'airp'], ['network', 'rout'], ['supply-chain', 'splc'], ['payments', '']]
        .map(([a, b]) => ({ source: `/terminal/air/${a}`, destination: `/terminal/air${b ? '/' + b : ''}`, permanent: false })),
    ]
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
        ],
      },
    ]
  },
}

export default nextConfig
