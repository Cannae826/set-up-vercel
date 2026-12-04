// @ts-check
import { badge, esc, note, src } from "/eqd/ui.js";
import { COMPANIES } from "/commerce/entities.js";
import { money, sec, latest } from "/commerce/data.js";
export async function mount(root) {
  const L = COMPANIES.filter((c) => c.kind === "lessor" || c.kind === "oem" || c.kind === "engines");
  let j = null; try { j = await sec(L.map((c) => c.ticker).filter((t) => !t.includes("."))); } catch {}
  root.innerHTML = `<section class="card"><header><h2>Fleet & Leasing</h2><span>${badge(j ? "SEC EDGAR" : "SEC unavailable", j ? "obs" : "warn")}</span></header>
    <table class="t"><thead><tr><th>Company</th><th>Role</th><th>Revenue (latest FY)</th><th>FY end</th></tr></thead><tbody>${L.map((c) => { const r = j?.companies?.[c.ticker] && latest(j.companies[c.ticker], "revenue"); return `<tr><td><a href="/terminal/picn/merchant?co=${c.id}">${esc(c.name)}</a></td><td>${esc(c.kind)}</td><td>${money(r?.val)}</td><td class="muted">${r?.end ?? (c.ticker.includes(".") ? "not an SEC filer" : "—")}</td></tr>`; }).join("")}</tbody></table>
    ${note("Next: aircraft-level fleets from the FAA Releasable Aircraft Database (US-registered aircraft; public, free) joined to operators — gives fleet size, types, ages and owner (lessor vs airline). Airline 10-K fleet tables give owned vs leased counts.")}${src("SEC EDGAR XBRL company facts")}</section>`;
}
