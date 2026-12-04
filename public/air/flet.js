// @ts-check
/* FLET — fleets as observed in the live snapshot (operator × type). Registered fleet counts need a registry or a
 * licensed fleet database, so they are marked unavailable. */
import { esc } from "/eqd/ui.js";
import { LIVE, onLive, tag, unavailable, n0, utc } from "./feed.js";
import { manufacturer, CARGO } from "./ref.js";
import { ref, enrich } from "./tracker.js";

export async function mount(root, q) {
  const R = await ref(); let op = (q.get("icao") || "").toUpperCase();
  root.innerHTML = `<section class="card"><header><h2><span class="code">FLET</span>Fleets — observed in service</h2><span id="st"></span></header>
    <div class="row"><label class="muted">Operator ICAO <input id="op" size="6" value="${esc(op)}" placeholder="DAL"></label><span class="muted">Leave blank for all operators.</span></div>
    <div class="grid2"><div><h3>Operators by aircraft observed</h3><div class="tscroll" id="ops"></div></div><div><h3 id="h2">Type mix</h3><div class="tscroll" id="mix"></div></div></div>
    <h3>Registered fleet</h3><dl class="kv" style="max-width:640px"><dt>Total fleet, orders, age, owned vs leased</dt><dd>${unavailable("Needs a fleet database (Cirium / ch-aviation — licensed) or national registries (FAA releasable aircraft database — public, US only, not yet integrated)")}</dd></dl>
    <p class="note">This is a snapshot of aircraft transmitting with each operator's callsign — a lower bound on the active fleet, biased to regions with receiver coverage. Regional partners flying under their own callsigns are counted under that partner.</p></section>`;
  const $ = (s) => /** @type {HTMLElement} */ (root.querySelector(s));
  const paint = () => { if (!LIVE.meta) { $("#ops").innerHTML = `<p class="muted">${esc(LIVE.error || "Waiting for the live snapshot…")}</p>`; return; }
    for (const a of LIVE.list) enrich(a, R); $("#st").innerHTML = `${tag("observed")} <span class="muted">${utc(LIVE.meta.generated)}</span>`;
    const by = new Map(); for (const a of LIVE.list) if (a.op) { const m = by.get(a.op) || new Map(); m.set(a.type || "?", (m.get(a.type || "?") || 0) + 1); by.set(a.op, m); }
    const tot = (m) => [...m.values()].reduce((s, v) => s + v, 0), rows = [...by].sort((a, b) => tot(b[1]) - tot(a[1])).slice(0, 40);
    $("#ops").innerHTML = `<table class="t"><tr><th>ICAO</th><th class="l">Operator</th><th>Aircraft</th><th>Types</th></tr>${rows.map(([k, m]) => `<tr data-op="${k}" style="cursor:pointer"><td><b>${k}</b></td><td class="l">${esc(CARGO[k] || R.al[k]?.[1] || "")}</td><td>${tot(m)}</td><td>${m.size}</td></tr>`).join("")}</table>`;
    const pick = op ? by.get(op) || new Map() : (() => { const m = new Map(); for (const a of LIVE.list) if (a.type) m.set(a.type, (m.get(a.type) || 0) + 1); return m; })(), mx = Math.max(1, ...pick.values());
    $("#h2").textContent = op ? `Type mix — ${op} ${CARGO[op] || R.al[op]?.[1] || ""}` : "Type mix — all aircraft";
    $("#mix").innerHTML = pick.size ? `<table class="t"><tr><th>Type</th><th class="l">Manufacturer</th><th></th><th>Aircraft</th></tr>${[...pick].sort((a, b) => b[1] - a[1]).slice(0, 30).map(([t, v]) => `<tr><td><a href="/terminal/air/acft?type=${esc(t)}" data-go="acft?type=${esc(t)}">${esc(t)}</a></td><td class="l">${esc(manufacturer(t))}</td><td style="width:40%"><div class="bar"><i style="width:${(100 * v) / mx}%"></i></div></td><td>${v}</td></tr>`).join("")}</table>` : `<p class="muted">No aircraft observed for ${esc(op)}.</p>`; };
  $("#op").addEventListener("input", (e) => { op = /** @type {HTMLInputElement} */ (e.target).value.trim().toUpperCase(); paint(); });
  $("#ops").addEventListener("click", (e) => { const tr = /** @type {HTMLElement} */ (e.target).closest("tr[data-op]"); if (tr) { op = tr.dataset.op || ""; /** @type {HTMLInputElement} */ ($("#op")).value = op; paint(); } });
  return { dispose: onLive(paint) };
}
