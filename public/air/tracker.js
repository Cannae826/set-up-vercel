// @ts-check
/* Shared live tracker: 3D globe + search + filters + selected-aircraft panel (used by OVRV and LIVE) and the
 * aircraft/flight card (also used by FLTS). Every field carries its status: observed (ADS-B), estimated (computed
 * here), historical, or unavailable (needs a licensed provider). */
import { esc } from "/eqd/ui.js";
import { LIVE, onLive, track, searchLive, aircraftDb, airlines, airportMap, displayPos, gcKm, tag, unavailable, n0, ago, utc, freshness, STALE_S, EXTRAP_CAP_S } from "./feed.js";
import { serviceClass, opIcao, regionOf, REGIONS, hexCountry, manufacturer, resolveType, fuelFlow, callsignCandidates, classify, CARGO, CO2_PER_KG_FUEL } from "./ref.js";
import { createGlobe, CLASS_COL } from "./globe3d.js";

export const SCHED_WHY = "Origin, destination, schedule, gate and delay data need a licensed schedule provider (e.g. AeroDataBox, Aviationstack or FlightAware AeroAPI). None is configured — see DATA.";
let REF = null;
/** Reference data used for enrichment (airline names, airports, OpenAP). Loaded once. */
export async function ref() { if (!REF) REF = Promise.all([airlines().catch(() => ({ byIcao: {} })), airportMap().catch(() => null), aircraftDb().catch(() => null)]).then(([al, ap, db]) => ({ al: al.byIcao || {}, ap, db })); return REF; }
export function enrich(a, R) { if (a._e) return a; a.op = opIcao(a.callsign); a.svc = serviceClass(a.callsign, a.cat); a.region = regionOf(a.lat, a.lon); a.opName = a.op ? (CARGO[a.op] || R?.al?.[a.op]?.[1] || null) : null; a._e = 1; return a; }
export function nearestAirport(R, lat, lon, sizes = "L") { if (!R?.ap) return null; let best = null, bd = 1e9; for (const x of R.ap.map.values()) { if (!sizes.includes(x.size)) continue; const d = gcKm(lat, lon, x.lat, x.lon); if (d < bd) { bd = d; best = x; } } return best ? { ...best, km: bd } : null; }

