// @ts-check
/* MRO — maintenance, repair & overhaul: engine families on aircraft observed now (OpenAP default engine — an estimate),
 * MRO/aftermarket company financials (SEC). Maintenance events and shop visits are not public data. */
import { esc } from "/eqd/ui.js";
import { LIVE, onLive, aircraftDb, sec, latest, money, tag, unavailable, n0, utc } from "./feed.js";
import { resolveType, engineOf } from "./ref.js";
import { COMPANIES, byId, engineOem } from "./registry.js";

export async function mount(root) {
  const db = await aircraftDb(), mro = COMPANIES.filter((c) => /MRO|Aftermarket|Components|parts/i.test(c.kind));
  root.innerHTML = `<section class="card"><header><h2><span class="code">MRO</span>Maintenance, Repair &amp; Overhaul</h2><span id="st"></span></header>
    <h3>Engine families on aircraft observed now ${tag("estimated", "ADS-B gives the airframe type, not the engine; each aircraft is assigned its type's OpenAP default engine")}</h3><div class="tscroll" id="eng"></div>
    <p class="note">The installed base drives engine shop-visit demand. This view assigns each observed aircraft its type's default engine; actual engine fit per airframe needs a fleet database (licensed). Only OpenAP-modelled types are counted.</p></section>
    <div class="grid2"><section class="card"><header><h2>Companies</h2></header><div id="sec"><p class="muted">Loading SEC EDGAR…</p></div></section>
    <section class="card"><header><h2>Not available</h2></header><dl class="kv"><dt>Shop visits, maintenance events, AOG</dt><dd>${unavailable("Operator / MRO records — not public")}</dd><dt>MRO market size & forecasts</dt><dd>${unavailable("Consultancy reports (e.g. Oliver Wyman, AeroDynamic) — licensed")}</dd><dt>Airworthiness directives</dt><dd>${unavailable("FAA DRS / EASA AD database — public, not yet integrated")}</dd></dl></section></div>`;
  const paint = () => { if (!LIVE.meta) return; const m = new Map(); let n = 0; for (const a of LIVE.list) { const k = resolveType(db, a.type); if (!k) continue; const e = db.types[k].engine; if (!e?.default) continue; n++; const key = e.default; const x = m.get(key) || { n: 0, eng: 0, types: new Set() }; x.n++; x.eng += e.number; x.types.add(k); m.set(key, x); }
    root.querySelector("#st").innerHTML = `${tag("observed")} aircraft · <span class="muted">${utc(LIVE.meta.generated)}</span>`;
    root.querySelector("#eng").innerHTML = `<table class="t"><tr><th class="l">Default engine</th><th class="l">Engine OEM</th><th class="l">EEDB manufacturer</th><th>Aircraft</th><th>Engines</th><th class="l">Types</th></tr>${[...m].sort((a, b) => b[1].eng - a[1].eng).map(([k, v]) => `<tr><td class="l">${esc(k)}</td><td class="l">${esc(byId(engineOem(k) || "")?.name || "—")}</td><td class="l">${esc(engineOf(db, k)?.manufacturer || "—")}</td><td>${n0(v.n)}</td><td>${n0(v.eng)}</td><td class="w">${[...v.types].join(", ")}</td></tr>`).join("")}</table><p class="src">${n0(n)} aircraft of OpenAP-modelled types in the snapshot. Sources: live ADS-B; OpenAP engine defaults; ICAO EEDB.</p>`; };
  const off = onLive(paint);
  const tick = mro.filter((c) => c.ticker); sec(tick.map((c) => c.ticker)).then((j) => { root.querySelector("#sec").innerHTML = `<table class="t"><tr><th class="l">Company</th><th class="l">Role</th><th>FY</th><th>Revenue</th><th>Op. income</th></tr>${mro.map((c) => { const f = c.ticker ? j.companies?.[c.ticker] : null, r = latest(f, "revenue"), o = latest(f, "operatingIncome"); return `<tr><td class="l">${esc(c.name)}</td><td class="l">${esc(c.kind)}</td><td>${r?.end?.slice(0, 4) || "—"}</td><td>${c.ticker ? money(r?.val) : `<span class="muted" title="${esc(c.note || "")}">not SEC</span>`}</td><td>${c.ticker ? money(o?.val) : ""}</td></tr>`; }).join("")}</table><p class="src">SEC EDGAR, latest 10-K, consolidated ${tag("reported")}</p>`; }).catch((e) => { root.querySelector("#sec").innerHTML = `<p class="warn">SEC EDGAR unavailable: ${esc(e.message)}</p>`; });
  return { dispose: off };
}
