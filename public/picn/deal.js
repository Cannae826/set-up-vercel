// @ts-check
import { $, badge, f, lineChart, note, src } from "/eqd/ui.js";
import { money } from "/commerce/data.js";
import { dealNPV, merchantCost, providerContribution } from "/commerce/pricing.js";
import * as DS from "./deal.state.js";
import { bpf, dealBanner, fld, readFld, set } from "./common.js";
export async function mount(root, q) {
  let d = DS.load(); if (q.get("co") && q.get("co") !== d.co) d = await DS.prefill(d, q.get("co"));
  function draw() {
    const s = { type: "mdr", rate: d.s.rate }, r = dealNPV(s, d.p, d.prov, d.o), m1 = merchantCost(s, d.p), p1 = providerContribution(s, d.p, d.prov);
    root.innerHTML = `<section class="card"><header><h2>Deal Economics</h2><span>${badge("model", "sim")}</span></header>${dealBanner(d)}
      <div class="form">${fld(d, "s.rate", "MDR", "pct")}${fld(d, "o.years", "Contract years")}${fld(d, "o.growth", "Volume growth p.a.", "pct")}${fld(d, "o.rateStep", "Rate change per year", "pct")}${fld(d, "o.merchantRate", "Merchant discount rate (NPV)", "pct")}${fld(d, "o.providerRate", "Provider hurdle / discount rate (NPV)", "pct")}${fld(d, "p.signingBonus", "Signing bonus ($, year 0)")}${fld(d, "p.rebateRate", "Volume rebate", "pct")}${fld(d, "prov.passThrough", "Provider pass-through cost", "pct")}${fld(d, "prov.processingPerTxn", "Provider processing per txn ($)")}${fld(d, "prov.fixedCost", "Provider fixed cost ($/yr)")}</div>
      <div class="tiles"><div class="tile"><div class="k">Merchant: PV of acceptance cost</div><div class="v">${money(-r.merchantNPV)}</div><div class="s">year-1 effective ${bpf(m1.effRate)}</div></div><div class="tile"><div class="k">Provider: NPV of contribution</div><div class="v ${r.providerNPV >= 0 ? "up" : "dn"}">${money(r.providerNPV)}</div><div class="s">year-1 margin ${bpf(p1.margin)}</div></div><div class="tile"><div class="k">Volume over term</div><div class="v">${money(r.rows.reduce((a, b) => a + b.vol, 0))}</div></div></div>
      <div class="tscroll"><table class="t"><thead><tr><th>Year</th><th>Volume</th><th>Merchant cost</th><th>Effective rate</th><th>Provider contribution</th></tr></thead><tbody>${r.rows.map((x) => `<tr><td>${x.t}</td><td>${money(x.vol)}</td><td>${money(x.merchantCost)}</td><td>${bpf(x.effRate)}</td><td>${money(x.providerContribution)}</td></tr>`).join("")}</tbody></table></div>
      <div id="ch"></div>
      ${note("Signing bonus is paid in year 0 by the provider (negative for the provider, reduces the merchant's PV cost). Provider contribution = fees − pass-through − processing − losses − funding of early settlement − incentives − fixed cost. Every input is an assumption unless labelled.")}${src("Pricing engine /commerce/pricing.js — dealNPV")}</section>`;
    lineChart($("#ch", root), [{ name: "Merchant cost", data: r.rows.map((x) => [x.t, x.merchantCost / 1e6]), dots: true }, { name: "Provider contribution", data: r.rows.map((x) => [x.t, x.providerContribution / 1e6]), dots: true, color: "#2E7D32" }], { xfmt: (x) => "Y" + f(x, 0), yfmt: (v) => "$" + f(v, 1) + "m", h: 200, xlab: "year" });
  }
  draw();
  root.addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); if (!t.dataset.path) return; set(d, t.dataset.path, readFld(t)); DS.save(d); draw(); });
}
