// @ts-check
/* FLTS — flight search. Live positions by flight number / callsign / registration / ICAO24; schedule fields are
 * explicitly unavailable until a licensed schedule provider is configured. */
import { esc } from "/eqd/ui.js";
import { LIVE, onLive, searchLive, track, n0, ago, tag } from "./feed.js";
import { ref, enrich, plan, aircraftCard, SCHED_WHY } from "./tracker.js";

export async function mount(root, q, go) {
  const R = await ref();
  root.innerHTML = `<section class="card"><header><h2><span class="code">FLTS</span>Flight Search</h2>${tag("observed")}</header>
    <form class="searchbar" id="sf"><input id="sq" placeholder="UA1 · CX831 · BAW117 · N12345 · G-XWBA · a1b2c3" value="${esc(q.get("q") || "")}"><button class="pri">Search</button></form>
    <p class="note">Accepted: IATA flight number (converted to ICAO callsigns via the OpenFlights airline table), ICAO callsign, registration, or ICAO 24-bit address. Airline names and airports go to AIRL / AIRP. Search covers aircraft the ADS-B network is receiving now; it does not search schedules. ${esc(SCHED_WHY)}</p></section>
    <div class="grid2"><section class="card"><header><h2>Matches</h2><span class="muted" id="cnt"></span></header><div class="tscroll" id="res"><p class="muted">Enter a query.</p></div></section><section class="card" id="det"><p class="muted">Select a match to see the flight card.</p></section></div>`;
  const $ = (s) => /** @type {HTMLElement} */ (root.querySelector(s));
  let stop = null;
  function show(hex) {
    stop?.(); const a0 = LIVE.byHex.get(hex); if (a0) $("#det").innerHTML = aircraftCard(a0, R) + links(hex);
    stop = track(hex, ({ a, trail, error }) => { if (a) $("#det").innerHTML = aircraftCard(a, R, { trailN: trail.length, error }) + links(hex); else $("#det").innerHTML = `<p class="warn">${esc(error || "Not found")}</p>`; });
  }
  const links = (hex) => `<div class="row"><a class="btn pri" href="/terminal/air/live?hex=${hex}" data-go="live?hex=${hex}">Locate &amp; follow on globe</a></div>`;
  async function run(qs) {
    const p = plan(qs, R); $("#res").innerHTML = `<p class="muted">Searching…</p>`;
    if (p.kind === "airport" && p.airport) { go(`airp?iata=${p.airport.iata}`); return; }
    if (p.kind === "text") { $("#res").innerHTML = p.airlines.length ? `<p>Airlines matching “${esc(qs)}”:</p>${p.airlines.map((x) => `<p><a href="/terminal/air/airl?icao=${x.icao}" data-go="airl?icao=${x.icao}">${x.icao} / ${esc(x.iata)} — ${esc(x.name)}</a></p>`).join("")}` : `<p class="muted">No match.</p>`; return; }
    let list = [], err = "";
    try { const j = await searchLive(p.server); list = j.list; if (j.errors?.length) err = j.errors.join("; "); } catch (e) { err = String(/** @type {any} */ (e).message || e); }
    for (const a of list) { enrich(a, R); if (!LIVE.byHex.has(a.hex)) { LIVE.byHex.set(a.hex, a); } }
    $("#cnt").textContent = `${list.length} live match${list.length === 1 ? "" : "es"}`;
    $("#res").innerHTML = (list.length ? `<table class="t"><tr><th>Callsign</th><th class="l">Operator</th><th>Reg</th><th>Type</th><th>Alt ft</th><th>GS kt</th><th>Seen</th></tr>${list.map((a) => `<tr data-hex="${a.hex}" style="cursor:pointer"><td><b>${esc(a.callsign || "—")}</b></td><td class="l">${esc(a.opName || "")}</td><td>${esc(a.reg)}</td><td>${esc(a.type)}</td><td>${a.ground ? "ground" : n0(a.alt)}</td><td>${n0(a.gs)}</td><td>${ago(Date.now() / 1000 - a.ts)}</td></tr>`).join("")}</table>`
      : `<p class="muted">No aircraft currently received matches${p.server?.callsign ? ` callsigns ${esc(p.server.callsign.join(", "))}` : ""}. It may be on the ground with its transponder off, outside coverage, or not operating now.</p>`) + (err ? `<p class="note warn">${esc(err)}</p>` : "") + `<p class="src">Source: adsb.lol (ODbL 1.0) / airplanes.live — live lookup at ${new Date().toISOString().slice(11, 19)} UTC.</p>`;
    if (list.length === 1) show(list[0].hex);
  }
  $("#sf").addEventListener("submit", (e) => { e.preventDefault(); const v = /** @type {HTMLInputElement} */ ($("#sq")).value.trim(); if (v) run(v); });
  $("#res").addEventListener("click", (e) => { const tr = /** @type {HTMLElement} */ (e.target).closest("tr[data-hex]"); if (tr) show(tr.dataset.hex || ""); });
  const off = onLive(() => {});
  if (q.get("hex")) show(q.get("hex") || ""); else if (q.get("q")) run(q.get("q") || "");
  return { dispose() { stop?.(); off(); } };
}
