// @ts-check
import { badge, esc, note } from "/eqd/ui.js";
import { COMPANIES, INDUSTRIES, RELATIONSHIPS, companiesIn } from "/commerce/entities.js";
import { CONTRACTS } from "/commerce/contracts.js";
import { DATA_KINDS } from "/commerce/entities.js";
import { kindTag } from "/commerce/data.js";
import * as ST from "/commerce/store.js";
export const STAGES = ["Industry research", "Opportunity identification", "Market sizing", "Contract analysis", "Pricing strategy", "Deal economics", "Negotiation", "Client recommendation"];
export const STAGE_LINK = ["industries", "merchants", "merchant", "contracts", "pricing", "deal", "negotiation", "consulting"];
export async function mount(root) {
  const nClauses = CONTRACTS.reduce((s, c) => s + c.clauses.length, 0), ver = Object.keys(ST.verifications()).length;
  root.innerHTML = `<section class="card"><header><h2>Commercial Intelligence Overview</h2><span>${badge("beta")}</span></header>
    <div class="tiles"><div class="tile"><div class="k">Companies & counterparties</div><div class="v">${COMPANIES.length}</div><div class="s">shared with SIMBA AIR</div></div><div class="tile"><div class="k">Industries</div><div class="v">${INDUSTRIES.length}</div></div><div class="tile"><div class="k">Contracts in library</div><div class="v">${CONTRACTS.length + ST.list("contracts").length}</div><div class="s">${nClauses} cited clauses · ${ver} human-verified</div></div><div class="tile"><div class="k">Negotiation scenarios</div><div class="v">${ST.list("scenarios").length}</div></div><div class="tile"><div class="k">Consulting cases</div><div class="v">${ST.list("cases").length}</div></div></div>
    <h3>Consulting workflow</h3><div class="flow">${STAGES.map((s, i) => `<span><a data-go="${STAGE_LINK[i]}" href="#" style="color:inherit">${i + 1}. ${s}</a></span>`).join("")}</div>
    <p class="note">Aviation is the first integrated case (linked to SIMBA AIR operating data), followed by grocery, retail and fuel. Start a case in the <a data-go="consulting?new=1&tpl=aviation" href="#">Consulting Workspace</a>.</p>
    <h3>Industries</h3><div class="tscroll"><table class="t"><thead><tr><th>Industry</th><th>NAICS</th><th>Companies in registry</th><th>Payment model</th></tr></thead><tbody>${INDUSTRIES.map((i) => `<tr><td><a data-go="industries?id=${i.id}" href="#">${esc(i.name)}</a></td><td>${i.naics}</td><td>${companiesIn(i.id).length}</td><td>${i.template || "—"}</td></tr>`).join("")}</tbody></table></div>
    <h3>Data discipline</h3><table class="t"><tbody>${Object.entries(DATA_KINDS).map(([k, v]) => `<tr><td>${kindTag(k)}</td><td style="text-align:left;white-space:normal">${esc(v)}</td></tr>`).join("")}</tbody></table>
    ${note(`Initial contract case study: the public New York State OGS – American Express Card Acceptance Agreement (PS69501). Relationships recorded: ${RELATIONSHIPS.length}. No paid data sources are used.`)}</section>`;
}
