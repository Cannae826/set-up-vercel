// @ts-check
import { $, badge, esc, f, lineChart, note, src } from "/eqd/ui.js";
import { byId } from "/commerce/entities.js";
import { fred, kindTag, money } from "/commerce/data.js";
import { AIRLINES } from "./common.js";
export async function mount(root, q) {
  const F = await fred(["DJFUELUSGULF"]), s = F.series.DJFUELUSGULF?.data || [], last = s.at(-1), d = F.mode === "dummy", co = byId(q.get("co") || "") || AIRLINES[0];
  root.innerHTML = `${d ? `<div class="beta dummy" style="margin:10px 0 0">BETA · dummy data (FRED unreachable) — simulated, not real.</div>` : ""}<section class="card"><header><h2>Fuel & Procurement</h2><span>${badge(d ? "dummy" : "EIA via FRED", d ? "warn" : "obs")}</span></header>
    <div class="tiles"><div class="tile"><div class="k">Jet fuel, US Gulf Coast</div><div class="v">${last ? "$" + f(last[1], 3) : "—"}</div><div class="s">per gallon · ${last?.[0] ?? ""}</div></div></div><div id="c"></div>
    <h3>Fuel cost sensitivity — ${esc(co.name)}</h3><div class="form"><label>Annual fuel consumption (million gallons) ${kindTag("hypothetical")}<input id="g" type="number" placeholder="from the 10-K fuel table"></label><label>Hedged share ${kindTag("hypothetical")}<input id="h" type="number" step="0.05" value="0"></label><label>Price change ($/gal)<input id="dp" type="number" step="0.05" value="0.25"></label><label>Into-plane spread over Gulf Coast ($/gal) ${kindTag("hypothetical")}<input id="sp" type="number" step="0.05" value="0.3"></label></div><div id="o" class="note">US airlines report gallons consumed and average price per gallon in their 10-K; enter gallons to see the cost impact.</div>
    ${note("Fuel procurement is one of the largest B2B spend lines; in the payments model it enters as procurement spend in scope, almost all paid by wire/ACH under supply contracts rather than card.")}${src(d ? "BETA dummy series" : "U.S. Energy Information Administration via FRED (DJFUELUSGULF)")}</section>`;
  lineChart($("#c", root), [{ name: "Jet fuel $/gal", data: s.slice(-1300) }], { yfmt: (v) => "$" + f(v, 2), h: 240 });
  root.addEventListener("input", () => { const g = +/** @type {HTMLInputElement} */ ($("#g", root)).value * 1e6, h = +/** @type {HTMLInputElement} */ ($("#h", root)).value, dp = +/** @type {HTMLInputElement} */ ($("#dp", root)).value, sp = +/** @type {HTMLInputElement} */ ($("#sp", root)).value; if (!g || !last) return; const base = g * (last[1] + sp); $("#o", root).innerHTML = `Annual fuel bill at today's price ≈ <b>${money(base)}</b> ${kindTag("modeled")} · a ${dp >= 0 ? "+" : ""}$${f(dp, 2)}/gal move changes unhedged cost by <b>${money(g * (1 - h) * dp)}</b>.`; });
}
