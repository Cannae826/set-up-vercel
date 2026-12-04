// @ts-check
import { $, badge, esc, f, note, src } from "/eqd/ui.js";
import { byId } from "/commerce/entities.js";
import { money } from "/commerce/data.js";
import { rankConcessions, zopa } from "/commerce/pricing.js";
import * as ST from "/commerce/store.js";
import * as DS from "./deal.state.js";
import { bpf, dealBanner, fld, readFld, set } from "./common.js";
const LEVERS = [
  { name: "Longer term (+2 years)", giver: "merchant", cost: 0, value: 400000, note: "Provider values volume certainty" },
  { name: "Faster settlement (T+1 → same day)", giver: "provider", cost: 150000, value: 220000, note: "Working capital for the merchant" },
  { name: "Signing bonus", giver: "provider", cost: 600000, value: 600000, note: "Cash now; usually amortised" },
  { name: "Marketing fund / co-promotion", giver: "provider", cost: 250000, value: 400000, note: "Joint marketing the merchant would fund anyway" },
  { name: "Enhanced transaction data (lower-rate tier)", giver: "merchant", cost: 120000, value: 300000, note: "Better data lowers risk / qualifies for a data-rich rate" },
  { name: "Remove a fee line (e.g. custom reporting)", giver: "provider", cost: 50000, value: 90000, note: "" },
  { name: "Acceptance across all locations / channels", giver: "merchant", cost: 100000, value: 500000, note: "Coverage is valuable to the network" },
];
export async function mount(root, q) {
  let d = DS.load(); if (q.get("co") && q.get("co") !== d.co) d = await DS.prefill(d, q.get("co"));
  let proposed = d.s.rate, items = structuredClone(LEVERS), loaded = null;
  if (q.get("scn")) { loaded = ST.get("scenarios", q.get("scn")); if (loaded) { d = { ...d, ...loaded.deal }; proposed = loaded.proposed; items = loaded.items; } }
  function draw() {
    const s = { type: "mdr", rate: d.s.rate }, z = zopa(s, d.p, d.prov, d.m, d.pr), su = z.surplusAt(proposed), co = byId(d.co || "");
    const lo = Math.min(z.providerMin ?? 0, z.merchantMax, proposed) - 0.002, hi = Math.max(z.providerMin ?? 0, z.merchantMax, proposed) + 0.002, X = (r) => ((r - lo) / (hi - lo)) * 100;
    const ranked = rankConcessions(items);
    root.innerHTML = `<section class="card"><header><h2>Contract Negotiation${co ? ` — ${esc(co.name)}` : ""}</h2><span>${badge("BATNA / ZOPA", "sim")}</span></header>${dealBanner(d)}
      <div class="grid2"><div><h3>Merchant side</h3><div class="form">${fld(d, "m.altEffRate", "Best alternative all-in rate incl. cross-border, FX & fees (BATNA)", "pct")}${fld(d, "m.switchingCost", "Switching cost ($, one-off)")}${fld(d, "m.termYears", "Amortise over (years)")}${fld(d, "m.valueAdd", "Annual value of this provider's extras ($)")}</div></div>
      <div><h3>Provider side</h3><div class="form">${fld(d, "pr.hurdle", "Minimum annual contribution ($)")}${fld(d, "prov.passThrough", "Pass-through / issuer-side cost", "pct")}${fld(d, "prov.processingPerTxn", "Processing per txn ($)")}${fld(d, "prov.fixedCost", "Fixed cost ($/yr)")}</div></div></div>
      <h3>Zone of possible agreement (blended MDR)</h3>
      <div style="position:relative;height:64px;margin:10px 0 28px;background:#F5F7FA;border:1px solid var(--line)">
        ${z.exists ? `<div style="position:absolute;top:0;bottom:0;left:${X(z.providerMin)}%;width:${X(z.merchantMax) - X(z.providerMin)}%;background:#D7E8FA"></div>` : ""}
        ${z.providerMin != null ? `<div style="position:absolute;top:0;bottom:0;left:${X(z.providerMin)}%;border-left:2px solid #2E7D32"><span class="cite" style="position:absolute;top:66px;white-space:nowrap">Provider min ${bpf(z.providerMin)}</span></div>` : ""}
        <div style="position:absolute;top:0;bottom:0;left:${X(z.merchantMax)}%;border-left:2px solid #C62828"><span class="cite" style="position:absolute;top:-18px;white-space:nowrap">Merchant max ${bpf(z.merchantMax)}</span></div>
        <div style="position:absolute;top:18px;left:calc(${X(proposed)}% - 6px);width:12px;height:28px;background:#1565C0" title="Proposed"></div></div>
      <div class="row"><label class="muted">Proposed rate (%) <input id="prop" type="number" step="0.01" value="${+(proposed * 100).toFixed(3)}"></label>${z.exists ? `<button id="mid">Set to midpoint ${bpf(z.mid)}</button>` : ""}</div>
      <div class="tiles"><div class="tile"><div class="k">ZOPA</div><div class="v">${z.exists ? bpf(z.width) : "none"}</div><div class="s">${z.exists ? `${bpf(z.providerMin)} – ${bpf(z.merchantMax)}` : "Provider minimum exceeds the merchant's walk-away rate — change scope, term or costs"}</div></div><div class="tile"><div class="k">Merchant surplus at proposal</div><div class="v ${su.merchant >= 0 ? "up" : "dn"}">${money(su.merchant)}</div><div class="s">per year vs BATNA</div></div><div class="tile"><div class="k">Provider surplus at proposal</div><div class="v ${su.provider >= 0 ? "up" : "dn"}">${money(su.provider)}</div><div class="s">per year above hurdle</div></div></div>
      <h3>Concession planner</h3><p class="note">Trade concessions that are cheap for the giver and valuable for the receiver first (ranked by value ÷ cost). Values are your estimates, per year.</p>
      <div class="tscroll"><table class="t"><thead><tr><th>Concession</th><th>Given by</th><th>Cost to giver</th><th>Value to receiver</th><th>Value ÷ cost</th><th>Note</th><th></th></tr></thead><tbody>${ranked.map((x) => { const i = items.indexOf(items.find((y) => y.name === x.name)); return `<tr><td><input data-i="${i}" data-k="name" value="${esc(x.name)}" style="width:240px"></td><td><select data-i="${i}" data-k="giver"><option ${x.giver === "merchant" ? "selected" : ""}>merchant</option><option ${x.giver === "provider" ? "selected" : ""}>provider</option></select></td><td><input data-i="${i}" data-k="cost" type="number" value="${x.cost}" style="width:100px"></td><td><input data-i="${i}" data-k="value" type="number" value="${x.value}" style="width:100px"></td><td>${Number.isFinite(x.ratio) ? f(x.ratio, 2) + "×" : "free"}</td><td class="cite">${esc(x.note || "")}</td><td><button data-del="${i}">✕</button></td></tr>`; }).join("")}</tbody></table></div>
      <div class="row"><button id="addc">Add concession</button><button id="save" class="pri">Save as negotiation scenario</button><span id="msg" class="muted">${loaded ? `Loaded ${esc(loaded.id)}` : ""}</span></div>
      <h3>Saved scenarios</h3>${ST.list("scenarios").map((x) => `<div><a data-go="negotiation?scn=${x.id}" href="#">${esc(x.id)}</a> — ${esc(byId(x.deal.co)?.name || "generic")} · proposed ${bpf(x.proposed)} · ${x.updated.slice(0, 10)}</div>`).join("") || "<p class='muted'>None yet.</p>"}
      ${note("Merchant maximum = best alternative rate + (amortised switching cost + value of extras − other costs net of incentives) ÷ volume. Provider minimum solves contribution = hurdle. Simplified: one blended rate, one year; use Deal Economics for multi-year NPV.")}${src("Pricing engine /commerce/pricing.js — zopa, rankConcessions")}</section>`;
  }
  draw();
  root.addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); if (t.dataset.path) { set(d, t.dataset.path, readFld(t)); DS.save(d); } else if (t.id === "prop") proposed = +t.value / 100; else if (t.dataset.k) { const it = items[+(t.dataset.i || 0)]; it[t.dataset.k] = t.type === "number" ? +t.value : t.value; } else return; draw(); });
  root.addEventListener("click", (e) => { const t = /** @type {HTMLElement} */ (e.target);
    if (t.id === "mid") { const z = zopa({ type: "mdr", rate: d.s.rate }, d.p, d.prov, d.m, d.pr); proposed = z.mid; draw(); }
    if (t.id === "addc") { items.push({ name: "New concession", giver: "provider", cost: 0, value: 0, note: "" }); draw(); }
    if (t.dataset.del) { items.splice(+t.dataset.del, 1); draw(); }
    if (t.id === "save") { const s = ST.put("scenarios", { ...(loaded ? { id: loaded.id, created: loaded.created } : {}), deal: structuredClone(d), proposed, items }); loaded = s; draw(); $("#msg", root).textContent = `Saved ${s.id} (this browser).`; } });
}
