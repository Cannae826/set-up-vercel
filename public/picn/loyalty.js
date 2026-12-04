// @ts-check
import { $, badge, esc, f, note, src } from "/eqd/ui.js";
import { RELATIONSHIPS, byId } from "/commerce/entities.js";
import { kindTag, money } from "/commerce/data.js";
/** Co-brand program economics — all inputs hypothetical. */
export function cobrand(a) {
  const spend = a.cards * a.activeShare * a.spendPerCard, miles = spend * a.milesPerDollar, partnerRevenue = miles * a.pricePerMile + a.cards * a.activeShare * a.bountyPerNew * a.newShare;
  const issuerDiscount = spend * a.discountOrInterchange, issuerNet = issuerDiscount + a.cards * a.activeShare * a.annualFee - partnerRevenue - spend * a.issuerCostRate;
  return { spend, miles, partnerRevenue, issuerDiscount, issuerNet };
}
const A0 = { cards: 5e6, activeShare: 0.8, spendPerCard: 15000, milesPerDollar: 1.5, pricePerMile: 0.012, bountyPerNew: 150, newShare: 0.1, annualFee: 120, discountOrInterchange: 0.02, issuerCostRate: 0.006 };
const LAB = { cards: "Cards in force", activeShare: "Active share", spendPerCard: "Annual spend per active card ($)", milesPerDollar: "Miles per $ spent", pricePerMile: "Price issuer pays partner per mile ($)", bountyPerNew: "Bounty per new account ($)", newShare: "New accounts as share of active", annualFee: "Annual card fee ($)", discountOrInterchange: "Discount / interchange earned on spend", issuerCostRate: "Issuer other costs (credit, ops) as % of spend" };
export async function mount(root) {
  const a = { ...A0 };
  const draw = () => { const r = cobrand(a);
    root.innerHTML = `<section class="card"><header><h2>Loyalty & Partnership Economics</h2><span>${badge("model", "sim")}</span></header>
      <h3>Airline co-brand partnerships (public, unverified)</h3><table class="t"><thead><tr><th>Program partner</th><th>Issuer</th><th>Relationship</th><th>Source</th></tr></thead><tbody>${RELATIONSHIPS.filter((x) => x.type === "cobrand_card").map((x) => `<tr><td><a href="/terminal/air/airline?co=${x.a}">${esc(byId(x.a)?.name)}</a></td><td><a data-go="merchant?co=${x.b}" href="#">${esc(byId(x.b)?.name)}</a></td><td style="text-align:left;white-space:normal">${esc(x.label)}</td><td class="cite">${esc(x.src)}</td></tr>`).join("")}</tbody></table>
      <h3>Co-brand economics model</h3><div class="form">${Object.entries(a).map(([k, v]) => `<label>${esc(LAB[k])} ${kindTag("hypothetical")}<input data-k="${k}" type="number" step="any" value="${v}"></label>`).join("")}</div>
      <div class="tiles"><div class="tile"><div class="k">Card spend</div><div class="v">${money(r.spend)}</div></div><div class="tile"><div class="k">Miles sold to issuer</div><div class="v">${f(r.miles / 1e9, 1)}bn</div></div><div class="tile"><div class="k">Partner (airline) revenue</div><div class="v">${money(r.partnerRevenue)}</div><div class="s">${kindTag("modeled")}</div></div><div class="tile"><div class="k">Issuer net before opex</div><div class="v ${r.issuerNet >= 0 ? "up" : "dn"}">${money(r.issuerNet)}</div></div></div>
      ${note("Illustrative structure only: actual co-brand contract terms (price per mile, bounties, revenue shares, marketing commitments) are confidential and are never filled in. Airlines disclose total loyalty / co-brand cash remuneration in their 10-K — use those reported totals to calibrate.")}${src("Relationships: shared registry; model: hypothetical inputs")}</section>`; };
  draw(); root.addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); if (t.dataset.k) { a[t.dataset.k] = +t.value; draw(); } });
}
