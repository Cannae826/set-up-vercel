// @ts-check
import { $, badge, esc, f, note, src } from "/eqd/ui.js";
import { CATEGORIES, CONTRACTS, CONTRACT_TYPES, compare, diffWords, piiScan, segment } from "/commerce/contracts.js";
import { byId } from "/commerce/entities.js";
import * as ST from "/commerce/store.js";
/** Public agreements identified but not yet ingested (classification only; no terms extracted). */
const IDENTIFIED = [
  { title: "State of North Carolina – American Express Card Acceptance Agreement (effective 1 Jan 2022)", type: "merchant_acceptance", url: "https://osc.nc.gov/state-nc-caa-1-1-22-execution-version-amex/open" },
  { title: "NYS OGS – Payment Processing Services, Key Merchant Services, LLC (PS68914)", type: "processing_services", url: "https://online.ogs.ny.gov/purchase/snt/awardnotes/7900823111EC_KMS.pdf" },
  { title: "NYS OGS – Purchasing, Travel and NET Card Services, JPMorgan Chase Bank (PS69527)", type: "corporate_card", url: "https://online.ogs.ny.gov/purchase/snt/awardnotes/7900823217_EC.pdf" },
];
const all = () => [...CONTRACTS, ...ST.list("contracts")];
export async function mount(root, q) {
  const co = q.get("co"), id = q.get("id");
  if (id) return detail(root, all().find((c) => c.id === id));
  const list = all().filter((c) => !co || c.parties?.includes(co));
  root.innerHTML = `<section class="card"><header><h2>Customized Contract Intelligence</h2><span>${badge("public documents · cited")}</span></header>
    ${co ? `<p class="note">Filtered to ${esc(byId(co)?.name || co)} — <a data-go="contracts" href="#">show all</a></p>` : ""}
    <h3>Library</h3><div class="tscroll"><table class="t"><thead><tr><th>Contract</th><th>Classification</th><th>Period</th><th>Clauses</th><th>Human-verified</th></tr></thead><tbody>${list.map((c) => { const v = c.clauses.filter((k) => ST.verifications()[`${c.id}:${k.id}`]).length; return `<tr><td><a data-go="contracts?id=${c.id}" href="#">${esc(c.title)}</a></td><td>${esc(CONTRACT_TYPES[c.type] || c.type)}</td><td>${c.period ? `${c.period.from} → ${c.period.to}` : "—"}</td><td>${c.clauses.length}</td><td>${v} / ${c.clauses.length}</td></tr>`; }).join("") || `<tr><td colspan="5" class="muted">No contracts for this company yet.</td></tr>`}</tbody></table></div>
    <h3>Classification</h3><p class="note">Merchant acceptance agreements are kept separate from consumer cardmember agreements, corporate card agreements and loyalty program terms — they govern different parties and economics. Consumer documents are not stored here.</p><table class="t"><tbody>${Object.entries(CONTRACT_TYPES).map(([k, v]) => `<tr><td style="text-align:left">${esc(v)}</td><td>${all().filter((c) => c.type === k).length} in library</td></tr>`).join("")}</tbody></table>
    <h3>Identified public agreements — not yet ingested</h3><table class="t"><tbody>${IDENTIFIED.map((x) => `<tr><td style="text-align:left;white-space:normal"><a href="${x.url}" target="_blank" rel="noopener">${esc(x.title)}</a></td><td>${esc(CONTRACT_TYPES[x.type])}</td></tr>`).join("")}</tbody></table>
    <h3>Compare two contracts</h3><div class="row"><select id="ca">${all().map((c) => `<option value="${c.id}">${esc(c.title.slice(0, 70))}</option>`).join("")}</select><select id="cb">${all().map((c, i) => `<option value="${c.id}" ${i === 1 ? "selected" : ""}>${esc(c.title.slice(0, 70))}</option>`).join("")}</select><button id="cmp">Compare by clause category</button></div><div id="cmpout"></div>
    <h3>Add a public agreement (paste text)</h3>
    <div class="form"><label>Title<input id="nt" placeholder="e.g. State X – Card Acceptance Agreement"></label><label>Classification<select id="ny">${Object.entries(CONTRACT_TYPES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("")}</select></label><label>Source URL<input id="nu" placeholder="https://… public document"></label></div>
    <textarea id="nx" class="clause" placeholder="Paste the agreement text. It is split into clauses on numbered headings and tagged by category; every clause starts unverified."></textarea><div class="row"><button id="add" class="pri">Segment & add</button><span id="addmsg" class="muted"></span></div>
    ${note("Only public or authorized documents. Text is screened for card numbers, SSNs, emails and phone numbers and refused if any are found. Stored in this browser only.")}</section>`;
  root.addEventListener("click", (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (t.id === "cmp") { const a = all().find((c) => c.id === /** @type {HTMLSelectElement} */ ($("#ca", root)).value), b = all().find((c) => c.id === /** @type {HTMLSelectElement} */ ($("#cb", root)).value); if (!a || !b) return; $("#cmpout", root).innerHTML = `<div class="tscroll"><table class="t"><thead><tr><th>Category</th><th>A: ${esc(a.title.slice(0, 40))}</th><th>B: ${esc(b.title.slice(0, 40))}</th><th>Coverage</th></tr></thead><tbody>${compare(a, b).filter((r) => r.status !== "neither").map((r) => `<tr><td>${esc(r.label)}</td><td style="text-align:left;white-space:normal">${esc(r.a.join("; ")) || "—"}</td><td style="text-align:left;white-space:normal">${esc(r.b.join("; ")) || "—"}</td><td>${r.status}</td></tr>`).join("")}</tbody></table></div>`; }
    if (t.id === "add") {
      const txt = /** @type {HTMLTextAreaElement} */ ($("#nx", root)).value, title = /** @type {HTMLInputElement} */ ($("#nt", root)).value.trim(), msg = $("#addmsg", root);
      const pii = piiScan(txt); if (pii.length) { msg.innerHTML = `<span class="warn">Not stored — found: ${pii.join(", ")}. Remove personal data or use a public document.</span>`; return; }
      if (!title || txt.length < 200) { msg.textContent = "Add a title and at least a few paragraphs of text."; return; }
      const cl = segment(txt); const c = ST.put("contracts", { title, type: /** @type {HTMLSelectElement} */ ($("#ny", root)).value, parties: [], sources: [{ label: "User-supplied text", url: /** @type {HTMLInputElement} */ ($("#nu", root)).value }], versions: [{ v: "1.0", date: new Date().toISOString().slice(0, 10), label: "Added", text: txt.slice(0, 200000) }], notStated: [], clauses: cl, public: true });
      msg.innerHTML = `Added ${esc(c.id)} with ${cl.length} clauses — <a data-go="contracts?id=${c.id}" href="#">open</a>.`;
    }
  });
}
function detail(root, c) {
  if (!c) { root.innerHTML = `<section class="card"><p class="warn">Contract not found.</p></section>`; return; }
  let cat = "";
  const draw = () => {
    const V = ST.verifications(), cl = c.clauses.filter((k) => !cat || k.category === cat);
    root.innerHTML = `<section class="card"><header><h2>${esc(c.title)}</h2><span>${badge(CONTRACT_TYPES[c.type] || c.type)}</span></header>
      <p>${c.contractNo ? `Contract ${esc(c.contractNo)} · ` : ""}${c.award ? `Award ${esc(c.award)} · ` : ""}${c.period ? `Period ${c.period.from} → ${c.period.to} · ${esc(c.period.renewal)}` : ""}</p>
      <p>Parties: ${(c.parties || []).map((p) => `<a data-go="merchant?co=${p}" href="#">${esc(byId(p)?.name || p)}</a>`).join(" · ") || "—"}</p>
      <p class="cite">Sources: ${(c.sources || []).map((s) => (s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>` : esc(s.label))).join(" · ")}</p>
      ${c.period && c.period.to < new Date().toISOString().slice(0, 10) ? `<p class="warn">The stated contract period ended ${c.period.to}. Any renewal or replacement is not in this library — check the issuing agency before relying on these terms.</p>` : ""}
      <h3>Versions</h3><table class="t"><tbody>${(c.versions || []).map((v) => `<tr><td>${esc(v.v)}</td><td>${v.date}</td><td style="text-align:left">${v.src ? `<a href="${esc(v.src)}" target="_blank" rel="noopener">${esc(v.label)}</a>` : esc(v.label)}</td></tr>`).join("")}</tbody></table>
      <h3>Clauses</h3><div class="row"><label class="muted">Category <select id="cat"><option value="">All (${c.clauses.length})</option>${Object.entries(CATEGORIES).filter(([k]) => c.clauses.some((x) => x.category === k)).map(([k, v]) => `<option value="${k}" ${cat === k ? "selected" : ""}>${esc(v)} (${c.clauses.filter((x) => x.category === k).length})</option>`).join("")}</select></label><span class="muted">${c.clauses.filter((k) => V[`${c.id}:${k.id}`]).length} of ${c.clauses.length} human-verified</span></div>
      <div class="tscroll"><table class="t"><thead><tr><th>Section</th><th>Heading</th><th>Category</th><th style="text-align:left">Summary (paraphrased)</th><th>Key values</th><th>Citation</th><th>Verification</th></tr></thead><tbody>${cl.map((k) => { const v = V[`${c.id}:${k.id}`]; return `<tr><td>${esc(k.section)}</td><td>${esc(k.heading)}</td><td>${esc(CATEGORIES[k.category] || k.category)}</td><td style="text-align:left;white-space:normal;min-width:320px">${esc(k.summary)}</td><td style="text-align:left;white-space:normal">${Object.entries(k.values || {}).map(([a, b]) => `<span class="pill">${esc(a)}: ${esc(typeof b === "number" && b < 1 && b > 0 ? f(b * 100, 2) + "%" : Array.isArray(b) ? b.join(", ") : b)}</span>`).join("")}</td><td class="cite">${k.src ? `<a href="${esc(k.src)}" target="_blank" rel="noopener">§${esc(k.section)}${k.page ? `, p. ${esc(k.page)}` : ""}</a>` : esc(k.section)}</td><td>${v ? `<span class="ver-ok">✓ ${esc(v.by)} ${v.at.slice(0, 10)}</span> <button data-unv="${k.id}">undo</button>` : `<span class="ver-no">${esc(k.extraction)}</span> <button data-ver="${k.id}">Mark verified</button>`}</td></tr>`; }).join("")}</tbody></table></div>
      ${c.notStated?.length ? `<h3>Not stated in the documents (not filled in)</h3><ul>${c.notStated.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      <h3>Version comparison (text)</h3><p class="note">Paste two versions of a clause or amendment to see word-level changes.</p><div class="grid2"><textarea id="va" class="clause" placeholder="Earlier version"></textarea><textarea id="vb" class="clause" placeholder="Later version"></textarea></div><div class="row"><button id="diff">Compare versions</button></div><div id="dout"></div>
      ${note("Summaries are machine-extracted paraphrases of the public PDF. Before relying on a clause, open the cited page, check it, and mark it verified (your initials are stored in this browser).")}</section>`;
  };
  draw();
  root.addEventListener("change", (e) => { const t = /** @type {HTMLSelectElement} */ (e.target); if (t.id === "cat") { cat = t.value; draw(); } });
  root.addEventListener("click", (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    if (t.dataset.ver) { const by = (prompt0(root) || "").trim(); if (!by) return; ST.verify(`${c.id}:${t.dataset.ver}`, { by, at: new Date().toISOString() }); draw(); }
    if (t.dataset.unv) { ST.verify(`${c.id}:${t.dataset.unv}`, null); draw(); }
    if (t.id === "diff") { const d = diffWords(/** @type {HTMLTextAreaElement} */ ($("#va", root)).value, /** @type {HTMLTextAreaElement} */ ($("#vb", root)).value); $("#dout", root).innerHTML = `<p style="line-height:1.8">${d.map((x) => x.op === "=" ? esc(x.t) : x.op === "-" ? `<del style="background:#FDECEA;color:#B71C1C">${esc(x.t)}</del>` : `<ins style="background:#E8F5E9;color:#1B5E20;text-decoration:none">${esc(x.t)}</ins>`).join(" ")}</p>`; }
  });
}
/** Verifier initials without a browser dialog: stored once per session in an inline field. */
function prompt0(root) { let v = ""; try { v = sessionStorage.getItem("simba.picn.verifier") || ""; } catch {} if (v) return v; const el = document.createElement("div"); el.className = "row"; el.innerHTML = `<label class="muted">Your initials for verification records <input id="vi" size="6"></label><button id="vok">Save</button>`; root.querySelector("h3")?.before(el); el.querySelector("#vok")?.addEventListener("click", () => { try { sessionStorage.setItem("simba.picn.verifier", /** @type {HTMLInputElement} */ (el.querySelector("#vi")).value.trim()); } catch {} el.remove(); }); return ""; }
