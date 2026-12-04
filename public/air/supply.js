// @ts-check
import { badge, esc, note, src } from "/eqd/ui.js";
import { COMPANIES, RELATIONSHIPS, SUPPLY_TIERS, byId } from "/commerce/entities.js";
export async function mount(root, q) {
  const focus = byId(q.get("co") || "");
  const card = (c) => `<div style="padding:6px 0;border-bottom:1px solid var(--line2)${focus?.id === c.id ? ";background:#EAF2FC" : ""}"><b>${c.kind === "airline" ? `<a data-go="airline?co=${c.id}" href="#">${esc(c.name)}</a>` : `<a href="/terminal/picn/merchant?co=${c.id}">${esc(c.name)}</a>`}</b> <span class="muted">${c.ticker || ""}</span><br><span class="pill">${esc(c.kind.replace(/_/g, " "))}</span>${c.note ? `<span class="cite"> ${esc(c.note)}</span>` : ""}</div>`;
  root.innerHTML = `<section class="card"><header><h2>Aviation Supply Chain${focus ? ` — focus: ${esc(focus.name)}` : ""}</h2><span>${badge("shared registry")}</span></header>
    <div class="cols">${SUPPLY_TIERS.map(([t, label, desc]) => `<div><h3>${label}</h3><p class="note">${desc}</p>${COMPANIES.filter((c) => c.tier === t && (t !== "downstream" || c.kind !== "airport_operator" || true)).map(card).join("")}</div>`).join("")}</div>
    <h3>Documented relationships</h3><table class="t"><thead><tr><th>Relationship</th><th>Type</th><th>Source</th><th>Status</th></tr></thead><tbody>${RELATIONSHIPS.filter((r) => !focus || r.a === focus.id || r.b === focus.id).map((r) => `<tr><td>${esc(r.label)}</td><td>${r.type.replace(/_/g, " ")}</td><td class="cite">${esc(r.src)}</td><td>${r.verified ? `<span class="ver-ok">verified</span>` : `<span class="ver-no">unverified</span>`}</td></tr>`).join("")}</tbody></table>
    ${note("Only publicly announced, category-level relationships are recorded (e.g. which bank issues an airline's co-brand card). Supplier contracts, volumes and prices between specific companies are not public and are not inferred. Aircraft-type and engine dependencies need fleet data (FAA registry / filings) — next step.")}${src("Shared company registry (/commerce/entities.js); company filings and announcements as cited")}</section>`;
}
