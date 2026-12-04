// @ts-check
import { $, badge, esc, f, lineChart, note, src } from "/eqd/ui.js";
import { INDUSTRIES, companiesIn, byId } from "/commerce/entities.js";
import { fred, kindTag } from "/commerce/data.js";
import { DEFAULTS } from "/commerce/txecon.js";
export async function mount(root, q) {
  const ids = INDUSTRIES.filter((i) => i.fred).map((i) => i.fred), F = await fred(ids), d = F.mode === "dummy";
  const sel = byId(q.get("id") || "") || INDUSTRIES[0];
  const yoy = (s) => { if (!s?.length) return null; const l = s.at(-1), p = s.find((x) => x[0] >= String(+l[0].slice(0, 4) - 1) + l[0].slice(4)); return p ? l[1] / p[1] - 1 : null; };
  root.innerHTML = `${d ? `<div class="beta dummy" style="margin:10px 0 0">BETA · Census sales series are dummy data (FRED unreachable) — simulated, not real.</div>` : ""}<section class="card"><header><h2>Industry Intelligence</h2><span>${badge(d ? "dummy" : "Census via FRED", d ? "warn" : "obs")}</span></header>
    <div class="tscroll"><table class="t"><thead><tr><th>Industry</th><th>Monthly sales (latest)</th><th>y/y</th><th>Month</th><th>Companies</th></tr></thead><tbody>${INDUSTRIES.map((i) => { const s = F.series[i.fred]?.data; return `<tr class="${i.id === sel.id ? "sel" : ""}"><td><a data-go="industries?id=${i.id}" href="#">${esc(i.name)}</a></td><td>${s ? "$" + f(s.at(-1)[1] / 1000, 1) + "bn" : "—"}</td><td>${s ? f((yoy(s) ?? 0) * 100, 1) + "%" : "—"}</td><td class="muted">${s ? s.at(-1)[0].slice(0, 7) : i.template === "aviation" ? "see SIMBA AIR" : ""}</td><td>${companiesIn(i.id).length}</td></tr>`; }).join("")}</tbody></table></div>
    ${src(d ? "BETA dummy series" : "US Census Bureau Monthly Retail Trade (seasonally adjusted, $ millions) via FRED")}</section>
    <section class="card"><header><h2>${esc(sel.name)}</h2><span class="muted">NAICS ${sel.naics}</span></header>
      ${sel.template === "aviation" ? `<div class="actions"><span class="lab">SIMBA AIR:</span><a href="/terminal/air">Aviation overview</a><a href="/terminal/air/supply-chain">Supply chain</a><a href="/terminal/air/payments">Payment opportunities</a></div>` : ""}
      ${sel.fred && F.series[sel.fred] ? `<div id="ch"></div>` : ""}
      <div class="grid2"><div><h3>Companies</h3>${companiesIn(sel.id).map((c) => `<div><a data-go="merchant?co=${c.id}" href="#">${esc(c.name)}</a> <span class="muted">${c.ticker || ""}</span></div>`).join("") || "<p class='muted'>None yet.</p>"}</div>
      <div><h3>Payment model assumptions (${sel.template || "none"})</h3>${sel.template ? `<table class="t"><tbody>${Object.values(DEFAULTS[sel.template]).map((x) => `<tr><td style="text-align:left;white-space:normal">${esc(x.label)} ${kindTag("hypothetical")}</td><td>${x.v}</td></tr>`).join("")}</tbody></table>` : "<p class='muted'>No template — provider-side industry.</p>"}</div></div>
      ${note("Default assumptions are illustrative starting points, not sourced statistics; replace them with research (e.g. Federal Reserve Payments Study, company disclosures) before use.")}</section>`;
  if (sel.fred && F.series[sel.fred]) lineChart($("#ch", root), [{ name: F.series[sel.fred].label, data: F.series[sel.fred].data.map((x) => [x[0], x[1] / 1000]) }], { yfmt: (v) => "$" + f(v, 0) + "bn", h: 200 });
}
