// @ts-check
/* SPLC — aviation supply-chain map. Tiers: upstream (blue), midstream (orange-amber), downstream (green), cross-chain
 * services (violet). Edges come only from: (1) OpenAP aircraft data — which engine families are certified options on
 * which airframe OEM's types; (2) the live snapshot — which airframe OEMs' aircraft an operator is observed flying;
 * (3) curated, cited company disclosures (marked "not yet verified" until checked). No exposure percentages. */
import { esc } from "/eqd/ui.js";
import { LIVE, onLive, aircraftDb, tag, n0, utc } from "./feed.js";
import { manufacturer } from "./ref.js";
import { ref, enrich } from "./tracker.js";
import { TIERS, COMPANIES, RELATIONSHIPS, byId, byIcao, engineOem } from "./registry.js";

const OEM_CO = { Airbus: "CO-AIRBUS", "Airbus (A220)": "CO-AIRBUS", Boeing: "CO-BA", Embraer: "CO-ERJ", ATR: "CO-ATR" };
export function derivedEdges(db, live, al) {
  const out = [], seen = new Map();
  for (const [code, t] of Object.entries(db.types)) { const oem = OEM_CO[manufacturer(code)]; if (!oem) continue; for (const e of t.engine?.options || []) { const eo = engineOem(e); if (!eo) continue; const k = `${eo}>${oem}`; if (!seen.has(k)) seen.set(k, { a: eo, b: oem, type: "engine option on", src: `OpenAP aircraft data (${db.commit?.slice(0, 8)}; engine options per type)`, date: db.commitDate, status: "reported", types: new Set() }); seen.get(k).types.add(code); } }
  for (const v of seen.values()) out.push({ ...v, detail: [...v.types].sort().join(", ") });
  if (live?.meta) { const m = new Map(); for (const a of live.list) { const co = byIcao(a.op); const oem = OEM_CO[manufacturer(a.type)]; if (!co || !oem) continue; const k = `${oem}>${co.id}`; if (!m.has(k)) m.set(k, { a: oem, b: co.id, type: "aircraft observed in service", src: "Live ADS-B snapshot (adsb.lol / airplanes.live): callsign prefix × ICAO type designator", date: utc(live.meta.generated), status: "observed", n: 0, types: new Set() }); const x = m.get(k); x.n++; x.types.add(a.type); }
    for (const v of m.values()) out.push({ ...v, detail: `${v.n} aircraft seen now (${[...v.types].sort().join(", ")})` }); }
  for (const r of RELATIONSHIPS) out.push({ ...r, date: r.verified || "not yet verified", status: r.verified ? "reported" : "unverified", detail: r.note || "" });
  return out;
}
export async function mount(root, q, go) {
  const [db, R] = await Promise.all([aircraftDb(), ref()]); let focus = q.get("co") || null, edges = [];
  root.innerHTML = `<section class="card"><header><h2><span class="code">SPLC</span>Aviation Supply Chain</h2><div>${Object.values(TIERS).map((t) => `<span class="pill" style="border-color:${t.color};color:${t.color}">${t.label}</span>`).join("")}</div></header>
    <p class="note">Click a company to highlight its first-order (direct) and second-order relationships. Edges are drawn only where a source supports them: OpenAP engine options, aircraft observed live, or a cited filing. Companies with no sourced edge stand alone — that is a data gap, not an absence of business.</p>
    <div class="tscroll"><svg class="splc" id="g" viewBox="0 0 1100 560" role="img" aria-label="Supply chain network"></svg></div></section>
    <section class="card"><header><h2 id="fh">Relationships</h2><button id="clr">Show all</button></header><div class="tscroll" id="rel"></div></section>
    <section class="card"><header><h2>Tiers</h2></header>${Object.entries(TIERS).map(([k, t]) => `<p><b style="color:${t.color}">${t.label}</b> — ${esc(t.desc)}</p>`).join("")}<h3>Not shown (no sourced data yet)</h3><p class="note">Supplier concentration %, contract values, lease counterparties by airline, MRO contracts and fuel-supply contracts by airport. These need company disclosures or licensed datasets (e.g. Cirium for fleet/lessor links) and will appear only with a source and verification date.</p></section>`;
  const $ = (s) => /** @type {HTMLElement} */ (root.querySelector(s));
  const cols = { upstream: 150, midstream: 540, downstream: 790, cross: 1010 }, lanes = [["up-parts", 70], ["up-frame", 290], ["midstream", 540], ["downstream", 790], ["cross", 1010]];
  const lane = (n) => (n.tier === "upstream" ? (/Airframe/.test(n.kind) ? "up-frame" : "up-parts") : n.tier);
  const nodes = COMPANIES.map((c) => ({ ...c })); for (const [l, x] of lanes) { const L = nodes.filter((n) => lane(n) === l); L.forEach((n, i) => { n.x = x; n.y = 46 + (i + 0.5) * (490 / Math.max(L.length, 1)); }); }
  const N = new Map(nodes.map((n) => [n.id, n]));
  function draw() {
    edges = derivedEdges(db, LIVE, R.al); const adj = new Map(); for (const e of edges) { (adj.get(e.a) || adj.set(e.a, new Set()).get(e.a)).add(e.b); (adj.get(e.b) || adj.set(e.b, new Set()).get(e.b)).add(e.a); }
    const first = new Set(focus ? [focus, ...(adj.get(focus) || [])] : []), second = new Set(); if (focus) for (const x of first) for (const y of adj.get(x) || []) if (!first.has(y)) second.add(y);
    const op = (id) => (!focus ? 1 : first.has(id) ? 1 : second.has(id) ? 0.55 : 0.15), eop = (e) => (!focus ? 0.55 : e.a === focus || e.b === focus ? 0.95 : first.has(e.a) && first.has(e.b) ? 0.5 : (first.has(e.a) && second.has(e.b)) || (first.has(e.b) && second.has(e.a)) ? 0.35 : 0.05);
    const ecol = { observed: "#22C55E", reported: "#38BDF8", unverified: "#94A3B8" };
    $("#g").innerHTML = Object.entries(cols).map(([t, x]) => `<text x="${x}" y="20" text-anchor="middle" style="fill:${TIERS[t].color};font-weight:600;font-size:12px;letter-spacing:.08em">${TIERS[t].label.toUpperCase()}</text>`).join("") + `<text x="70" y="36" style="fill:#64748B;font-size:10px">engines & components</text><text x="290" y="36" style="fill:#64748B;font-size:10px">airframes</text>`
      + edges.map((e) => { const a = N.get(e.a), b = N.get(e.b); if (!a || !b) return ""; const mx = (a.x + b.x) / 2, same = a.x === b.x, bx = a.x - 30 - Math.abs(a.y - b.y) / 6; return `<path d="${same ? `M${a.x},${a.y} C${bx},${a.y} ${bx},${b.y} ${b.x},${b.y}` : `M${a.x},${a.y} C${mx},${a.y} ${mx},${b.y} ${b.x},${b.y}`}" fill="none" stroke="${ecol[e.status] || "#94A3B8"}" stroke-width="${e.status === "observed" ? 1 + Math.min(3, (e.n || 1) / 20) : 1.2}" ${e.status === "unverified" ? 'stroke-dasharray="4 3"' : ""} opacity="${e.status === "observed" && !focus ? 0.35 : eop(e)}"><title>${esc(`${byId(e.a)?.name} → ${byId(e.b)?.name}: ${e.type} (${e.status})`)}</title></path>`; }).join("")
      + nodes.map((n) => `<g class="node" data-id="${n.id}" opacity="${op(n.id)}" transform="translate(${n.x},${n.y})"><circle r="${n.id === focus ? 8 : 6}" fill="${TIERS[n.tier].color}" stroke="#0B1220" stroke-width="2"/><text x="${n.tier === "cross" ? -10 : 10}" y="-8" text-anchor="${n.tier === "cross" ? "end" : "start"}" style="paint-order:stroke;stroke:#08111F;stroke-width:3px">${esc(n.name.replace(/ \(.*\)/, ""))}${n.ticker ? ` · ${n.ticker}` : ""}</text></g>`).join("")
      + `<g transform="translate(20,548)"><text>Edges: <tspan style="fill:#22C55E">observed now</tspan> · <tspan style="fill:#38BDF8">reported (dataset/filing)</tspan> · <tspan style="fill:#94A3B8">cited, not yet verified (dashed)</tspan></text></g>`;
    const shown = focus ? edges.filter((e) => e.a === focus || e.b === focus || (first.has(e.a) && (first.has(e.b) || second.has(e.b))) || (first.has(e.b) && second.has(e.a))) : edges;
    $("#fh").textContent = focus ? `Relationships — ${byId(focus)?.name}` : "All relationships";
    $("#rel").innerHTML = shown.length ? `<table class="t"><tr><th class="l">From</th><th class="l">Relationship</th><th class="l">To</th><th class="l">Order</th><th class="l">Detail</th><th class="l">Source</th><th class="l">Date</th><th>Status</th></tr>${shown.map((e) => `<tr><td class="l">${esc(byId(e.a)?.name)}</td><td class="l">${esc(e.type)}</td><td class="l">${esc(byId(e.b)?.name)}</td><td class="l">${!focus ? "—" : e.a === focus || e.b === focus ? "1st" : "2nd"}</td><td class="w" style="min-width:160px">${esc(e.detail)}</td><td class="w" style="min-width:200px">${esc(e.src)}</td><td class="l">${esc(e.date)}</td><td>${e.status === "unverified" ? `<span class="st st-unavailable">Not yet verified</span>` : tag(e.status)}</td></tr>`).join("")}</table>` : `<p class="muted">No sourced relationships recorded for this company yet.</p>`;
  }
  $("#g").addEventListener("click", (e) => { const g = /** @type {Element} */ (e.target).closest(".node"); if (g) { focus = g.getAttribute("data-id"); draw(); } });
  $("#clr").onclick = () => { focus = null; draw(); };
  const off = onLive(() => { for (const a of LIVE.list) enrich(a, R); draw(); }); draw();
  return { dispose: off };
}
