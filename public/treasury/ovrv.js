// @ts-check
/* OVRV — Treasury market overview: curve today vs 1W / 1M / 1Y ago, key rates and spreads, debt, TGA, next auctions. */
import { esc, f, cls } from "/eqd/ui.js";
import { fred, api, CURVE, CURVE_IDS, last, at, back, curveAt, bp, usd, asof, unavailable, curveChart, COLORS } from "./data.js";

export async function mount(root, q, go) {
  root.innerHTML = `<section class="card"><header><h2>US Treasury Market</h2><span id="as"></span></header><div class="tiles" id="tl"><p class="muted">Loading FRED…</p></div></section>
    <div class="grid2"><section class="card"><header><h2>Yield curve</h2></header><div id="ch"></div><p class="src">Treasury constant-maturity yields (H.15, via FRED), percent. Comparison dates are the latest observation on or before each date.</p></section>
    <section class="card"><header><h2>Changes by tenor</h2></header><div class="tscroll" id="tb"></div></section></div>
    <div class="grid2"><section class="card"><header><h2>Next auctions</h2><a href="/terminal/treasury/auctions" data-go="auctions">All auctions →</a></header><div id="up"><p class="muted">Loading TreasuryDirect…</p></div></section>
    <section class="card"><header><h2>Debt &amp; cash</h2></header><div id="dc"><p class="muted">Loading Fiscal Data…</p></div></section></div>`;
  const $ = (s) => /** @type {HTMLElement} */ (root.querySelector(s));
  try {
    const { s, errors } = await fred([...CURVE_IDS, "DFF", "SOFR", "DFII10", "T10YIE"]), d0 = last(s.DGS10)?.[0];
    if (!d0) throw new Error(Object.values(errors).join("; ") || "no data");
    const val = (id, iso = d0) => at(s[id], iso)?.[1] ?? null, prev = (id) => { const d = s[id]; return d?.length > 1 ? d[d.length - 2][1] : null; };
    const tile = (k, v, d, unit = "%", dp = 2, sub = "") => `<div class="tile"><div class="k">${k}</div><div class="v">${v == null ? "—" : f(v, dp, unit)}</div><div class="s ${cls(d)}">${d == null ? sub : `${bp(d, 1)} 1d`}</div></div>`;
    const sp = (a, b) => (val(a) != null && val(b) != null ? (val(b) - val(a)) * 100 : null), spPrev = (a, b) => (prev(a) != null && prev(b) != null ? (prev(b) - prev(a)) * 100 : null);
    const ch = (id) => (val(id) != null && prev(id) != null ? (val(id) - prev(id)) * 100 : null);
    $("#as").innerHTML = asof(d0, "FRED / U.S. Treasury H.15", "https://fred.stlouisfed.org/series/DGS10");
    $("#tl").innerHTML = tile("2Y", val("DGS2"), ch("DGS2")) + tile("10Y", val("DGS10"), ch("DGS10")) + tile("30Y", val("DGS30"), ch("DGS30"))
      + [["2s10s", "DGS2", "DGS10"], ["3m10y", "DGS3MO", "DGS10"], ["5s30s", "DGS5", "DGS30"]].map(([k, a, b]) => { const v = sp(a, b), p = spPrev(a, b); return `<div class="tile"><div class="k">${k}</div><div class="v">${v == null ? "—" : f(v, 0)} bp</div><div class="s ${cls(v != null && p != null ? v - p : null)}">${v != null && p != null ? `${bp(v - p, 1)} 1d` : ""}</div></div>`; }).join("")
      + tile("10Y real (TIPS)", val("DFII10"), ch("DFII10")) + tile("10Y breakeven", val("T10YIE"), ch("T10YIE")) + tile("Fed funds (effective)", last(s.DFF)?.[1], null, "%", 2, `as of ${last(s.DFF)?.[0] || "—"}`) + tile("SOFR", last(s.SOFR)?.[1], null, "%", 2, `as of ${last(s.SOFR)?.[0] || "—"}`);
    const snaps = [["Latest", d0], ["1W ago", back(d0, 7)], ["1M ago", back(d0, 30)], ["1Y ago", back(d0, 365)]];
    curveChart($("#ch"), snaps.map(([n, iso], i) => ({ name: `${n} (${at(s.DGS10, iso)?.[0] || iso})`, color: COLORS[i === 3 ? 3 : i], dash: i > 0, w: i ? 1.5 : 2.4, pts: curveAt(s, iso) })));
    $("#tb").innerHTML = `<table class="t"><tr><th class="l">Tenor</th><th>Yield %</th><th>1D</th><th>1W</th><th>1M</th><th>1Y</th><th class="l">Series</th></tr>${CURVE.map(([lab, id]) => { const v = val(id), d = (iso) => { const p = at(s[id], iso)?.[1]; return v != null && p != null ? (v - p) * 100 : null; }; const c = (x) => `<td class="${cls(x)}">${bp(x)}</td>`; return `<tr><td class="l"><b>${lab}</b></td><td>${f(v, 2)}</td>${c(ch(id))}${c(d(back(d0, 7)))}${c(d(back(d0, 30)))}${c(d(back(d0, 365)))}<td class="l"><a href="https://fred.stlouisfed.org/series/${id}" target="_blank" rel="noopener noreferrer">${id}</a></td></tr>`; }).join("")}</table>${Object.keys(errors).length ? `<p class="note warn">Some series failed: ${esc(Object.keys(errors).join(", "))}</p>` : ""}`;
  } catch (e) { $("#tl").innerHTML = unavailable("FRED Treasury yields", /** @type {any} */ (e).message); }
  api("upcoming").then((j) => { const R = j.rows.slice(0, 10); $("#up").innerHTML = R.length ? `<table class="t"><tr><th class="l">Auction</th><th class="l">Security</th><th>Offering</th><th class="l">Issue</th><th class="l">CUSIP</th></tr>${R.map((r) => `<tr><td class="l">${esc(r[0])}</td><td class="l">${esc(r[4])} ${esc(r[3])}${r[6] ? " <span class=\"chip\">reopening</span>" : ""}</td><td>${usd(r[7])}</td><td class="l">${esc(r[1])}</td><td class="l">${esc(r[5])}</td></tr>`).join("")}</table><p class="src">Source: ${esc(j.source)} — <a href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">treasurydirect.gov</a></p>` : `<p class="muted">No announced auctions returned.</p>`; }).catch((e) => { $("#up").innerHTML = unavailable("TreasuryDirect announcements", e.message); });
  Promise.allSettled([api("debt"), api("tga")]).then(([d, t]) => {
    let h = "<dl class=\"kv\">";
    if (d.status === "fulfilled" && d.value.rows.length) { const r = last(d.value.rows), y = at(d.value.rows, back(r[0], 365)); h += `<dt>Total public debt outstanding</dt><dd><b>${usd(r[3])}</b></dd><dt>Held by the public</dt><dd>${usd(r[1])}</dd><dt>Intragovernmental</dt><dd>${usd(r[2])}</dd><dt>Change over 1 year</dt><dd>${y ? usd(r[3] - y[3]) : "—"}</dd><dt>As of</dt><dd>${esc(r[0])} · Debt to the Penny</dd>`; } else h += `<dt>Debt to the Penny</dt><dd class="warn">unavailable${d.status === "rejected" ? `: ${esc(d.reason.message)}` : ""}</dd>`;
    if (t.status === "fulfilled" && t.value.rows.length) { const r = last(t.value.rows); h += `<dt>Treasury General Account</dt><dd><b>${usd(r[1], 1e6)}</b></dd><dt>As of</dt><dd>${esc(r[0])} · Daily Treasury Statement</dd>`; } else h += `<dt>Treasury General Account</dt><dd class="warn">unavailable${t.status === "rejected" ? `: ${esc(t.reason.message)}` : ""}</dd>`;
    $("#dc").innerHTML = h + `</dl><p class="src">Source: U.S. Treasury, Fiscal Data. <a href="/terminal/treasury/debt" data-go="debt">Debt &amp; fiscal →</a> · <a href="/terminal/treasury/liquidity" data-go="liquidity">Liquidity →</a></p>`; });
}
