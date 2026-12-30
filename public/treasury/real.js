// @ts-check
/* REAL — TIPS real yields, breakeven inflation, 5y5y forward, and the 10Y nominal = real + breakeven decomposition. */
import { esc, f, lineChart, cls } from "/eqd/ui.js";
import { fred, last, at, back, from, bp, asof, unavailable, periodSeg, perDays, COLORS } from "./data.js";

export async function mount(root, q) {
  let per = q.get("p") || "3Y";
  root.innerHTML = `<section class="card"><header><h2>Real Yields &amp; Inflation Expectations</h2><div class="row" style="margin:0">${periodSeg(per)}<span id="as"></span></div></header><div class="tiles" id="tl"><p class="muted">Loading FRED…</p></div></section>
    <div class="grid2"><section class="card"><header><h2>TIPS real yields</h2></header><div id="c1"></div></section><section class="card"><header><h2>Breakeven inflation</h2></header><div id="c2"></div></section></div>
    <section class="card"><header><h2>10Y nominal = real + breakeven</h2></header><div id="c3"></div><p class="note">The 10-year breakeven (nominal minus TIPS yield) is market-implied inflation compensation; it also contains inflation risk and TIPS liquidity premia, so it is not a pure forecast.</p><p class="src">Source: FRED — DGS10, DFII10, DFII5, DFII30, T5YIE, T10YIE, T5YIFR (Federal Reserve H.15 and St. Louis Fed calculations).</p></section>`;
  const $ = (s) => /** @type {HTMLElement} */ (root.querySelector(s));
  let S; try { const r = await fred(["DGS10", "DFII5", "DFII10", "DFII30", "T5YIE", "T10YIE", "T5YIFR"]); S = r.s; if (!last(S.DFII10)) throw new Error(Object.values(r.errors).join("; ") || "no data"); } catch (e) { $("#tl").innerHTML = unavailable("FRED real-yield series", /** @type {any} */ (e).message); return; }
  const d0 = last(S.DFII10)[0]; $("#as").innerHTML = asof(d0, "FRED");
  $("#tl").innerHTML = [["5Y real", "DFII5"], ["10Y real", "DFII10"], ["30Y real", "DFII30"], ["5Y breakeven", "T5YIE"], ["10Y breakeven", "T10YIE"], ["5y5y forward", "T5YIFR"]].map(([k, id]) => { const v = last(S[id])?.[1], m = at(S[id], back(last(S[id])?.[0] || d0, 30))?.[1], d = v != null && m != null ? (v - m) * 100 : null; return `<div class="tile"><div class="k">${k}</div><div class="v">${f(v, 2, "%")}</div><div class="s ${cls(d)}">${bp(d)} 1M · ${esc(last(S[id])?.[0] || "")}</div></div>`; }).join("");
  const draw = () => { const st = back(d0, perDays(per));
    lineChart($("#c1"), [["5Y", "DFII5"], ["10Y", "DFII10"], ["30Y", "DFII30"]].map(([n, id], i) => ({ name: n, color: COLORS[i], data: from(S[id], st) })), { h: 220, ref: [0], yfmt: (v) => `${v.toFixed(2)}%` });
    lineChart($("#c2"), [["5Y", "T5YIE"], ["10Y", "T10YIE"], ["5y5y fwd", "T5YIFR"]].map(([n, id], i) => ({ name: n, color: COLORS[i], data: from(S[id], st) })), { h: 220, ref: [2], yfmt: (v) => `${v.toFixed(2)}%` });
    lineChart($("#c3"), [{ name: "10Y nominal", color: COLORS[0], data: from(S.DGS10, st), w: 2 }, { name: "10Y real (TIPS)", color: COLORS[1], data: from(S.DFII10, st) }, { name: "10Y breakeven", color: COLORS[2], data: from(S.T10YIE, st) }], { h: 240, ref: [0], yfmt: (v) => `${v.toFixed(2)}%` }); };
  root.querySelector(".seg")?.addEventListener("click", (e) => { const b = /** @type {HTMLElement} */ (e.target).closest("button[data-per]"); if (!b) return; per = b.dataset.per || "3Y"; root.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); draw(); });
  draw();
}
