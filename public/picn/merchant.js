// @ts-check
import { $, badge, esc, f, note, src } from "/eqd/ui.js";
import { byId, industryOf, relationsOf } from "/commerce/entities.js";
import { CONTRACTS, CONTRACT_TYPES } from "/commerce/contracts.js";
import { kindTag, latest, money, sec } from "/commerce/data.js";
import { DEFAULTS, range, vals } from "/commerce/txecon.js";
import { airActions } from "./common.js";
import * as DS from "./deal.state.js";
export async function mount(root, q) {
  const co = byId(q.get("co") || "") || byId("CO-DAL"), ind = industryOf(co), tpl = ind?.template;
  root.innerHTML = `<section class="card"><h2>${esc(co.name)}</h2><p class="loading">Loading filings…</p></section>`;
  let F = null, err = ""; if (co.ticker && !co.ticker.includes(".")) { try { F = (await sec([co.ticker])).companies?.[co.ticker]; } catch (e) { err = String(/** @type {any} */ (e).message || e); } }
  const rev = latest(F, "revenue"), oi = latest(F, "operatingIncome"), ni = latest(F, "netIncome");
  const A = tpl ? vals(DEFAULTS[tpl]) : null; let manual = null;
  const cts = CONTRACTS.filter((c) => c.parties.includes(co.id)), rel = relationsOf(co.id);
  function vol() {
    const r0 = manual ?? rev?.val; if (!tpl) return `<p class="muted">No payment-volume template for this company type.</p>`;
    if (!r0) return `<p class="warn">${err ? `SEC unavailable (${esc(err)}). ` : ""}Enter revenue to model payment volume.</p><label class="muted">Revenue <input id="rev" type="number"></label>`;
    const r = range(tpl, { revenue: r0 }, A);
    return `<label class="muted">Revenue ${manual ? kindTag("hypothetical") : kindTag("reported")} <input id="rev" type="number" value="${r0}"></label><div class="tscroll"><table class="t"><thead><tr><th>Line</th><th>Kind</th><th>Low</th><th>Base</th><th>High</th></tr></thead><tbody>${r.base.lines.map((l, i) => `<tr><td>${esc(l.label)}</td><td>${kindTag(l.kind)}</td><td>${l.k === "txns" ? f(r.low.lines[i].v / 1e6, 1) + "m" : money(r.low.lines[i].v)}</td><td><b>${l.k === "txns" ? f(l.v / 1e6, 1) + "m" : money(l.v)}</b></td><td>${l.k === "txns" ? f(r.high.lines[i].v / 1e6, 1) + "m" : money(r.high.lines[i].v)}</td></tr>`).join("")}</tbody></table></div>
      <details class="more"><summary>Assumptions (${tpl} template)</summary><div class="form">${Object.entries(DEFAULTS[tpl]).map(([k, d]) => `<label>${esc(d.label)} ${kindTag("hypothetical")}<input data-a="${k}" type="number" step="any" value="${A[k]}"></label>`).join("")}</div></details>
      <div class="row"><button id="use" class="pri">Use as deal profile</button><span class="muted" id="used"></span></div>`;
  }
  function draw() {
    root.innerHTML = `<section class="card"><header><h2>${esc(co.name)} <span class="muted">${co.ticker || ""} · ${co.id}</span></h2><span>${badge(ind?.short || co.kind)}</span></header>
      ${airActions(co)}
      <div class="actions"><span class="lab">PICN:</span><a data-go="pricing?co=${co.id}" href="#">Pricing</a><a data-go="contracts?co=${co.id}" href="#">Contracts</a><a data-go="deal?co=${co.id}" href="#">Deal economics</a><a data-go="negotiation?co=${co.id}&new=1" href="#">New negotiation scenario</a><a data-go="consulting?co=${co.id}&new=1" href="#">New consulting case</a></div>
      <div class="tiles"><div class="tile"><div class="k">Revenue ${kindTag("reported")}</div><div class="v">${money(rev?.val)}</div><div class="s">${rev ? `FY ${rev.end} · ${rev.form}` : err ? "SEC unavailable" : "not an SEC filer / not found"}</div></div><div class="tile"><div class="k">Operating income</div><div class="v">${money(oi?.val)}</div></div><div class="tile"><div class="k">Net income</div><div class="v">${money(ni?.val)}</div></div><div class="tile"><div class="k">Roles</div><div class="v" style="font-size:16px">${co.roles.join(", ")}</div><div class="s">${esc(co.note || "")}</div></div></div>
      ${F?.filings ? src(`SEC EDGAR XBRL — <a href="${esc(F.filings)}" target="_blank" rel="noopener">filings</a>`) : ""}
      <h3 id="volume">Estimated payment volume ${badge("modeled", "sim")}</h3><div id="vol">${vol()}</div>
      <h3>Contracts</h3>${cts.length ? cts.map((c) => `<p><a data-go="contracts?id=${c.id}" href="#">${esc(c.title)}</a> — ${esc(CONTRACT_TYPES[c.type])}</p>`).join("") : `<p class="muted">No contracts in the library for this company. Public agreements can be added in Customized Contract Intelligence.</p>`}
      <h3>Relationships</h3>${rel.length ? `<ul>${rel.map((r) => `<li>${esc(r.label)} <span class="cite">— ${esc(r.src)}</span></li>`).join("")}</ul>` : `<p class="muted">None recorded.</p>`}
      ${note("Payment volumes are modeled from reported revenue and labelled assumptions; they are not actual transaction data.")}</section>`;
  }
  draw();
  root.addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); if (t.id === "rev") { manual = +t.value || null; $("#vol", root).innerHTML = vol(); } else if (t.dataset.a) { A[t.dataset.a] = +t.value; $("#vol", root).innerHTML = vol(); } });
  root.addEventListener("click", (e) => { const b = /** @type {HTMLElement} */ (e.target); if (b.id !== "use") return; const r = range(tpl, { revenue: manual ?? rev?.val }, A).base, d = DS.load(); d.co = co.id; d.p.volume = Math.round(r.total); d.p.txns = Math.round(r.txns); d.p.crossBorderShare = r.crossBorderShare || 0; d.source = `modeled from ${co.name} revenue (${manual ? "entered" : `SEC FY ${rev?.end}`}) and ${tpl} assumptions`; DS.save(d); $("#used", root).textContent = "Saved — Pricing, Deal Economics and Negotiation now use this profile."; });
  if (location.hash === "#volume") setTimeout(() => document.getElementById("volume")?.scrollIntoView(), 50);
}