/** Detailed card for one aircraft (observed fields + estimates + explicit unavailable schedule fields). */
export function aircraftCard(a, R, { trailN = 0, error = null } = {}) {
  enrich(a, R); const now = Date.now() / 1000, p = displayPos(a, now), code = R?.db ? resolveType(R.db, a.type) : null, t = code ? R.db.types[code] : null;
  const ff = R?.db && a.type && a.gs && a.alt && !a.ground ? fuelFlow(R.db, a.type, a.gs, a.alt, a.vs || 0) : null, near = nearestAirport(R, a.lat, a.lon, "LM"), ctry = hexCountry(a.hex);
  const obs = (v) => (v == null || v === "" ? unavailable("not transmitted by this aircraft") : `${v} ${tag(p.stale ? "stale" : "observed")}`);
  const row = (k, v) => `<dt>${k}</dt><dd>${v}</dd>`;
  return `<header style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><div><h2 style="font-size:20px">${esc(a.callsign || a.reg || a.hex.toUpperCase())}</h2><div class="muted">${esc(a.opName || (a.op ? `Operator ${a.op}` : "Operator not identified from callsign"))}</div></div><span class="st ${p.stale ? "st-stale" : "st-observed"}">${p.stale ? "Stale" : "Live"}</span></header>
  ${error ? `<p class="note warn">${esc(error)}</p>` : ""}
  <h3>Observed (ADS-B / Mode S)</h3><dl class="kv">
    ${row("Callsign", obs(esc(a.callsign)))}${row("ICAO 24-bit address", `${esc(a.hex.toUpperCase())} ${tag("observed")}`)}${row("Registration", obs(esc(a.reg)))}${row("Aircraft type", obs(a.type ? `${esc(a.type)}${t ? ` · ${esc(t.name)}` : ""}` : ""))}
    ${row("Altitude", a.ground ? `On ground ${tag("observed")}` : obs(a.alt != null ? `${n0(a.alt)} ft` : null))}${row("Ground speed", obs(a.gs != null ? `${n0(a.gs)} kt` : null))}${row("Track", obs(a.track != null ? `${a.track}°` : null))}${row("Vertical rate", obs(a.vs != null ? `${n0(a.vs)} ft/min` : null))}
    ${row("Squawk", obs(esc(a.squawk)))}${row("Last position", `${a.lat.toFixed(3)}, ${a.lon.toFixed(3)}`)}${row("Observed at", `${utc(a.ts)} · ${ago(now - a.ts)}`)}${row("Source", `${esc(a.srcName || "")}`)}
  </dl>
  <h3>Estimated / inferred</h3><dl class="kv">
    ${row("Displayed position", p.stale ? `Frozen — no update for over ${STALE_S}s ${tag("stale")}` : p.extrap ? `Projected ${Math.round(p.extrap)}s ahead on track (cap ${EXTRAP_CAP_S}s) ${tag("estimated")}` : `As observed ${tag("observed")}`)}
    ${row("Manufacturer", a.type ? `${esc(manufacturer(a.type))} ${tag("estimated", "From the ICAO type designator")}` : unavailable("type not transmitted"))}
    ${row("Registration country", ctry ? `${esc(ctry)} ${tag("estimated", "Inferred from the ICAO 24-bit address block")}` : unavailable("address block not mapped"))}
    ${row("Service", `${a.svc === "cargo" ? "Cargo operator" : a.svc === "passenger" ? "Airline (passenger or mixed)" : "Other / GA / unidentified"} ${tag("estimated", "From the callsign prefix and ADS-B emitter category")}`)}
    ${row("Nearest airport", near ? `${esc(near.iata)} · ${n0(near.km)} km ${tag("estimated")}` : "—")}
    ${row("Fuel burn now", ff ? `${n0(ff.kgPerS * 3600)} kg/h · CO₂ ${n0(ff.kgPerS * 3600 * CO2_PER_KG_FUEL)} kg/h ${tag("estimated", `${ff.model}; assumed mass ${n0(ff.mass)} kg (OEW + 60% of payload+fuel range); ISA atmosphere; no wind`)}` : unavailable(code ? "needs airborne speed and altitude" : "type not in the OpenAP set"))}
    ${t ? row("Typical seats (OpenAP)", `${t.pax?.low ?? "—"}–${t.pax?.high ?? t.pax?.max ?? "—"} ${tag("reported", "OpenAP aircraft data; not this airframe's cabin")}`) : ""}
    ${trailN ? row("Session trail", `${trailN} observed points`) : ""}
  </dl>
  <h3>Schedule</h3><dl class="kv">${["Origin", "Destination", "Scheduled / estimated times", "Gate & terminal", "Delay"].map((k) => row(k, unavailable(SCHED_WHY))).join("")}</dl>
  <p class="src">Positions: ${esc(a.srcName || "ADS-B network")} (community receivers; coverage gaps over oceans and remote areas). Not for operational use.</p>`;
}

/** Interpret a search query → candidates on the live list (local) and a server lookup plan. */
export function plan(q, R) {
  const kind = classify(q), s = String(q || "").trim().toUpperCase().replace(/\s+/g, "");
  if (kind === "hex") return { kind, server: { hex: [s.toLowerCase()] } };
  if (kind === "reg") return { kind, server: { reg: [s] } };
  if (kind === "flight") return { kind, server: { callsign: callsignCandidates(s, R.al) } };
  if (kind === "airport") return { kind, airport: R.ap?.map.get(s) || R.ap?.byIcao.get(s) || null, server: /^[A-Z]{3}$/.test(s) && R.al[s] ? { callsign: [] } : null, airline: R.al[s] ? s : null };
  const t = String(q || "").trim().toLowerCase(); const al = Object.entries(R.al).filter(([, v]) => String(v[1]).toLowerCase().includes(t) || String(v[2] || "").toLowerCase() === t).slice(0, 6);
  return { kind: "text", airlines: al.map(([k, v]) => ({ icao: k, iata: v[0], name: v[1] })) };
}

