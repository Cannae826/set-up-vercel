import type { ReactNode } from 'react'

/* An original, generic Manhattan-style skyline at dusk, drawn in forest greens (no photograph, no licensing needed).
 * Deterministic: the same seed always draws the same skyline, so server and client render identically.
 * To use a licensed photograph instead, place it at /public/images/new-york.jpg and pass `photo`. */

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
}

type Tower = { x: number; w: number; h: number; spire: number; crown: number }

function towers(seed: number, count: number, minH: number, maxH: number, peakAt: number): Tower[] {
  const r = rng(seed)
  const out: Tower[] = []
  let x = -20
  for (let i = 0; i < count && x < 1640; i++) {
    const w = 26 + r() * 46
    const dist = Math.abs(x - peakAt) / 900
    const h = minH + (maxH - minH) * Math.max(0.12, 1 - dist) * (0.45 + r() * 0.55)
    out.push({ x, w, h, spire: r() > 0.9 ? 18 + r() * 40 : 0, crown: r() > 0.7 ? 1 : 0 })
    x += w + r() * 6
  }
  return out
}

const FAR = towers(7, 80, 60, 300, 1050)
const NEAR = towers(19, 70, 40, 230, 520)
const HORIZON = 690

function layer(list: Tower[], fill: string, base: number, windows: boolean, seed: number) {
  const r = rng(seed)
  return list.map((t, i) => {
    const top = base - t.h
    const lights: ReactNode[] = []
    if (windows) {
      for (let y = top + 14; y < base - 10; y += 16) {
        for (let x = t.x + 6; x < t.x + t.w - 6; x += 10) {
          if (r() > 0.965) lights.push(<rect key={`${x}-${y}`} x={x} y={y} width="3" height="5" fill="#d49a36" fillOpacity={0.35 + r() * 0.3} />)
        }
      }
    }
    return (
      <g key={i}>
        <rect x={t.x} y={top} width={t.w} height={t.h} fill={fill} />
        {t.crown ? <path d={`M${t.x + t.w * 0.2} ${top} L${t.x + t.w / 2} ${top - t.w * 0.35} L${t.x + t.w * 0.8} ${top} Z`} fill={fill} /> : null}
        {t.spire ? <rect x={t.x + t.w / 2 - 1.5} y={top - t.spire} width="3" height={t.spire} fill={fill} /> : null}
        {lights}
      </g>
    )
  })
}

export function Skyline({ photo }: { photo?: string }) {
  if (photo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover object-bottom opacity-60 grayscale-[35%]" />
  }
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 h-full w-full">
      <defs>
        <linearGradient id="ny-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0c241b" />
          <stop offset="0.55" stopColor="#173a2b" />
          <stop offset="0.78" stopColor="#3a4a32" />
          <stop offset="1" stopColor="#5b5a38" />
        </linearGradient>
        <linearGradient id="ny-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#173a2b" />
          <stop offset="1" stopColor="#0a1f17" />
        </linearGradient>
      </defs>
      <rect width="1600" height="900" fill="url(#ny-sky)" />
      <g opacity="0.85">{layer(FAR, '#2b5541', HORIZON, false, 3)}</g>
      <g>{layer(NEAR, '#183d2c', HORIZON, true, 11)}</g>
      <rect y={HORIZON} width="1600" height={900 - HORIZON} fill="url(#ny-water)" />
      <g opacity="0.18" transform={`translate(0 ${HORIZON * 2}) scale(1 -1)`}>{layer(NEAR, '#1f4434', HORIZON, false, 5)}</g>
      {[0, 1, 2, 3, 4].map((i) => (
        <line key={i} x1={200 + i * 260} x2={320 + i * 260} y1={HORIZON + 30 + i * 22} y2={HORIZON + 30 + i * 22} stroke="#d49a36" strokeOpacity="0.12" />
      ))}
    </svg>
  )
}
