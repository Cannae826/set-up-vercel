// @ts-check
/* CURV — yield history by tenor, curve spreads (2s10s, 3m10y, 5s30s, 2s5s10s fly), percentiles, term premium. */
import { esc, f, lineChart, pctRank, cls } from "/eqd/ui.js";
import { fred, CURVE, CURVE_IDS, last, at, back, from, spread, bp, asof, unavailable, periodSeg, perDays, COLORS } from "./data.js";

export async function mount(root, q) {
  let per = q.get("p") || "3Y", pick = new Set((q.get("t") || "2Y,10Y,30Y").split(","));
  root.innerHTML = `<section class="card"><header><h2>Yield Curve &amp; Spreads</h2><div class="row" style="margin:0">${periodSeg(per)}<span id="as"></span></div></header>
    <div class="chips" id="ten">${CURVE.map(([l]) => `<label class="chip"><input type="checkbox" value="${l}"${pick.has(l) ? " checked" : ""}> ${l}</label>`).join("")}</div><div id="c1" style="margin-top:8px"><p class="muted">Loading FRED…</p></div></section>
    <section class="card"><header><h2>Curve spreads (bp)</h2></header><div id="c2"></div><div class="tscroll" id="st"></div></section>
    <section class="card"><header><h2>10-year term premium</h2><span class="badge">Kim–Wright model estimate (Federal Reserve Board) via FRED THREEFYTP10</span></header><div id="c3"></div><p class="note">Term premium is a model estimate of the extra yield investors require to hold a 10-year bond rather than roll short-term bills. It is not observed in markets; different models (e.g. ACM) give different levels.</p></section>`;
  const $ = (s) => /** @type {HTMLElement} */ (root.querySelector(s));
  let S;
  try { const r = await fred([...CURVE_IDS, "THREEFYTP10"]); S = r.s; if (!last(S.DGS10)) throw new Error(Object.values(r.errors).join("; ") || "no data"); }
  catch (e) { $("#c1").innerHTML = unavailable("FRED Treasury yields", /** @type {any} */ (e).message); return; }
  const d0 = last(S.DGS10)[0]; $("#as").innerHTML = asof(d0, "FRED / H.15");
  const SP = { "2s10s": spread(S.DGS2, S.DGS10), "3m10y": spread(S.DGS3MO, S.DGS10), "5s30s": spread(S.DGS5, S.DGS30), "2s5s10s fly": (() => { const m2 = new Map(S.DGS2.map((p) => [p[0], p[1]])), m10 = new Map(S.DGS10.map((p) => [p[0], p[1]])); return S.DGS5.filter((p) => m2.has(p[0]) && m10.has(p[0])).map((p) => [p[0], +((2 * p[1] - /** @type {number} */ (m2.get(p[0])) - /** @type {number} */ (m10.get(p[0]))) * 100).toFixed(1)]); })() };
  function draw() {
    const start = back(d0, perDays(per)), cs = CURVE.filter(([l]) => pick.has(l));
    lineChart($("#c1"), cs.map(([l, id], i) => ({ name: `${l} (${id})`, color: COLORS[i % COLORS.length], data: from(S[id], start) })), { h: 260, yfmt: (v) => `${v.toFixed(2)}%` });
    lineChart($("#c2"), Object.entries(SP).map(([k, d], i) => ({ name: k, color: COLORS[i], data: from(d, start) })), { h: 240, ref: [0], yfmt: (v) => `${v.toFixed(0)}` });
    $("#st").innerHTML = `<table class="t"><tr><th class="l">Spread</th><th>Now</th><th>1M chg</th><th>Min (${per})</th><th>Max (${per})</th><th>Percentile (${per})</th><th>Days inverted (${per})</th></tr>${Object.entries(SP).map(([k, d]) => { const w = from(d, start), v = last(d)?.[1], m1 = at(d, back(d0, 30))?.[1], vals = w.map((p) => p[1]); return `<tr><td class="l"><b>${k}</b></td><td>${f(v, 0)}</td><td class="${cls(v != null && m1 != null ? v - m1 : null)}">${v != null && m1 != null ? bp(v - m1) : "—"}</td><td>${f(Math.min(...vals), 0)}</td><td>${f(Math.max(...vals), 0)}</td><td>${v != null ? f(100 * /** @type {number} */ (pctRank(vals, v)), 0) + "%" : "—"}</td><td>${k.includes("fly") ? "—" : vals.filter((x) => x < 0).length}</td></tr>`; }).join("")}</table><p class="src">Spreads computed from FRED constant-maturity yields on common dates: 2s10s = 10Y − 2Y; 3m10y = 10Y − 3M (the spread the NY Fed recession model uses); 5s30s = 30Y − 5Y; fly = 2×5Y − 2Y − 10Y (positive = belly cheap).</p>`;
    const tp = S.THREEFYTP10 || []; lineChart($("#c3"), [{ name: "10Y term premium (%)", color: "#7B1FA2", data: from(tp, start) }], { h: 180, ref: [0], yfmt: (v) => `${v.toFixed(2)}%` });
  }
  root.querySelector(".seg")?.addEventListener("click", (e) => { const b = /** @type {HTMLElement} */ (e.target).closest("button[data-per]"); if (!b) return; per = b.dataset.per || "1Y"; root.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); draw(); });
  $("#ten").addEventListener("change", (e) => { const t = /** @type {HTMLInputElement} */ (e.target); t.checked ? pick.add(t.value) : pick.delete(t.value); draw(); });
  draw();
}
