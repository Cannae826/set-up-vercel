// @ts-check
/* Satellite Alt-Data Lab — EXPERIMENTAL (§84). Satellite-derived indicators as research proxies around publicly documented
 * infrastructure catalysts. Nothing here measures revenue, electricity consumption, compute utilization or project
 * completion. Free NASA GIBS imagery only; every value carries its acquisition date and the catalyst's publication date. */
import { ANNOUNCED, CONTRACTS, EVENTS } from "./registry.js";
import { infraState as st, loadInfraData } from "./infra.js";
import { IMAGERY, clampDate } from "./infra-compare.js";
import { $, esc, note, src } from "./ui.js";

const DAY = 86400000, iso = (t) => new Date(t).toISOString().slice(0, 10);
const INDICATORS = [
  ["Regional night-time lights", "Implemented as a proxy", "VIIRS Day/Night Band daily rendered tiles (≈750 m) and the 2012 / 2016 composites, sampled in a small box around a site. Uncalibrated rendered brightness — not radiance (calibrated NASA Black Marble VNP46 products need an Earthdata download pipeline, not built)."],
  ["Land development change", "Visual comparison only", "Before/after imagery in the Infrastructure Map (VIIRS / MODIS 250 m daily; NAIP ≈1 m single cached acquisition). No automated land-cover classification."],
  ["Publicly documented infrastructure expansion", "Linked to catalysts", "Sites come from the Catalyst Monitor registry (primary-source announcements); imagery is context, never confirmation."],
  ["Renewable energy development", "Visual comparison only", "Large solar farms can be visible at 250 m; smaller sites are not. Requires NAIP-class dated imagery for change detection (not available free by date here)."],
  ["Regional industrial activity", "Not implemented", "Would need calibrated, cloud-screened multi-year night-light or thermal series and a validation design."],
];
/** Catalyst sites with a documented location (WRI GPPD record) and milestone dates from primary-source announcements. */
async function sites() {
  const D = await loadInfraData(), out = [];
  for (const c of CONTRACTS) { const p = c.gppd && D.byId.get(c.gppd); out.push({ id: c.id, name: c.asset, lon: p?.lon, lat: p?.lat, tickers: [c.seller, c.buyer], locNote: p ? "Location: WRI GPPD plant record" : c.locNote, milestones: EVENTS.filter((e) => e.source === c.source).map((e) => ({ date: e.date, title: e.title })), announced: c.announced }); }
  for (const a of ANNOUNCED) { const p = D.byId.get(a.gppd); const ev = EVENTS.filter((e) => /Homer City/.test(e.title) && a.name.includes("Homer City")); out.push({ id: a.gppd, name: a.name, lon: p?.lon, lat: p?.lat, tickers: [...new Set(ev.flatMap((e) => e.companies))], locNote: a.locNote, milestones: ev.map((e) => ({ date: e.date, title: e.title })), announced: ev[0]?.date || "" }); }
  return out;
}
/** Mean rendered luminance (0–255) of a GIBS WMS image in a box around a point; null if no pixels / not reachable. */
export async function sampleBrightness(layer, date, lon, lat, half = 0.12) {
  const L = IMAGERY[layer], bbox = [lon - half, lat - half * 0.8, lon + half, lat + half * 0.8].map((x) => x.toFixed(4)).join(",");
  const u = `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=${L.gibs}&STYLES=&SRS=EPSG:4326&BBOX=${bbox}&WIDTH=48&HEIGHT=40&FORMAT=${encodeURIComponent(L.fmt)}${L.dated ? `&TIME=${date}` : ""}`;
  const r = await fetch(u, { mode: "cors" }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const bmp = await createImageBitmap(await r.blob()), c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d")); g.drawImage(bmp, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
  let s = 0, n = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 8) continue; s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++; }
  return n ? { mean: s / n, coverage: n / (d.length / 4) } : null;
}
export const median = (xs) => { const a = xs.filter((x) => x != null).sort((p, q) => p - q); return a.length ? (a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2) : null; };

