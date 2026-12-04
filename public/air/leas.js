// @ts-check
/* LEAS — aircraft leasing: lessor financials (SEC) and a lease-rate-factor calculator on the user's own inputs. */
import { esc } from "/eqd/ui.js";
import { sec, latest, money, tag, unavailable } from "./feed.js";
import { COMPANIES } from "./registry.js";

/** Lease rate factor = monthly rent / aircraft value; simple annual yield = 12 × LRF. */
export const lrf = (rentMonthly, value) => (value > 0 ? rentMonthly / value : null);
export async function mount(root) {
  const L = COMPANIES.filter((c) => c.kind === "Aircraft lessor");
  root.innerHTML = `<section class="card"><header><h2><span class="code">LEAS</span>Aircraft Leasing</h2></header><div id="sec"><p class="muted">Loading SEC EDGAR…</p></div></section>
    <div class="grid2"><section class="card"><header><h2>Lease rate factor calculator</h2>${tag("simulated", "Your inputs — not market data")}</header><div class="form"><label>Aircraft value ($m)<input id="v" type="number" step="0.1" placeholder="e.g. appraisal"></label><label>Monthly rent ($k)<input id="r" type="number" step="1" placeholder="your assumption"></label></div><div id="o" style="margin-top:8px"><p class="muted">Enter both values. SIMBA does not supply market values or lease rates.</p></div></section>
    <section class="card"><header><h2>Not available</h2></header><dl class="kv"><dt>Current lease rates & values by type</dt><dd>${unavailable("Appraisers (Ishka, Cirium Values, IBA) — licensed")}</dd><dt>Lessor ↔ airline portfolio links</dt><dd>${unavailable("Lessor fleet lists are partial in filings; full links need Cirium / ch-aviation — licensed")}</dd><dt>Share of fleet leased, by airline</dt><dd>${unavailable("10-K fleet tables — not yet parsed")}</dd></dl></section></div>`;
  const $ = (s) => /** @type {HTMLInputElement} */ (root.querySelector(s));
  const calc = () => { const v = +$("#v").value * 1e6, r = +$("#r").value * 1e3; const x = lrf(r, v); root.querySelector("#o").innerHTML = x ? `<dl class="kv"><dt>Lease rate factor</dt><dd><b>${(x * 100).toFixed(2)}%</b> per month</dd><dt>Annual rent</dt><dd>${money(r * 12)}</dd><dt>Simple gross yield</dt><dd>${(x * 1200).toFixed(1)}% p.a.</dd></dl><p class="src">LRF = monthly rent ÷ aircraft value. Ignores residual value, maintenance reserves and financing — a quick comparison metric.</p>` : `<p class="muted">Enter both values.</p>`; };
  root.querySelector(".form")?.addEventListener("input", calc);
  sec(L.map((c) => c.ticker)).then((j) => { const row = (c) => { const f = j.companies?.[c.ticker], r = latest(f, "revenue"), ni = latest(f, "netIncome"), d = latest(f, "debt"), ca = latest(f, "cash"); return `<tr><td class="l">${esc(c.name)} <span class="muted">${esc(c.ticker)}</span></td><td>${r?.end?.slice(0, 4) || "—"}</td><td>${money(r?.val)}</td><td>${money(ni?.val)}</td><td>${money(d?.val)}</td><td>${money(ca?.val)}</td><td>${r && d ? (d.val / r.val).toFixed(1) + "×" : "—"}</td></tr>`; };
    root.querySelector("#sec").innerHTML = `<table class="t"><tr><th class="l">Lessor</th><th>FY</th><th>Revenue</th><th>Net income</th><th>Long-term debt</th><th>Cash</th><th>Debt / revenue</th></tr>${L.map(row).join("")}</table><p class="src">SEC EDGAR XBRL (AerCap files Form 20-F; Air Lease Form 10-K) ${tag("reported")}. Debt tag availability varies by filer; “—” means the standard tag was not found. Debt / revenue is a computed ratio ${tag("estimated")}.</p>`; }).catch((e) => { root.querySelector("#sec").innerHTML = `<p class="warn">SEC EDGAR unavailable: ${esc(e.message)}</p>`; });
}