export async function mountTracker(root, q, go, { overview = false } = {}) {
  const R = await ref();
  root.innerHTML = `<section class="card"><header><h2><span class="code">${overview ? "OVRV" : "LIVE"}</span>${overview ? "SIMBA AIR — Global Aviation Overview" : "Live Globe"}</h2><span id="fr"></span></header>
    <form class="searchbar" id="sf" role="search"><input id="sq" autocomplete="off" placeholder="Flight (UA1, CX831), callsign (UAL1), registration (N12345), ICAO24 (a1b2c3), airline, or airport (JFK)" aria-label="Search flights, aircraft, airlines and airports"><button class="pri">Search</button></form><div id="sr" class="results"></div></section>
    <div class="tracker"><div class="globe" id="gl"><div class="hud"><button id="b-fol" aria-pressed="false" disabled>Follow</button><button id="b-clr" disabled>Clear</button><button id="b-home">Reset view</button></div><div class="legendbox"><i style="color:${CLASS_COL.passenger}">▲</i> airline <i style="color:${CLASS_COL.cargo}">▲</i> cargo operator <i style="color:${CLASS_COL.other}">▲</i> other <i style="color:${CLASS_COL.stale}">▲</i> stale <i style="color:${CLASS_COL.selected}">▲</i> selected · <span style="color:#3B82F6">■</span> large airport · altitude ×15</div><div class="ctip" id="tip" hidden></div></div>
      <aside class="panel" id="pn"></aside></div>
    <section class="card"><div class="filters" id="flt">
      <label><input type="checkbox" data-c="passenger" checked> Airline</label><label><input type="checkbox" data-c="cargo" checked> Cargo</label><label><input type="checkbox" data-c="other" checked> Other</label>
      <label>Region <select id="f-reg"><option value="">All</option>${Object.keys(REGIONS).map((r) => `<option>${r}</option>`).join("")}<option>Other / oceanic</option></select></label>
      <label>Altitude <select id="f-alt"><option value="">All</option><option value="g">On ground</option><option value="0-10000">Below 10,000 ft</option><option value="10000-30000">10–30k ft</option><option value="30000-99999">Above 30,000 ft</option></select></label>
      <label>Operator <input id="f-op" size="5" placeholder="ICAO e.g. DAL"></label><label><input type="checkbox" id="f-stale"> Hide stale</label><span class="muted" id="fcount"></span></div>
      <p class="src" id="srcline"></p></section>
    ${overview ? `<section class="card"><header><h2>Observed right now</h2><span class="muted" id="per"></span></header><div class="tiles" id="tiles"></div><div class="grid3" style="margin-top:10px"><div><h3>By region</h3><div id="t-reg"></div></div><div><h3>Top operators (callsign prefix)</h3><div id="t-op"></div></div><div><h3>Top aircraft types</h3><div id="t-ty"></div></div></div>
      <p class="note">Counts are aircraft observed in the shared snapshot — not total global traffic. Coverage is limited to community ADS-B receivers in the tiled regions (plus OpenSky when configured); oceanic flights are under-counted.</p></section>
      <section class="card"><header><h2>Explore</h2></header><div class="row">${[["airp", "AIRP Airports"], ["airl", "AIRL Airlines"], ["splc", "SPLC Supply chain"], ["acft", "ACFT Aircraft types"], ["fuel", "FUEL Jet fuel"], ["carg", "CARG Air cargo"], ["risk", "RISK Scenarios"], ["data", "DATA Sources & freshness"]].map(([s, l]) => `<a class="btn" href="/terminal/air/${s}" data-go="${s}">${l}</a>`).join("")}</div></section>` : ""}`;
  const $ = (s) => /** @type {HTMLElement} */ (root.querySelector(s));
  const pn = $("#pn"), tip = $("#tip"); let sel = null, stopTrack = null, trailN = 0, trackErr = null;
  const idle = () => { pn.innerHTML = `<h3 style="margin-top:0">Selected aircraft</h3><p class="muted">Click an aircraft on the globe or search above. Use Follow to keep it centred.</p><h3>Freshness</h3><div id="fresh2"></div><h3>How positions are drawn</h3><p class="note">Each aircraft is drawn at its last ADS-B position, advanced along its observed track and speed for at most ${EXTRAP_CAP_S} s. After ${STALE_S} s without an update it is frozen and greyed. Nothing is invented between gaps.</p>`; paintFresh2(); };
  const globe = createGlobe($("#gl"), { lat: 32, lon: -40, dist: overview ? 3.3 : 3.0,
    onSelect: (a) => { if (a) choose(a.hex, false); },
    onHover: (a, e) => { if (!a || !e) { tip.hidden = true; return; } const r = $("#gl").getBoundingClientRect(); enrich(a, R); tip.hidden = false; tip.style.left = `${Math.min(r.width - 200, e.clientX - r.left + 12)}px`; tip.style.top = `${e.clientY - r.top + 12}px`; tip.innerHTML = `<b>${esc(a.callsign || a.reg || a.hex)}</b> ${esc(a.type || "")}<br>${a.ground ? "ground" : `${n0(a.alt)} ft · ${n0(a.gs)} kt`}<br><span class="muted">${esc(a.opName || "")}</span>`; },
    onFollow: (on) => { $("#b-fol").setAttribute("aria-pressed", String(on)); },
    onImagery: () => paintSrc() });
  const aps = R.ap ? [...R.ap.map.values()].filter((x) => x.size === "L") : []; globe?.setAirports(aps);
  function choose(hex, fly = true) {
    stopTrack?.(); trailN = 0; trackErr = null; sel = hex; globe?.select(hex, { fly }); $("#b-fol").removeAttribute("disabled"); $("#b-clr").removeAttribute("disabled");
    const a0 = LIVE.byHex.get(hex); if (a0) pn.innerHTML = aircraftCard(a0, R) + actions(hex);
    stopTrack = track(hex, ({ a, trail, error }) => { if (sel !== hex || !a) return; trailN = trail.length; trackErr = error; enrich(a, R); if (!LIVE.list.includes(a) && !LIVE.list.some((x) => x.hex === a.hex)) LIVE.list.push(a); globe?.setAircraft(LIVE.list); globe?.setTrail(trail, a); pn.innerHTML = aircraftCard(a, R, { trailN, error }) + actions(hex); });
  }
  const actions = (hex) => `<div class="row"><button data-act="fol">${globe?.following ? "Stop following" : "Follow"}</button><a class="btn" href="/terminal/air/flts?hex=${hex}" data-go="flts?hex=${hex}">Open in FLTS</a></div><p class="src">Green line: positions observed since you selected it. Dashed: 10-minute projection on the current track and speed — not a flight plan.</p>`;
  pn.addEventListener("click", (e) => { const b = /** @type {HTMLElement} */ (e.target).closest("[data-act=fol]"); if (b) { const on = globe?.follow(!globe.following); $("#b-fol").setAttribute("aria-pressed", String(!!on)); b.textContent = on ? "Stop following" : "Follow"; } });
  $("#b-fol").onclick = () => { const on = globe?.follow(!globe.following); $("#b-fol").setAttribute("aria-pressed", String(!!on)); };
  $("#b-clr").onclick = () => { stopTrack?.(); stopTrack = null; sel = null; globe?.select(null, { fly: false }); globe?.follow(false); globe?.clearTrail(); $("#b-fol").setAttribute("disabled", ""); $("#b-clr").setAttribute("disabled", ""); idle(); };
  $("#b-home").onclick = () => globe?.flyTo(32, -40, overview ? 3.3 : 3.0);
  // filters
  const F = { cls: new Set(["passenger", "cargo", "other"]), reg: "", alt: "", op: "", hideStale: false };
  const altOk = (a) => { if (!F.alt) return true; if (F.alt === "g") return !!a.ground; if (a.ground || a.alt == null) return false; const [lo, hi] = F.alt.split("-").map(Number); return a.alt >= lo && a.alt < hi; };
  const pass = (a) => a.hex === sel || (F.cls.has(a.svc) && (!F.reg || a.region === F.reg) && altOk(a) && (!F.op || a.op === F.op) && (!F.hideStale || Date.now() / 1000 - a.ts <= STALE_S));
  $("#flt").addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); if (t.dataset.c) t.checked ? F.cls.add(t.dataset.c) : F.cls.delete(t.dataset.c); F.reg = /** @type {HTMLSelectElement} */ ($("#f-reg")).value; F.alt = /** @type {HTMLSelectElement} */ ($("#f-alt")).value; F.hideStale = /** @type {HTMLInputElement} */ ($("#f-stale")).checked; apply(); });
  $("#f-op").addEventListener("input", (e) => { F.op = /** @type {HTMLInputElement} */ (e.target).value.trim().toUpperCase(); apply(); });
  function apply() { globe?.setFilter(pass); $("#fcount").textContent = `${n0(LIVE.list.filter(pass).length)} shown of ${n0(LIVE.list.length)}`; }
  function paintFresh2() { const el = root.querySelector("#fresh2"); if (!el) return; const f = freshness(), m = LIVE.meta; el.innerHTML = `<p><span class="st ${f.cls}">${esc(f.label)}</span></p>${f.detail ? `<p class="note warn">${esc(f.detail)}</p>` : ""}${m ? `<dl class="kv">${m.sources.map((s) => `<dt>${esc(s.name)}</dt><dd>${s.ok ? `${n0(s.records)} records` : `<span class="muted">${esc(s.error || "no data")}</span>`}</dd>`).join("")}</dl>` : ""}`; }
  function paintSrc() { const m = LIVE.meta, im = globe?.imagery; $("#srcline").innerHTML = `Source: ${m ? m.sources.filter((s) => s.ok).map((s) => `${esc(s.name)} (${esc(s.license)})`).join(", ") || "none responding" : "—"} · snapshot ${m ? utc(m.generated) : "—"} · ${esc(m?.coverage || "")} · Imagery: NASA GIBS Blue Marble / VIIRS Black Marble${im && (im.day === "failed" || im.night === "failed") ? " (failed to load — plain globe shown)" : ""}; day/night terminator approximate.`; const fr = $("#fr"); const f = freshness(); fr.innerHTML = `<span class="st ${f.cls}" title="${esc(f.detail)}">${esc(f.label)}</span>`; }
  function stats() {
    if (!overview) return; const L = LIVE.list, m = LIVE.meta; if (!m) { $("#tiles").innerHTML = LIVE.error ? `<p class="warn">Live feed unavailable: ${esc(LIVE.error)}. No aircraft are shown rather than simulated ones.</p>` : `<p class="muted">Loading…</p>`; return; }
    const air = L.filter((a) => !a.ground).length, c = { passenger: 0, cargo: 0, other: 0 }; for (const a of L) c[a.svc]++;
    const t = (k, v, s) => `<div class="tile"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
    $("#per").innerHTML = `${tag("observed")} snapshot ${utc(m.generated)}`;
    $("#tiles").innerHTML = t("Aircraft observed", n0(L.length), "all sources, de-duplicated") + t("Airborne", n0(air), "not reporting ground") + t("On ground", n0(L.length - air), "reporting ground") + t("Airline callsigns", n0(c.passenger), "ICAO prefix + flight no.") + t("Cargo operators", n0(c.cargo), `${Object.keys(CARGO).length} dedicated cargo airlines`) + t("Other / GA", n0(c.other), "no airline callsign");
    const top = (key, n = 8) => { const m2 = new Map(); for (const a of L) { const k = key(a); if (k) m2.set(k, (m2.get(k) || 0) + 1); } return [...m2].sort((x, y) => y[1] - x[1]).slice(0, n); };
    const bars = (rows, lab) => { const mx = rows[0]?.[1] || 1; return `<table class="t">${rows.map(([k, v]) => `<tr><td class="l">${lab(k)}</td><td style="width:45%"><div class="bar"><i style="width:${(100 * v) / mx}%"></i></div></td><td>${n0(v)}</td></tr>`).join("")}</table>`; };
    $("#t-reg").innerHTML = bars(top((a) => a.region, 8), esc); $("#t-op").innerHTML = bars(top((a) => a.op), (k) => `<a href="/terminal/air/airl?icao=${k}" data-go="airl?icao=${k}">${esc(k)}</a> <span class="muted">${esc(CARGO[k] || R.al[k]?.[1] || "")}</span>`); $("#t-ty").innerHTML = bars(top((a) => a.type), (k) => `<a href="/terminal/air/acft?type=${esc(k)}" data-go="acft?type=${esc(k)}">${esc(k)}</a> <span class="muted">${esc(manufacturer(k))}</span>`);
  }
  // search
  const sr = $("#sr");
  async function doSearch(qs) {
    const p = plan(qs, R); sr.innerHTML = `<p class="muted">Searching…</p>`;
    const local = LIVE.list.filter((a) => { const s = qs.trim().toUpperCase().replace(/\s+/g, ""); return a.callsign === s || a.reg === s || a.hex === s.toLowerCase() || (p.server?.callsign || []).includes(a.callsign); });
    let found = [...local], note = "";
    if (p.kind === "airport" && p.airport) { sr.innerHTML = `<div class="r" data-ap="${p.airport.iata}"><span class="pill">AIRPORT</span><b>${esc(p.airport.iata)}</b> ${esc(p.airport.name)} · ${esc(p.airport.city)} <span class="muted">— view aircraft observed nearby</span></div>${p.airline ? `<div class="r" data-op="${p.airline}"><span class="pill">AIRLINE</span><b>${p.airline}</b> ${esc(R.al[p.airline][1])} <span class="muted">— filter the globe</span></div>` : ""}`; return; }
    if (p.kind === "text") { sr.innerHTML = p.airlines.length ? p.airlines.map((x) => `<div class="r" data-op="${x.icao}"><span class="pill">AIRLINE</span><b>${x.icao}</b>/${esc(x.iata)} ${esc(x.name)} <span class="muted">— ${n0(LIVE.list.filter((a) => a.op === x.icao).length)} observed now; filter the globe</span></div>`).join("") : `<p class="muted">No match. Try a flight number (BA117), callsign (BAW117), registration (G-XWBA), ICAO24 hex or airport code.</p>`; return; }
    if (p.server && Object.values(p.server).some((v) => v.length)) { try { const j = await searchLive(p.server); for (const a of j.list) if (!found.some((x) => x.hex === a.hex)) { found.push(a); if (!LIVE.byHex.has(a.hex)) { LIVE.list.push(a); LIVE.byHex.set(a.hex, a); } } if (j.errors?.length) note = `Some lookups failed: ${j.errors.join("; ")}`; } catch (e) { note = `Live lookup failed: ${/** @type {any} */ (e).message}`; } }
    found.forEach((a) => enrich(a, R)); globe?.setAircraft(LIVE.list);
    sr.innerHTML = (found.length ? found.map((a) => `<div class="r" data-hex="${a.hex}"><span class="pill">${p.kind === "flight" ? "FLIGHT" : p.kind.toUpperCase()}</span><b>${esc(a.callsign || "—")}</b> ${esc(a.reg || "")} ${esc(a.type || "")} <span class="muted">${esc(a.opName || "")} · ${a.ground ? "on ground" : `${n0(a.alt)} ft`} · ${ago(Date.now() / 1000 - a.ts)}</span></div>`).join("") : `<p class="muted">No tracked aircraft matches “${esc(qs)}” right now${p.server?.callsign?.length ? ` (tried callsigns ${esc(p.server.callsign.join(", "))})` : ""}. The flight may not be airborne, may be outside receiver coverage, or may use a different callsign. Schedules are not available without a licensed provider.</p>`) + (note ? `<p class="note warn">${esc(note)}</p>` : "");
    if (found.length === 1) choose(found[0].hex);
  }
  $("#sf").addEventListener("submit", (e) => { e.preventDefault(); const v = /** @type {HTMLInputElement} */ ($("#sq")).value.trim(); if (v) doSearch(v); });
  sr.addEventListener("click", (e) => { const r = /** @type {HTMLElement} */ (e.target).closest(".r"); if (!r) return; if (r.dataset.hex) choose(r.dataset.hex); if (r.dataset.ap) go(`airp?iata=${r.dataset.ap}`); if (r.dataset.op) { /** @type {HTMLInputElement} */ ($("#f-op")).value = r.dataset.op; F.op = r.dataset.op; apply(); } });
  idle();
  const off = onLive((L) => { for (const a of L.list) enrich(a, R); globe?.setAircraft(L.list); apply(); paintSrc(); paintFresh2(); stats(); if (sel && !LIVE.byHex.has(sel)) { /* keep tracking via search */ } });
  if (q.get("lat") && q.get("lon")) setTimeout(() => globe?.flyTo(+(q.get("lat") || 0), +(q.get("lon") || 0), 1.45), 300);
  const pre = q.get("hex") || null; if (pre) setTimeout(() => choose(pre), 400); if (q.get("q")) { /** @type {HTMLInputElement} */ ($("#sq")).value = q.get("q") || ""; doSearch(q.get("q") || ""); }
  return { dispose() { off(); stopTrack?.(); globe?.dispose(); } };
}
