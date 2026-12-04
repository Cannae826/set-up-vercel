// @ts-check
/* Shared SIMBA AIR helpers: airline financial loading (SEC), cross-platform action bars. */
import { COMPANIES, isAviation } from "/commerce/entities.js";
import { latest, sec } from "/commerce/data.js";
export const AIRLINES = COMPANIES.filter((c) => c.kind === "airline");
export async function airlineFin() {
  try { const j = await sec(AIRLINES.map((a) => a.ticker)); return { ok: true, by: Object.fromEntries(AIRLINES.map((a) => { const f = j.companies?.[a.ticker]; return [a.id, f && !f.error ? { revenue: latest(f, "revenue"), opInc: latest(f, "operatingIncome"), net: latest(f, "netIncome"), ocf: latest(f, "ocf"), capex: latest(f, "capex"), debt: latest(f, "debt"), cash: latest(f, "cash"), url: f.filings, raw: f } : null]; })) }; }
  catch (e) { return { ok: false, error: String(/** @type {any} */ (e).message || e), by: {} }; }
}
/** Actions from SIMBA AIR into PICN for an airline or airport operator (spec: bidirectional navigation). */
export function picnActions(co) {
  if (!co) return ""; const q = `co=${encodeURIComponent(co.id)}`;
  return `<div class="actions"><span class="lab">PICN:</span><a href="/terminal/picn/merchant?${q}">Open Merchant Intelligence</a><a href="/terminal/picn/merchant?${q}#volume">Estimate payment opportunity</a><a href="/terminal/picn/contracts?${q}">View available contracts</a><a href="/terminal/picn/pricing?${q}">Analyze merchant pricing</a><a href="/terminal/picn/negotiation?${q}&new=1">Create negotiation scenario</a><a href="/terminal/picn/consulting?${q}&new=1">Open consulting case</a></div>`;
}
export const airLink = (co) => (co ? (co.kind === "airline" ? `<a data-go="airline?co=${co.id}" href="/terminal/air/airline?co=${co.id}">${co.name}</a>` : co.name) : "");
export { isAviation };
