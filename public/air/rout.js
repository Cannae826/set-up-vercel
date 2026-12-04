// @ts-check
/* ROUT — route network explorer on the OpenFlights June 2014 snapshot (historical) with great-circle distances. */
import { esc } from "/eqd/ui.js";
import { routes, airportMap, gcKm, tag, unavailable, n0 } from "./feed.js";
import { ref } from "./tracker.js";

export async function mount(root, q) {
  const [rt, ap, R] = await Promise.all([routes(), airportMap(), ref()]), iataName = {}; for (const [icao, v] of Object.entries(R.al)) if (v[0] && !iataName[v[0]]) iataName[v[0]] = v[1];
  const als = Object.keys(rt.airlines).sort((a, b) => rt.airlines[b].length - rt.airlines[a].length); let al = (q.get("al") || als[0]).toUpperCase();
  const pairCount = new Map(); for (const [k, ps] of Object.entries(rt.airlines)) for (const [x, y] of ps) { const key = [x, y].sort().join("-"); (pairCount.get(key) || pairCount.set(key, new Set()).get(key)).add(k); }
  const shared = [...pairCount].filter(([, s]) => s.size > 1).sort((a, b) => b[1].size - a[1].size).slice(0, 25);
  root.innerHTML = `<section class="card"><header><h2><span class="code">ROUT</span>Routes</h2>${tag("historical", "OpenFlights, June 2014")}</header>
    <p class="note">Network structure from the OpenFlights route database as of June 2014 — useful for hub structure and history, not for today's schedule. Current schedules, frequencies and seat capacity: ${unavailable("OAG / Cirium schedules (licensed) or AeroDataBox (API key) — not configured")}</p>
    <div class="row"><label class="muted">Airline (IATA) <select id="al">${als.map((k) => `<option value="${k}"${k === al ? " selected" : ""}>${k} — ${esc(iataName[k] || "")} (${rt.airlines[k].length})</option>`).join("")}</select></label></div>
    <div class="grid2"><div id="sum"></div><div><h3>Longest routes</h3><div class="tscroll" id="lng"></div></div></div></section>
    <section class="card"><header><h2>Most-competed airport pairs (2014)</h2></header><table class="t"><tr><th class="l">Pair</th><th>Distance km</th><th>Airlines</th><th class="l">Carriers (IATA)</th></tr>${shared.map(([k, s]) => { const [x, y] = k.split("-"), a = ap.map.get(x), b = ap.map.get(y); return `<tr><td class="l"><a href="/terminal/air/airp?iata=${x}" data-go="airp?iata=${x}">${x}</a>–<a href="/terminal/air/airp?iata=${y}" data-go="airp?iata=${y}">${y}</a></td><td>${a && b ? n0(gcKm(a.lat, a.lon, b.lat, b.lon)) : "—"}</td><td>${s.size}</td><td class="w">${[...s].join(", ")}</td></tr>`; }).join("")}</table><p class="src">Source: OpenFlights routes.dat (ODbL 1.0), 80 largest airlines by route count. Distances: great-circle between OurAirports coordinates ${tag("estimated")}.</p></section>`;
  const paint = () => { const ps = rt.airlines[al] || [], deg = new Map(), d = []; for (const [x, y] of ps) { deg.set(x, (deg.get(x) || 0) + 1); deg.set(y, (deg.get(y) || 0) + 1); const a = ap.map.get(x), b = ap.map.get(y); if (a && b) d.push([x, y, gcKm(a.lat, a.lon, b.lat, b.lon)]); }
    const hubs = [...deg].sort((a, b) => b[1] - a[1]).slice(0, 8), top = hubs[0]?.[1] || 0, hubShare = ps.length ? ps.filter(([x, y]) => x === hubs[0]?.[0] || y === hubs[0]?.[0]).length / ps.length : 0, avg = d.length ? d.reduce((s, r) => s + r[2], 0) / d.length : 0;
    root.querySelector("#sum").innerHTML = `<div class="tiles"><div class="tile"><div class="k">Routes</div><div class="v">${n0(ps.length)}</div></div><div class="tile"><div class="k">Airports</div><div class="v">${n0(deg.size)}</div></div><div class="tile"><div class="k">Avg. stage km</div><div class="v">${n0(avg)}</div></div><div class="tile"><div class="k">Largest hub share</div><div class="v">${(hubShare * 100).toFixed(0)}%</div><div class="s">routes touching ${esc(hubs[0]?.[0] || "—")}</div></div></div><h3>Hubs</h3>${hubs.map(([k, v]) => `<span class="pill"><a href="/terminal/air/airp?iata=${k}" data-go="airp?iata=${k}">${k}</a> · ${v}</span>`).join("")}`;
    root.querySelector("#lng").innerHTML = `<table class="t"><tr><th class="l">Route</th><th>km</th></tr>${d.sort((a, b) => b[2] - a[2]).slice(0, 12).map((r) => `<tr><td class="l">${r[0]}–${r[1]}</td><td>${n0(r[2])}</td></tr>`).join("")}</table>`; };
  root.querySelector("#al").addEventListener("change", (e) => { al = /** @type {HTMLSelectElement} */ (e.target).value; paint(); }); paint();
}
