// @ts-check
import { $, badge, esc, note } from "/eqd/ui.js";
import { COMPANIES, byId, industryOf } from "/commerce/entities.js";
import { money } from "/commerce/data.js";
import { merchantCost, zopa } from "/commerce/pricing.js";
import { CONTRACTS } from "/commerce/contracts.js";
import * as ST from "/commerce/store.js";
import * as DS from "./deal.state.js";
import { STAGES, STAGE_LINK } from "./overview.js";
import { bpf } from "./common.js";
export const TEMPLATES = {
  aviation: { label: "Aviation (first integrated case)", co: "CO-DAL", prompts: ["Network, fleet, fuel and traffic drivers (SIMBA AIR)", "Ticket, ancillary, airport and procurement payment flows; co-brand economics", "Revenue → modeled card volume by channel; cross-border and corporate share", "Acceptance agreement type, pricing schedule, settlement, chargebacks (CNP, delayed delivery)", "MDR vs IC++ vs tiers; cross-border and FX; settlement speed", "Multi-year NPV for merchant and provider; incentives", "BATNA/ZOPA; concessions (term, data quality, settlement, marketing)", "Recommendation, risks, next steps"] },
  grocery: { label: "Grocery", co: "CO-KR", prompts: ["Census grocery sales trend; competitive set", "Card vs cash vs debit; low ticket, high frequency", "Revenue → card volume; debit share", "Acceptance terms; debit routing", "Fixed per-txn vs % for low tickets", "NPV of pricing options", "Volume tiers and term", "Recommendation"] },
  retail: { label: "Discount / general retail", co: "CO-WMT", prompts: ["Sales trend and channel shift (store vs online)", "Card-present vs card-not-present mix", "Revenue → card volume", "Acceptance & processing agreements", "Tiered vs IC++", "Deal NPV", "BATNA and concessions", "Recommendation"] },
  fuel: { label: "Fuel & convenience", co: "CO-CASY", prompts: ["Gas station sales trend; fuel price sensitivity", "Fuel vs in-store; fleet cards", "Revenue → card volume (fuel price drives ticket size)", "Acceptance terms; pre-authorisation at the pump", "% vs capped fees for high fuel prices", "Deal NPV under fuel price scenarios", "Concessions and fleet-card economics", "Recommendation"] },
};
export async function mount(root, q, go) {
  if (q.get("new")) { const tpl = q.get("tpl") || (industryOf(byId(q.get("co") || ""))?.template === "aviation" || !q.get("co") ? "aviation" : (industryOf(byId(q.get("co")))?.template === "fuel" ? "fuel" : "retail")); const T = TEMPLATES[tpl] || TEMPLATES.aviation, co = q.get("co") || T.co; const c = ST.put("cases", { title: `${byId(co)?.name || "Merchant"} — payments pricing review`, co, tpl, stage: 0, notes: STAGES.map(() => ""), done: STAGES.map(() => false) }); return go(`consulting?id=${c.id}`); }
  const id = q.get("id"); if (id) return workspace(root, ST.get("cases", id));
  root.innerHTML = `<section class="card"><header><h2>Consulting Workspace</h2><span>${badge("cases · this browser")}</span></header>
    <div class="flow">${STAGES.map((s, i) => `<span>${i + 1}. ${s}</span>`).join("")}</div>
    <h3>Start a case</h3><div class="actions">${Object.entries(TEMPLATES).map(([k, t]) => `<a data-go="consulting?new=1&tpl=${k}&co=${t.co}" href="#">${esc(t.label)}</a>`).join("")}</div>
    <h3>Cases</h3><table class="t"><thead><tr><th>Case</th><th>Merchant</th><th>Template</th><th>Progress</th><th>Updated</th><th></th></tr></thead><tbody>${ST.list("cases").map((c) => `<tr><td><a data-go="consulting?id=${c.id}" href="#">${esc(c.id)} — ${esc(c.title)}</a></td><td>${esc(byId(c.co)?.name || "")}</td><td>${c.tpl}</td><td>${c.done.filter(Boolean).length} / ${STAGES.length}</td><td>${c.updated.slice(0, 10)}</td><td><button data-del="${c.id}">✕</button></td></tr>`).join("") || `<tr><td colspan="6" class="muted">No cases yet.</td></tr>`}</tbody></table></section>`;
  root.addEventListener("click", (e) => { const t = /** @type {HTMLElement} */ (e.target); if (t.dataset.del) { ST.remove("cases", t.dataset.del); mount(root, new URLSearchParams(), go); } });
}
async function workspace(root, c) {
  if (!c) { root.innerHTML = `<section class="card"><p class="warn">Case not found.</p></section>`; return; }
  const co = byId(c.co), T = TEMPLATES[c.tpl] || TEMPLATES.aviation, d = DS.load(), model = co ? await DS.modelFor(co) : null;
  const facts = () => { const s = { type: "mdr", rate: d.s.rate }, m = merchantCost(s, d.p), z = zopa(s, d.p, d.prov, d.m, d.pr); return { m, z }; };
  const draw = () => { const { m, z } = facts();
    root.innerHTML = `<section class="card"><header><h2>${esc(c.id)} — <input id="title" value="${esc(c.title)}" style="min-width:340px"></h2><span><select id="co">${COMPANIES.filter((x) => x.roles.includes("merchant")).map((x) => `<option value="${x.id}" ${x.id === c.co ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></span></header>
      <div class="flow">${STAGES.map((s, i) => `<span class="${c.done[i] ? "done" : ""} ${i === c.stage ? "on" : ""}" data-st="${i}" style="cursor:pointer">${i + 1}. ${s}</span>`).join("")}</div>
      <div class="grid2"><div><h3>${c.stage + 1}. ${STAGES[c.stage]}</h3><p class="note">${esc(T.prompts[c.stage])}</p><textarea id="nt" class="clause" placeholder="Findings, sources and judgements for this stage">${esc(c.notes[c.stage])}</textarea>
        <div class="row"><label><input type="checkbox" id="dn" ${c.done[c.stage] ? "checked" : ""}> Stage complete</label><a data-go="${STAGE_LINK[c.stage]}${co && ["merchant", "pricing", "deal", "negotiation", "contracts"].includes(STAGE_LINK[c.stage]) ? `?co=${co.id}` : ""}" href="#">Open ${STAGE_LINK[c.stage]} →</a>${c.tpl === "aviation" && c.stage < 3 ? `<a href="/terminal/air/${["airline?co=" + c.co, "payments?co=" + c.co, "payments?co=" + c.co][c.stage]}">SIMBA AIR →</a>` : ""}</div></div>
      <div><h3>Case facts (live)</h3><table class="t"><tbody>
        <tr><td>Merchant</td><td>${esc(co?.name || "—")} · ${esc(industryOf(co)?.short || "")}</td></tr>
        <tr><td>Revenue (reported)</td><td>${model?.ok ? `${money(model.rev.val)} · FY ${model.rev.end}` : esc(model?.why || "—")}</td></tr>
        <tr><td>Modeled card volume</td><td>${model?.ok ? money(model.r.total) : "—"}</td></tr>
        <tr><td>Deal profile in use</td><td>${money(d.p.volume)} · ${esc(d.source)}</td></tr>
        <tr><td>MDR / effective rate</td><td>${bpf(d.s.rate)} / ${bpf(m.effRate)}</td></tr>
        <tr><td>ZOPA</td><td>${z.exists ? `${bpf(z.providerMin)} – ${bpf(z.merchantMax)}` : "none at current assumptions"}</td></tr>
        <tr><td>Reference contract</td><td><a data-go="contracts?id=${CONTRACTS[0].id}" href="#">NYS–AmEx PS69501</a></td></tr></tbody></table>
        <div class="row"><button id="rep" class="pri">Generate client report</button><button id="print">Print report</button></div></div></div>
      ${note("Notes are stored in this browser only. The report combines your stage notes with live model outputs and labels every figure as reported, modeled or assumption.")}</section>`; };
  const report = () => { const { m, z } = facts(), when = new Date().toISOString().slice(0, 10);
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(c.title)}</title><style>body{font:15px/1.55 Helvetica,Arial,sans-serif;max-width:860px;margin:32px auto;color:#1E2329;padding:0 16px}h1{font-weight:400}h2{border-bottom:1px solid #DDE1E6;padding-bottom:4px;font-weight:500}table{border-collapse:collapse;width:100%}td{border-bottom:1px solid #ECEEF1;padding:5px 8px}.k{font-size:11px;border:1px solid #ccc;padding:0 5px;margin-left:4px}.muted{color:#5F6773;font-size:13px}</style></head><body>
      <h1>${esc(c.title)}</h1><p class="muted">Simba Fund · Pricing Intelligence & Contract Negotiation · ${when} · Case ${esc(c.id)}</p>
      <h2>Key figures</h2><table><tr><td>Merchant</td><td>${esc(co?.name || "")}</td></tr><tr><td>Revenue</td><td>${model?.ok ? `${money(model.rev.val)} (FY ${model.rev.end}) <span class="k">Reported — SEC EDGAR</span>` : "not available"}</td></tr><tr><td>Estimated card volume</td><td>${model?.ok ? `${money(model.r.total)} <span class="k">Modeled</span>` : "—"}</td></tr><tr><td>Current / proposed MDR</td><td>${bpf(d.s.rate)} <span class="k">Assumption</span></td></tr><tr><td>Effective all-in rate</td><td>${bpf(m.effRate)} <span class="k">Modeled</span></td></tr><tr><td>Zone of possible agreement</td><td>${z.exists ? `${bpf(z.providerMin)} – ${bpf(z.merchantMax)}` : "none"} <span class="k">Modeled</span></td></tr></table>
      ${STAGES.map((s, i) => `<h2>${i + 1}. ${s}</h2>${c.notes[i] ? c.notes[i].split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("") : `<p class="muted">No notes.</p>`}`).join("")}
      <h2>Basis and limitations</h2><p class="muted">Reported figures come from public filings. Payment volumes are modeled from labelled assumptions and are not actual transaction data. Contract references are to public documents and must be verified against the source. Confidential commercial terms are not inferred. This is research and education, not legal or pricing advice.</p></body></html>`; };
  draw();
  root.addEventListener("click", (e) => { const t = /** @type {HTMLElement} */ (e.target), st = t.closest("[data-st]");
    if (st) { c.stage = +(st.getAttribute("data-st") || 0); ST.put("cases", c); draw(); }
    if (t.id === "rep") { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([report()], { type: "text/html" })); a.download = `${c.id}-report.html`; a.click(); }
    if (t.id === "print") { const w = open("", "_blank"); if (w) { w.document.write(report()); w.document.close(); w.focus(); w.print(); } } });
  root.addEventListener("input", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); if (t.id === "nt") { c.notes[c.stage] = t.value; ST.put("cases", c); } if (t.id === "title") { c.title = t.value; ST.put("cases", c); } });
  root.addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); if (t.id === "dn") { c.done[c.stage] = t.checked; ST.put("cases", c); draw(); } if (t.id === "co") { c.co = t.value; ST.put("cases", c); location.reload(); } });
}
