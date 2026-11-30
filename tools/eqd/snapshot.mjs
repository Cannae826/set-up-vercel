// Writes public/eqd/data/market.json — a daily FRED snapshot used when the live /api/eqd proxy cannot reach FRED.
// Run by .github/workflows/eqd-data.yml (GitHub runners can reach fred.stlouisfed.org). Values are passed through as published.
import { writeFileSync, mkdirSync } from 'node:fs'
import { CATALOG, fred } from '../../lib/eqd/sources.mjs'

const ids = Object.keys(CATALOG)
const out = await fred(ids)
const n = Object.keys(out.series).length
if (n < ids.length / 2) { console.error(`Only ${n}/${ids.length} series fetched; not overwriting snapshot`, out.errors); process.exit(1) }
mkdirSync(new URL('../../public/eqd/data/', import.meta.url), { recursive: true })
writeFileSync(new URL('../../public/eqd/data/market.json', import.meta.url), JSON.stringify({ ...out, snapshot: new Date().toISOString() }))
console.log(`snapshot: ${n}/${ids.length} series`, Object.keys(out.errors))
