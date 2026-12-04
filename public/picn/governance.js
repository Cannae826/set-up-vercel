// @ts-check
import { badge, esc, note, src } from "/eqd/ui.js";
import { CONTRACTS, obligations } from "/commerce/contracts.js";
import * as ST from "/commerce/store.js";
export async function mount(root) {
  const today = new Date().toISOString().slice(0, 10), V = ST.verifications();
  root.innerHTML = `<section class="card"><header><h2>Contract Governance</h2><span>${badge("obligations · verification")}</span></header>
    ${CONTRACTS.map((c) => { const ob = obligations(c, today), ver = c.clauses.filter((k) => V[`${c.id}:${k.id}`]).length, ended = c.period?.to < today;
      return `<h3>${esc(c.title)}</h3>${ended ? `<p class="warn">Stated period ended ${c.period.to}. Renewal/replacement status unknown in this library — confirm with the issuing agency (Section 9 allows one five-year renewal by mutual agreement).</p>` : ""}
      <div class="tiles"><div class="tile"><div class="k">Clauses human-verified</div><div class="v">${ver} / ${c.clauses.length}</div></div><div class="tile"><div class="k">Terms not stated</div><div class="v">${c.notStated.length}</div></div><div class="tile"><div class="k">Versions on file</div><div class="v">${c.versions.length}</div></div></div>
      <div class="tscroll"><table class="t"><thead><tr><th>Date</th><th>Obligation / event</th><th>Clause</th><th>Status</th></tr></thead><tbody>${ob.map((o) => `<tr><td>${o.date}</td><td style="text-align:left;white-space:normal">${esc(o.what)}</td><td><a data-go="contracts?id=${c.id}" href="#">§${esc(o.clause)}</a></td><td>${o.past ? '<span class="muted">past</span>' : "upcoming"}</td></tr>`).join("")}</tbody></table></div>`; }).join("")}
    ${note("Dates are derived from clause terms (e.g. reports due 30 days after Jan 1 and Jun 30; rate adjustments each April 1 with 60 days' notice; Merchant Regulations releases in April and October). Exact release dates within a month are approximations.")}${src("Contract library clause values")}</section>`;
}
