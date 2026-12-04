// @ts-check
import { $, badge, esc, f, note, src } from "/eqd/ui.js";
import { merchantCost } from "/commerce/pricing.js";
import { money } from "/commerce/data.js";
import * as DS from "./deal.state.js";
import { bpf, dealBanner } from "./common.js";
const KEY = "simba.picn.rfp";
const PUBLIC = [
  { issuer: "NYS Office of General Services", scope: "Statewide American Express card acceptance (Group 79008)", ref: "Award NEG-23234, contract PS69501; replaced NEG-22265", period: "2021-11-16 → 2026-11-15 (option to renew)", url: "https://online.ogs.ny.gov/purchase/snt/awardnotes/7900823234a.pdf" },
  { issuer: "NYS Office of General Services", scope: "Payment processing services (Group 79008)", ref: "Contract PS68914, Key Merchant Services", period: "see contract", url: "https://online.ogs.ny.gov/purchase/snt/awardnotes/7900823111EC_KMS.pdf" },
  { issuer: "State of North Carolina, Office of the State Controller", scope: "American Express card acceptance", ref: "Agreement effective 2022-01-01", period: "see agreement", url: "https://osc.nc.gov/state-nc-caa-1-1-22-execution-version-amex/open" },
];
const B0 = [{ name: "Bid A — blended MDR", type: "mdr", rate: 0.021, perTxn: 0, settle: 1, service: 4 }, { name: "Bid B — IC++", type: "icpp", interchange: 0.017, scheme: 0.0013, markup: 0.003, markupPerTxn: 0.05, settle: 2, service: 3 }, { name: "Bid C — tiered", type: "tiered", tiers: [{ upTo: 5e8, rate: 0.0225 }, { upTo: null, rate: 0.0195 }], settle: 1, service: 5 }];
export async function mount(root) {
  const d = DS.load(); let S; try { S = JSON.parse(localStorage.getItem(KEY) || "null"); } catch {} S ||= { rfps: [], bids: structuredClone(B0), w: { price: 0.6, settle: 0.15, service: 0.25 } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
  function draw() {
    const res = S.bids.map((b) => ({ b, m: merchantCost(b, { ...d.p, settlementDays: b.settle }) })), minC = Math.min(...res.map((r) => r.m.net)), maxC = Math.max(...res.map((r) => r.m.net));
    const score = (r) => S.w.price * (maxC === minC ? 1 : (maxC - r.m.net) / (maxC - minC)) + S.w.settle * (1 - Math.min(1, (r.b.settle - 0) / 5)) + S.w.service * (r.b.service / 5);
    root.innerHTML = `<section class="card"><header><h2>RFP & Competitive Intelligence</h2><span>${badge("public awards · your bids")}</span></header>
      <h3>Public awards & agreements (reference)</h3><table class="t"><thead><tr><th>Issuer</th><th>Scope</th><th>Reference</th><th>Period</th></tr></thead><tbody>${PUBLIC.map((p) => `<tr><td>${esc(p.issuer)}</td><td style="text-align:left;white-space:normal"><a href="${p.url}" target="_blank" rel="noopener">${esc(p.scope)}</a></td><td>${esc(p.ref)}</td><td>${esc(p.period)}</td></tr>`).join("")}</tbody></table>
      <h3>Bid comparison</h3>${dealBanner(d)}
      <div class="tscroll"><table class="t"><thead><tr><th>Bid</th><th>Structure</th><th>Key terms</th><th>Settlement days</th><th>Service score (1–5)</th><th>Annual cost</th><th>Effective rate</th><th>Weighted score</th></tr></thead><tbody>${res.map((r, i) => `<tr><td><input data-b="${i}" data-k="name" value="${esc(r.b.name)}" style="width:170px"></td><td>${r.b.type}</td><td>${r.b.type === "mdr" ? `<input data-b="${i}" data-k="rate" data-pct="1" type="number" step="0.01" value="${+(r.b.rate * 100).toFixed(3)}" style="width:70px">%` : r.b.type === "icpp" ? `IC ${f(r.b.interchange * 100, 2)}% + scheme ${f(r.b.scheme * 100, 2)}% + markup <input data-b="${i}" data-k="markup" data-pct="1" type="number" step="0.01" value="${+(r.b.markup * 100).toFixed(3)}" style="width:60px">%` : r.b.tiers.map((t) => `${f(t.rate * 100, 2)}%${t.upTo ? ` to ${t.upTo / 1e6}m` : " above"}`).join(", ")}</td><td><input data-b="${i}" data-k="settle" type="number" value="${r.b.settle}" style="width:50px"></td><td><input data-b="${i}" data-k="service" type="number" min="1" max="5" value="${r.b.service}" style="width:50px"></td><td>${money(r.m.net)}</td><td>${bpf(r.m.effRate)}</td><td><b>${f(score(r) * 100, 0)}</b></td></tr>`).join("")}</tbody></table></div>
      <div class="row muted">Weights: price <input id="wp" type="number" step="0.05" value="${S.w.price}" style="width:60px"> settlement <input id="ws" type="number" step="0.05" value="${S.w.settle}" style="width:60px"> service <input id="wv" type="number" step="0.05" value="${S.w.service}" style="width:60px"></div>
      <h3>RFP tracker</h3><table class="t"><thead><tr><th>Issuer</th><th>Scope</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>${S.rfps.map((r, i) => `<tr><td><input data-r="${i}" data-k="issuer" value="${esc(r.issuer)}"></td><td><input data-r="${i}" data-k="scope" value="${esc(r.scope)}" style="width:260px"></td><td><input data-r="${i}" data-k="due" type="date" value="${esc(r.due)}"></td><td><select data-r="${i}" data-k="status">${["Watching", "Preparing", "Submitted", "Won", "Lost"].map((s) => `<option ${r.status === s ? "selected" : ""}>${s}</option>`).join("")}</select></td><td><button data-rdel="${i}">✕</button></td></tr>`).join("") || `<tr><td colspan="5" class="muted">No RFPs tracked.</td></tr>`}</tbody></table><div class="row"><button id="addr">Add RFP</button></div>
      ${note("Bids are your inputs; nothing here is a competitor's actual price. Competitor pricing is only recorded when it appears in a public document (e.g. a government award), with its citation.")}${src("Public procurement documents as linked")}</section>`;
  }
  draw();
  root.addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target), k = t.dataset.k;
    if (t.dataset.b && k) S.bids[+t.dataset.b][k] = t.dataset.pct ? +t.value / 100 : t.type === "number" ? +t.value : t.value;
    else if (t.dataset.r && k) S.rfps[+t.dataset.r][k] = t.value;
    else if (t.id === "wp") S.w.price = +t.value; else if (t.id === "ws") S.w.settle = +t.value; else if (t.id === "wv") S.w.service = +t.value; else return;
    save(); draw(); });
  root.addEventListener("click", (e) => { const t = /** @type {HTMLElement} */ (e.target); if (t.id === "addr") { S.rfps.push({ issuer: "", scope: "", due: "", status: "Watching" }); save(); draw(); } if (t.dataset.rdel) { S.rfps.splice(+t.dataset.rdel, 1); save(); draw(); } });
}
