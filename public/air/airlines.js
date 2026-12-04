// @ts-check
import { badge, esc, f, note, src } from "/eqd/ui.js";
import { money } from "/commerce/data.js";
import { AIRLINES, airlineFin } from "./common.js";
export async function mount(root) {
  const fin = await airlineFin();
  root.innerHTML = `<section class="card"><header><h2>Airlines</h2><span>${badge("SEC EDGAR", "obs")}</span></header>
  ${fin.ok ? "" : `<p class="warn">SEC unavailable: ${esc(fin.error)}</p>`}
  <div class="tscroll"><table class="t"><thead><tr><th>Airline</th><th>IATA / ICAO</th><th>Revenue</th><th>Op. income</th><th>Operating cash flow</th><th>Capex</th><th>Cash</th><th>Long-term debt</th><th>FY end</th></tr></thead><tbody>
  ${AIRLINES.map((a) => { const x = fin.by[a.id]; return `<tr><td><a data-go="airline?co=${a.id}" href="#">${esc(a.name)}</a></td><td>${a.iata} / ${a.icao}</td><td>${money(x?.revenue?.val)}</td><td>${money(x?.opInc?.val)}</td><td>${money(x?.ocf?.val)}</td><td>${money(x?.capex?.val)}</td><td>${money(x?.cash?.val)}</td><td>${money(x?.debt?.val)}</td><td class="muted">${x?.revenue?.end ?? "—"}</td></tr>`; }).join("")}</tbody></table></div>
  ${note("Values as first reported in each annual filing (later restatements flagged on the profile). Debt uses the first available long-term debt tag and may exclude leases.")}${src("SEC EDGAR XBRL company facts")}</section>`;
}
