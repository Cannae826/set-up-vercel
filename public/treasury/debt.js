// @ts-check
/* DEBT — public debt (Debt to the Penny), average interest rate on marketable debt by security type, federal deficit
 * (Monthly Treasury Statement) and federal interest payments (BEA). */
import { esc, f, lineChart } from "/eqd/ui.js";
import { api, fred, last, at, back, usd, asof, unavailable, COLORS } from "./data.js";

export async function mount(root) {
  root.innerHTML = `<section class="card"><header><h2>Public Debt Outstanding</h2><span id="as1"></span></header><div class="tiles" id="tl"><p class="muted">Loading Fiscal Data…</p></div><div id="c1" style="margin-top:8px"></div></section>
    <section class="card"><header><h2>Average interest rate on marketable debt</h2><span id="as2"></span></header><div id="c2"></div><div class="tscroll" id="t2"></div></section>
    <div class="grid2"><section class="card"><header><h2>Federal deficit (12-month sum)</h2></header><div id="c3"></div><p class="src" id="s3"></p></section>
    <section class="card"><header><h2>Federal interest payments</h2></header><div id="c4"></div><p class="src" id="s4"></p></section></div>`;
  const $ = (s) => /** @type {HTMLElement} */ (root.querySelector(s));
  api("debt").then((j) => { const R = j.rows, r = last(R); if (!r) throw new Error("no rows"); const y1 = at(R, back(r[0], 365)), y5 = at(R, back(r[0], 1826));
    $("#as1").innerHTML = asof(r[0], "Debt to the Penny", j.url);
    $("#tl").innerHTML = [["Total public debt", r[3]], ["Held by the public", r[1]], ["Intragovernmental", r[2]]].map(([k, v]) => `<div class="tile"><div class="k">${k}</div><div class="v">${usd(v)}</div></div>`).join("") + `<div class="tile"><div class="k">Change, 1 year</div><div class="v">${y1 ? usd(r[3] - y1[3]) : "—"}</div><div class="s">${y1 ? f(100 * (r[3] / y1[3] - 1), 1) + "%" : ""}</div></div><div class="tile"><div class="k">Change, 5 years</div><div class="v">${y5 ? usd(r[3] - y5[3]) : "—"}</div></div>`;
    lineChart($("#c1"), [{ name: "Total ($tn)", color: COLORS[0], data: R.map((x) => [x[0], x[3] / 1e12]), w: 2 }, { name: "Held by the public ($tn)", color: COLORS[1], data: R.filter((x) => x[1] != null).map((x) => [x[0], x[1] / 1e12]) }, { name: "Intragovernmental ($tn)", color: COLORS[3], data: R.filter((x) => x[2] != null).map((x) => [x[0], x[2] / 1e12]) }], { h: 240, y0: 0, yfmt: (v) => `$${v.toFixed(0)}tn` });
  }).catch((e) => { $("#tl").innerHTML = unavailable("Debt to the Penny", e.message); });
  api("avg-rates").then((j) => { const keys = ["Treasury Bills", "Treasury Notes", "Treasury Bonds", "Treasury Inflation-Protected Securities (TIPS)", "Treasury Floating Rate Notes (FRN)", "Total Marketable"].filter((k) => j.series[k]?.length);
    if (!keys.length) throw new Error(`no recognised series (got ${Object.keys(j.series).slice(0, 6).join(", ")})`);
    const d = last(j.series["Total Marketable"] || j.series[keys[0]])?.[0]; $("#as2").innerHTML = asof(d, "Fiscal Data, monthly", j.url);
    lineChart($("#c2"), keys.map((k, i) => ({ name: k.replace("Treasury ", "").replace(/ \(.*\)/, ""), color: k === "Total Marketable" ? "#1E2329" : COLORS[i], w: k === "Total Marketable" ? 2.4 : 1.4, data: j.series[k] })), { h: 240, yfmt: (v) => `${v.toFixed(2)}%` });
    $("#t2").innerHTML = `<table class="t"><tr><th class="l">Security</th><th>Latest %</th><th>1 year ago %</th><th>Change</th></tr>${keys.map((k) => { const s = j.series[k], v = last(s), y = at(s, back(v[0], 365)); return `<tr><td class="l">${esc(k)}</td><td>${f(v[1], 3)}</td><td>${y ? f(y[1], 3) : "—"}</td><td>${y ? (v[1] - y[1] > 0 ? "+" : "") + f((v[1] - y[1]) * 100, 0) + " bp" : "—"}</td></tr>`; }).join("")}</table><p class="note">The average rate rises with a lag to market yields: maturing low-coupon debt is refinanced at current rates. The gap between the 10Y yield and the average marketable rate indicates further pressure on interest costs.</p>`;
  }).catch((e) => { $("#c2").innerHTML = unavailable("Average interest rates", e.message); });
  fred(["MTSDS133FMS", "A091RC1Q027SBEA"]).then(({ s, errors }) => {
    const m = s.MTSDS133FMS || []; if (m.length > 12) { const roll = m.slice(11).map((p, i) => [p[0], m.slice(i, i + 12).reduce((a, x) => a + x[1], 0) / 1e6]); lineChart($("#c3"), [{ name: "12-month surplus (+) / deficit (−), $tn", color: COLORS[4], data: roll }], { h: 200, ref: [0], yfmt: (v) => `$${v.toFixed(1)}tn` }); $("#s3").innerHTML = `Source: Monthly Treasury Statement via FRED MTSDS133FMS (not seasonally adjusted, $mn); 12-month rolling sum computed by SIMBA. Latest month ${esc(last(m)[0].slice(0, 7))}.`; }
    else $("#c3").innerHTML = unavailable("Monthly Treasury Statement", errors.MTSDS133FMS);
    const ip = s.A091RC1Q027SBEA || []; if (ip.length) { lineChart($("#c4"), [{ name: "Federal interest payments, SAAR $bn", color: COLORS[2], data: ip }], { h: 200, y0: 0, yfmt: (v) => `$${v.toFixed(0)}bn` }); $("#s4").innerHTML = `Source: BEA NIPA via FRED A091RC1Q027SBEA, quarterly, seasonally adjusted annual rate. Latest ${esc(last(ip)[0])}.`; }
    else $("#c4").innerHTML = unavailable("Federal interest payments", errors.A091RC1Q027SBEA);
  }).catch((e) => { $("#c3").innerHTML = unavailable("FRED fiscal series", e.message); });
}