export async function mountSatLab(root) {
  const S = await sites(), mapped = S.filter((x) => x.lon != null);
  let cur = mapped[0], before = "", after = "";
  const reset = () => { const ev = Date.parse(cur?.announced || "") || Date.now() - 365 * DAY; before = clampDate("dnb", iso(ev - 30 * DAY)); after = clampDate("dnb", iso(Math.min(Date.now() - 3 * DAY, ev + 365 * DAY))); };
  reset();
  root.innerHTML = `<section class="card"><header><h2>Satellite Alt-Data Lab</h2><span class="badge hyp">Experimental · research proxy</span></header>
    <p class="note">Satellite-derived indicators around publicly documented infrastructure catalysts. They are <b>research proxies</b>: they do not measure company revenue, electricity consumption, computing utilization or project completion, and nothing is inferred from imagery alone.</p>
    <h3>Indicators</h3><div class="tscroll"><table class="t"><thead><tr><th>Indicator</th><th>Status</th><th>Method and limits</th></tr></thead><tbody>${INDICATORS.map(([a, b, c]) => `<tr><td>${a}</td><td>${b}</td><td style="white-space:normal;text-align:left">${c}</td></tr>`).join("")}</tbody></table></div>
    <div class="satgrid">
      <div><h3>Catalyst site</h3><select id="site">${S.map((x) => `<option value="${esc(x.id)}" ${x.lon == null ? "disabled" : ""}>${esc(x.name)}${x.lon == null ? " — no mapped location" : ""}</option>`).join("")}</select><div id="siteinfo"></div>
        <h3>Windows (point-in-time)</h3><label class="fld"><span>Before (≤ announcement)</span><input type="date" id="before"></label><label class="fld"><span>After</span><input type="date" id="after"></label>
        <div class="row"><a href="#" id="cmp" data-go="infrastructure">Open imagery comparison (true colour) →</a><a href="#" id="cmpn" data-go="infrastructure">Night-lights comparison →</a></div>
        <div class="row"><button id="samp">Sample night-light brightness</button></div></div>
      <div id="out"><p class="muted">Choose a site and press “Sample night-light brightness”.</p></div></div>
    <h3>Methodology and uncertainty</h3>
    <p class="note">Brightness index = mean luminance (0–255) of the rendered NASA GIBS image in a ≈0.24° × 0.19° box around the site, for the 5 nights centred on each window date; the median of nights with imagery is reported. Rendered tiles use a non-linear colour stretch, so the index is ordinal at best. Moonlight, clouds, snow, wildfire, aurora, stray light and seasonal vegetation all change it; a 750 m pixel mixes the site with its surroundings. A change is a prompt for research, not evidence of construction, operation or demand. Use the Catalyst Monitor event study for price reactions, keeping in mind that announcements, not imagery, are the information events.</p>
    ${src("Imagery: NASA GIBS (VIIRS SNPP Day/Night Band ENCC; VIIRS City Lights 2012; Black Marble 2016) — NASA imagery is generally free to use with attribution. Sites and dates: primary-source announcements in the Catalyst Monitor registry; plant coordinates from WRI GPPD (CC BY 4.0).")}
    <div class="row"><a data-go="equities/catalysts" href="#">Catalyst Monitor & event study →</a><a href="/terminal/space/satellites">Earth-observation satellite orbits (Space Explorer) ↗</a></div></section>`;
  const info = () => { $("#siteinfo").innerHTML = cur ? `<p class="note">${esc(cur.locNote)} · ${cur.lat.toFixed(3)}°, ${cur.lon.toFixed(3)}°</p>${cur.milestones.length ? `<p class="note">Milestones: ${cur.milestones.map((m) => `${m.date} — ${esc(m.title)}`).join("; ")}</p>` : ""}<div class="row">${cur.tickers.map((t) => `<a data-go="equities/${t}" href="#">${t} research</a>`).join("")}</div>` : ""; /** @type {HTMLInputElement} */ ($("#before")).value = before; /** @type {HTMLInputElement} */ ($("#after")).value = after; };
  info();
  root.addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); if (t.id === "site") { cur = mapped.find((x) => x.id === t.value) || cur; reset(); info(); } if (t.id === "before") before = clampDate("dnb", t.value); if (t.id === "after") after = clampDate("dnb", t.value); info(); });
  root.addEventListener("click", async (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (t.id === "cmp" || t.id === "cmpn") { const night = t.id === "cmpn"; st.view = "map"; st.comparePreset = { center: [cur.lon, cur.lat], zoom: night ? 8 : 9, a: night ? "dnb" : "viirs", b: night ? "dnb" : "viirs", before, after, milestones: cur.milestones }; return; } // app router then opens the map
    if (t.id !== "samp" || !cur) return;
    const out = $("#out"); out.innerHTML = `<p class="loading">Sampling NASA GIBS…</p>`;
    const nights = (d) => [-2, -1, 0, 1, 2].map((k) => clampDate("dnb", iso(Date.parse(d) + k * DAY)));
    try {
      const run = async (d) => Promise.all(nights(d).map(async (n) => ({ n, v: await sampleBrightness("dnb", n, cur.lon, cur.lat).catch(() => null) })));
      const [b, a, c12, b16] = await Promise.all([run(before), run(after), sampleBrightness("cl2012", "", cur.lon, cur.lat).catch(() => null), sampleBrightness("bm2016", "", cur.lon, cur.lat).catch(() => null)]);
      const mb = median(b.map((x) => x.v?.mean)), ma = median(a.map((x) => x.v?.mean)), pit = cur.announced && before <= cur.announced;
      if (mb == null && ma == null && !c12 && !b16) throw new Error("no imagery returned (source unreachable or blocked by CORS)");
      const row = (x) => `<tr><td>${x.n}</td><td>${x.v ? x.v.mean.toFixed(1) : "—"}</td><td>${x.v ? Math.round(x.v.coverage * 100) + "%" : "no data"}</td></tr>`;
      out.innerHTML = `<h3>Rendered night-light brightness index — ${esc(cur.name)}</h3><span class="badge hyp">Proxy · uncalibrated</span>
        <dl class="kv"><dt>Before window median (${before} ±2 nights)</dt><dd>${mb == null ? "—" : mb.toFixed(1)}</dd><dt>After window median (${after} ±2 nights)</dt><dd>${ma == null ? "—" : ma.toFixed(1)}</dd><dt>After ÷ before</dt><dd>${mb && ma != null ? (ma / mb).toFixed(2) + "×" : "—"}</dd><dt>City Lights 2012 composite</dt><dd>${c12 ? c12.mean.toFixed(1) : "—"}</dd><dt>Black Marble 2016 composite</dt><dd>${b16 ? b16.mean.toFixed(1) : "—"}</dd><dt>Point-in-time check</dt><dd>${pit ? "Before window ends on or before the announcement" : `<span class="warn">Before window is after the announcement (${esc(cur.announced || "date unknown")})</span>`}</dd></dl>
        <details><summary>Per-night values</summary><table class="t"><thead><tr><th>Night (acquisition date)</th><th>Index</th><th>Pixels with data</th></tr></thead><tbody>${[...b, ...a].map(row).join("")}</tbody></table></details>
        ${note("Composites 2012 vs 2016 use different products and processing — do not read their difference as growth. Daily nights are not cloud- or moon-screened here.")}`;
    } catch (err) { out.innerHTML = `<p class="warn">Sampling unavailable: ${esc(String(/** @type {any} */ (err).message || err))}. The comparison view still works for visual inspection.</p>`; }
  });
}
