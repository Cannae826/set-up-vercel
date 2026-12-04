// @ts-check
import { $, badge, esc, f, note, src } from "/eqd/ui.js";
import { byId } from "/commerce/entities.js";
import { kindTag, money } from "/commerce/data.js";
import { AVIATION_DEFAULTS, range, vals } from "/commerce/txecon.js";
import { AIRLINES, airlineFin, picnActions } from "./common.js";
export async function mount(root, q) {
  let co = byId(q.get("co") || "") || AIRLINES[0]; const fin = await airlineFin(); const A = vals(AVIATION_DEFAULTS); let manual = null;
  function draw() {
    const rev = manual ?? fin.by[co.id]?.revenue?.val ?? null, r = rev ? range("aviation", { revenue: rev }, A) : null;
    root.innerHTML = `<section class="card"><header><h2>Aviation Payment Opportunities</h2><select id="al">${AIRLINES.map((a) => `<option value="${a.id}" ${a.id === co.id ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></header>
      ${picnActions(co)}
      <p class="note">Reported revenue → passenger and ancillary sales by booking channel → card penetration → estimated card acceptance volume, cross-border and corporate share, plus commercial-card-payable procurement. Every assumption is editable and labelled.</p>
      <div class="form"><label>Total revenue ${fin.by[co.id]?.revenue ? kindTag("reported") : kindTag("hypothetical")}<input id="rev" type="number" value="${rev ?? ""}" placeholder="SEC unavailable — enter revenue"></label>${Object.entries(AVIATION_DEFAULTS).map(([k, d]) => `<label title="${esc(d.label)}">${esc(d.label)} ${kindTag("hypothetical")}<input data-a="${k}" type="number" step="any" value="${A[k]}"></label>`).join("")}</div>
      ${r ? `<h3>Result ${badge("modeled", "sim")}</h3><div class="tscroll"><table class="t"><thead><tr><th>Line</th><th>Kind</th><th>Low</th><th>Base</th><th>High</th></tr></thead><tbody>${r.base.lines.map((l, i) => `<tr><td>${esc(l.label)}</td><td>${kindTag(l.kind)}</td><td>${l.k === "txns" ? f(r.low.lines[i].v / 1e6, 1) + "m" : money(r.low.lines[i].v)}</td><td><b>${l.k === "txns" ? f(l.v / 1e6, 1) + "m" : money(l.v)}</b></td><td>${l.k === "txns" ? f(r.high.lines[i].v / 1e6, 1) + "m" : money(r.high.lines[i].v)}</td></tr>`).join("")}<tr><td>Commercial-card procurement (B2B)</td><td>${kindTag("modeled")}</td><td colspan="3">${money(r.base.b2b)} ${A.procurementBase ? "" : "<span class='muted'>— enter procurement spend in scope</span>"}</td></tr></tbody></table></div>
      ${note("Low/high scale every card-penetration assumption by ±15%. Reported revenue includes cargo and other revenue; the passenger share adjusts for that when passenger revenue is not entered separately.")}` : `<p class="warn">Enter total revenue to run the model.</p>`}
      ${src("Revenue: SEC EDGAR (as filed). Channel mix, penetration and ancillary shares: hypothetical defaults — replace with company disclosures or research.")}</section>`;
    /** @type {HTMLSelectElement} */ ($("#al", root)).onchange = (e) => { co = byId(/** @type {HTMLSelectElement} */ (e.target).value); manual = null; draw(); };
  }
  root.addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); if (t.id === "rev") { manual = +t.value || null; draw(); } else if (t.dataset.a) { A[t.dataset.a] = +t.value; draw(); } });
  draw();
}
