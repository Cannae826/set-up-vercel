// SIMBA AIR live data connectors (server side). One cached snapshot is shared by every viewer: in-memory per
// instance plus CDN caching (s-maxage) on the route, so the upstream allowance is not consumed per user.
//   adsb.lol            https://api.adsb.lol — public, no key, data ODbL 1.0; ADSBExchange-v2 compatible; ≤ 250 nm per point query
//   airplanes.live      https://api.airplanes.live — fallback per tile; 1 request/s, non-commercial, no SLA
//   OpenSky Network     optional global layer; OAuth2 client credentials (OPENSKY_CLIENT_ID / OPENSKY_CLIENT_SECRET);
//                       anonymous access has 400 credits/day and may be blocked from cloud IPs
// Rows: [hex, callsign, reg, type, lat, lon, altFt|null, gsKt, trackDeg, baroRateFpm, category, obsEpochS, squawk, ground(0|1), src]
export const COLS = ['hex', 'callsign', 'reg', 'type', 'lat', 'lon', 'alt', 'gs', 'track', 'vs', 'cat', 'ts', 'squawk', 'ground', 'src']
export const SRC = ['adsb.lol', 'airplanes.live', 'OpenSky Network']
const UA = { 'User-Agent': 'SimbaFund-SIMBA-AIR/1.0 (research dashboard; contact cifs@columbia.edu)', Accept: 'application/json' }
/** Fixed coverage tiles (250 nm) over the densest traffic regions. Oceanic and remote areas are not covered by tiles. */
export const TILES = [
  [40.7, -74], [41.9, -87.9], [33.6, -84.4], [32.9, -97], [39.8, -104.7], [34, -118.4], [37.6, -122.4], [47.4, -122.3], [25.8, -80.3], [29.9, -95.3], [43.7, -79.6], [45.5, -73.6], [19.4, -99.1],
  [51.5, -0.5], [49, 2.5], [50, 8.6], [40.5, -3.6], [41.8, 12.3], [48.3, 16.5], [55.6, 12.6], [41, 28.8], [52.2, 20.9],
  [25.2, 55.4], [24.5, 46.7], [28.6, 77.1], [19.1, 72.9], [1.35, 103.9], [13.7, 100.7], [22.3, 113.9], [31.2, 121.4], [40.1, 116.6], [37.5, 126.8], [35.6, 139.8], [-33.9, 151.2], [-37.7, 144.8], [-23.4, -46.5], [-34.8, -58.5], [-26.1, 28.2], [30.1, 31.4], [6.6, 3.3],
]
const mem = new Map()
async function cached(key, ttl, load) { const h = mem.get(key); if (h && Date.now() - h.at < ttl) return h.v; if (h?.pending) return h.pending; const pending = load().then((v) => { mem.set(key, { at: Date.now(), v }); return v }).catch((e) => { if (h) { mem.set(key, h); return { ...h.v, stale: true, staleError: String(e.message || e) } } mem.delete(key); throw e }); mem.set(key, { ...(h || {}), pending }); return pending }
async function getJson(url, f, ms = 8000) { const r = await f(url, { headers: UA, cache: 'no-store', signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`${new URL(url).host}: HTTP ${r.status}`); return r.json() }
/** ADSBExchange-v2 aircraft object → compact row. */
export function row(a, nowS, src) {
  if (a.lat == null || a.lon == null) return null
  const ground = a.alt_baro === 'ground' ? 1 : 0, seen = Number(a.seen_pos ?? a.seen ?? 0)
  return [String(a.hex || '').toLowerCase().replace(/^~/, ''), String(a.flight || '').trim(), a.r || '', a.t || '', +(+a.lat).toFixed(4), +(+a.lon).toFixed(4), ground ? 0 : (typeof a.alt_baro === 'number' ? a.alt_baro : a.alt_geom ?? null), a.gs == null ? null : Math.round(a.gs), a.track == null ? null : Math.round(a.track), a.baro_rate ?? a.geom_rate ?? null, a.category || '', Math.round(nowS - seen), a.squawk || '', ground, src]
}
const nowOf = (j) => (j.now ? (j.now > 1e12 ? j.now / 1000 : j.now) : Date.now() / 1000)
export async function point(lat, lon, dist = 250, f = fetch) {
  const la = (+lat).toFixed(2), lo = (+lon).toFixed(2), d = Math.min(250, Math.max(5, +dist | 0))
  try { const j = await getJson(`https://api.adsb.lol/v2/point/${la}/${lo}/${d}`, f); const n = nowOf(j); return { src: 0, rows: (j.ac || j.aircraft || []).map((a) => row(a, n, 0)).filter(Boolean) } }
  catch (e1) { const j = await getJson(`https://api.airplanes.live/v2/point/${la}/${lo}/${d}`, f); const n = nowOf(j); return { src: 1, rows: (j.ac || []).map((a) => row(a, n, 1)).filter(Boolean), fallbackFrom: String(e1.message || e1) } }
}
let osTok = null
async function openskyToken(f) {
  const id = process.env.OPENSKY_CLIENT_ID, secret = process.env.OPENSKY_CLIENT_SECRET; if (!id || !secret) return null
  if (osTok && osTok.exp > Date.now() + 60000) return osTok.v
  const r = await f('https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'client_credentials', client_id: id, client_secret: secret }), signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw new Error(`OpenSky auth HTTP ${r.status}`); const j = await r.json(); osTok = { v: j.access_token, exp: Date.now() + (j.expires_in || 1800) * 1000 }; return osTok.v
}
export async function opensky(f = fetch) {
  const tok = await openskyToken(f), r = await f('https://opensky-network.org/api/states/all', { headers: { ...UA, ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, signal: AbortSignal.timeout(12000) })
  if (!r.ok) throw new Error(`opensky-network.org: HTTP ${r.status}${tok ? '' : ' (anonymous; set OPENSKY_CLIENT_ID/SECRET)'}`)
  const j = await r.json()
  return { authenticated: !!tok, rows: (j.states || []).filter((s) => s[5] != null && s[6] != null).map((s) => [String(s[0]).toLowerCase(), String(s[1] || '').trim(), '', '', +s[6].toFixed(4), +s[5].toFixed(4), s[8] ? 0 : s[7] == null ? null : Math.round(s[7] * 3.28084), s[9] == null ? null : Math.round(s[9] * 1.94384), s[10] == null ? null : Math.round(s[10]), s[11] == null ? null : Math.round(s[11] * 196.85), '', s[4] || s[3] || j.time, s[14] || '', s[8] ? 1 : 0, 2]) }
}
async function pool(items, n, fn) { const out = new Array(items.length); let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; try { out[k] = { ok: true, v: await fn(items[k]) } } catch (e) { out[k] = { ok: false, e: String(e.message || e) } } } })); return out }
/** Global snapshot: coverage tiles (adsb.lol, airplanes.live fallback) + optional OpenSky global layer, de-duplicated by ICAO24. */
export async function live(f = fetch) {
  return cached('live', 25000, async () => {
    const t0 = Date.now(), [tiles, os] = await Promise.all([pool(TILES, 4, ([la, lo]) => point(la, lo, 250, f)), (process.env.OPENSKY_CLIENT_ID ? opensky(f) : Promise.reject(new Error('not configured — set OPENSKY_CLIENT_ID / OPENSKY_CLIENT_SECRET'))).then((v) => ({ ok: true, v }), (e) => ({ ok: false, e: String(e.message || e) }))])
    const by = new Map(); let a = 0, b = 0, failed = 0
    for (const t of tiles) { if (!t.ok) { failed++; continue } for (const r of t.v.rows) { const cur = by.get(r[0]); if (!cur || r[11] > cur[11]) by.set(r[0], r); t.v.src ? b++ : a++ } }
    let osAdded = 0; if (os.ok) for (const r of os.v.rows) if (!by.has(r[0])) { by.set(r[0], r); osAdded++ }
    const gen = Date.now() / 1000
    return { generated: Math.round(gen), cols: COLS, srcNames: SRC, rows: [...by.values()].filter((r) => gen - r[11] < 300),
      sources: [{ name: 'adsb.lol', license: 'ODbL 1.0', ok: tiles.some((t) => t.ok && !t.v.src), records: a, tiles: TILES.length - failed, tilesTotal: TILES.length }, { name: 'airplanes.live', license: 'non-commercial use', ok: b > 0, records: b, role: 'per-tile fallback' }, { name: 'OpenSky Network', license: 'research / non-commercial', ok: os.ok, records: os.ok ? osAdded : 0, error: os.ok ? undefined : os.e, authenticated: os.ok ? os.v.authenticated : false }],
      coverage: 'Fixed 250 nm tiles over high-traffic regions; oceans and remote areas appear only if OpenSky is configured.', ms: Date.now() - t0 }
  })
}
const clean = (s, re) => String(s || '').toUpperCase().split(',').map((x) => x.trim()).filter((x) => re.test(x)).slice(0, 8)
/** Search by callsign(s), registration or ICAO24 hex. Live positions only — no schedules (see DATA). */
export async function search(q, f = fetch) {
  const cs = clean(q.get('callsign'), /^[A-Z0-9]{2,8}$/), reg = clean(q.get('reg'), /^[A-Z0-9-]{2,10}$/), hex = clean(q.get('hex'), /^[0-9A-F]{6}$/)
  if (!cs.length && !reg.length && !hex.length) throw Object.assign(new Error('callsign, reg or hex required'), { status: 400 })
  const key = `s:${cs}|${reg}|${hex}`
  return cached(key, 5000, async () => {
    const calls = [...(cs.length ? [`callsign/${cs.join(',')}`] : []), ...(reg.length ? [`reg/${reg.join(',')}`] : []), ...(hex.length ? [`hex/${hex.join(',').toLowerCase()}`] : [])]
    const res = await pool(calls, 3, async (c) => { try { const j = await getJson(`https://api.adsb.lol/v2/${c}`, f); return { src: 0, j } } catch (e) { const j = await getJson(`https://api.airplanes.live/v2/${c.replace(/^reg\//, 'reg/')}`, f); return { src: 1, j } } })
    const by = new Map(); for (const r of res) if (r.ok) { const n = nowOf(r.v.j); for (const a of r.v.j.ac || []) { const x = row(a, n, r.v.src); if (x) by.set(x[0], x) } }
    return { generated: Math.round(Date.now() / 1000), cols: COLS, srcNames: SRC, rows: [...by.values()], queried: { callsign: cs, reg, hex }, errors: res.filter((r) => !r.ok).map((r) => r.e) }
  })
}
const FEEDS = [['Simple Flying', 'https://simpleflying.com/feed/'], ['AeroTime', 'https://www.aerotime.aero/feed'], ['FAA newsroom', 'https://www.faa.gov/newsroom/rss.xml']]
const unent = (s) => String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;|&#8217;|&rsquo;/g, "'").replace(/&#8216;|&lsquo;/g, "'").replace(/&#822[01];|&[lr]dquo;/g, '"').replace(/&#8211;|&ndash;/g, '–').replace(/&#8212;|&mdash;/g, '—').trim()
export function parseRss(xml, publisher) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].map((m) => { const g = (t) => unent((m[0].match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)<\\/${t}>`)) || [])[1]); return { title: g('title'), link: g('link'), date: g('pubDate') ? new Date(g('pubDate')).toISOString() : null, publisher } }).filter((x) => x.title && /^https?:\/\//.test(x.link))
}
export async function news(f = fetch) {
  return cached('news', 15 * 60000, async () => {
    const res = await pool(FEEDS, 3, async ([name, url]) => { const r = await f(url, { headers: { ...UA, Accept: 'application/rss+xml, application/xml, text/xml' }, signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return parseRss(await r.text(), name).slice(0, 40) })
    return { generated: Math.round(Date.now() / 1000), items: res.flatMap((r) => (r.ok ? r.v : [])).sort((a, b) => (b.date || '').localeCompare(a.date || '')), feeds: FEEDS.map(([n, u], i) => ({ name: n, url: u, ok: res[i].ok, error: res[i].ok ? undefined : res[i].e, count: res[i].ok ? res[i].v.length : 0 })) }
  })
}
export async function handle(source, q, f = fetch) {
  try {
    if (source === 'live') { const b = await live(f); return { status: 200, body: b, maxAge: 20 } }
    if (source === 'point') { const lat = +q.get('lat'), lon = +q.get('lon'); if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return { status: 400, body: { error: 'lat/lon required' }, maxAge: 0 }; const la = Math.round(lat), lo = Math.round(lon); const b = await cached(`p:${la},${lo}`, 10000, async () => { const r = await point(la, lo, 250, f); return { generated: Math.round(Date.now() / 1000), cols: COLS, srcNames: SRC, center: [la, lo], ...r } }); return { status: 200, body: b, maxAge: 10 } }
    if (source === 'search') return { status: 200, body: await search(q, f), maxAge: 5 }
    if (source === 'news') return { status: 200, body: await news(f), maxAge: 900 }
    return { status: 404, body: { error: 'unknown source' }, maxAge: 0 }
  } catch (e) { return { status: e?.status || 502, body: { error: String(e?.message || e) }, maxAge: 0 } }
}
