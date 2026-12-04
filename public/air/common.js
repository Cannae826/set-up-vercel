// @ts-check
/* Shared SIMBA AIR helpers: airline financial loading (SEC), action bars. */
import { COMPANIES, isAviation } from "/commerce/entities.js";
import { latest, sec } from "/commerce/data.js";
export const AIRLINES = COMPANIES.filter((c) => c.kind === "airline");
export async function airlineFin() {
  try { const j = await sec(AIRLINES.map((a) => a.ticker)); return { ok: true, by: Object.fromEntries(AIRLINES.map((a) => { const f = j.companies?.[a.ticker]; return [a.id, f && !f.error ? { revenue: latest(f, "revenue"), opInc: latest(f, "operatingIncome"), net: latest(f, "netIncome"), ocf: latest(f, "ocf"), capex: latest(f, "capex"), debt: latest(f, "debt"), cash: latest(f, "cash"), url: f.filings, raw: f } : null]; })) }; }
  catch (e) { return { ok: false, error: String(/** @type {any} */ (e).message || e), by: {} }; }
}
/** In-platform actions for an airline (profile, network, supply chain, payment opportunity, live aircraft). */
export function airActions(co) {
  if (!co || co.kind !== "airline") return ""; const q = `co=${encodeURIComponent(co.id)}`;
  return `<div class="actions"><a data-go="airline?${q}" href="#">Profile & financials</a><a data-go="network?${q}" href="#">Routes & airport exposure</a><a data-go="supply-chain?${q}" href="#">Supply chain</a><a data-go="payments?${q}" href="#">Payment opportunity</a><a data-go="flights?${q}" href="#">Live aircraft</a></div>`;
}
export const airLink = (co) => (co ? (co.kind === "airline" ? `<a data-go="airline?co=${co.id}" href="/terminal/air/airline?co=${co.id}">${co.name}</a>` : co.name) : "");
export { isAviation };
