// @ts-check
/* LIQ — Treasury cash (TGA), Fed overnight reverse repo, bank reserves, Fed Treasury holdings, and policy/funding rates. */
import { esc, f, lineChart, cls } from "/eqd/ui.js";
import { api, fred, last, at, back, from, spread, usd, bp, asof, unavailable, periodSeg, perDays, COLORS } from "./data.js";

export async function mount(root, q) {
  let per = q.get("p") || "3Y";
  root.innerHTML = `<section class="card"><header><h2>Liquidity: TGA, RRP &amp; Fed</h2><div class="row" style="margin:0">${periodSeg(per)}</div></header><div class="tiles" id="tl"><p class="muted">Loading…</p></div></section>
    <div class="grid2"><section class="card"><header><h2>Treasury General Account</h2><span id="as1"></span></header><div id="c1"></div><p class="src">Daily: Daily Treasury Statement (closing balance). Weekly: Federal Reserve H.4.1 via FRED WTREGEN (Wednesday level). A rising TGA drains bank reserves, all else equal.</p></section>
    <section class="card"><header><h2>Reserves &amp; overnight RRP</h2></header><div id="c2"></div><p class="src">FRED WRESBAL (weekly, H.4.1) and RRPONTSYD (daily, NY Fed operations).</p></section></div>
    <div class="grid2"><section class="card"><header><h2>Fed balance sheet</h2></header><div id="c3"></div><p class="src">FRED WALCL (total assets) and TREAST (Treasury securities held outright), weekly H.4.1.</p></section>
    <section class="card"><header><h2>Policy &amp; funding rates</h2></header><div id="c4"></div><div id="t4"></div></section></div>`;
  const $ = (s) => /** @type {HTMLElement} */ (root.querySelector(s));
  const [tg, fr] = await Promise.allSettled([api("tga"), fred(["WTREGEN", "RRPONTSYD", "WRESBAL", "TREAST", "WALCL", "DFF", "SOFR", "IORB"])]);
  const S = fr.status === "fulfilled" ? fr.value.s : {}, E = fr.status === "fulfilled" ? fr.value.errors : {}, T = tg.status === "fulfilled" ? tg.value.rows : [];
  const t = (k, v, sub) => `<div class="tile"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${sub || ""}</div></div>`;
  const lv = (id) => last(S[id]), sofrIorb = spread(S.IORB || [], S.SOFR || []);
  $("#tl").innerHTML = t("TGA (DTS)", T.length ? usd(last(T)[1], 1e6) : "—", T.length ? esc(last(T)[0]) : tg.status === "rejected" ? `<span class="warn">${esc(tg.reason.message)}</span>` : "")
    + t("Overnight RRP", lv("RRPONTSYD") ? usd(lv("RRPONTSYD")[1], 1e9) : "—", esc(lv("RRPONTSYD")?.[0] || E.RRPONTSYD || "")) + t("Reserve balances", lv("WRESBAL") ? usd(lv("WRESBAL")[1], 1e6) : "—", esc(lv("WRESBAL")?.[0] || E.WRESBAL || ""))
    + t("Fed Treasury holdings", lv("TREAST") ? usd(lv("TREAST")[1], 1e6) : "—", esc(lv("TREAST")?.[0] || "")) + t("SOFR − IORB", last(sofrIorb) ? `${f(last(sofrIorb)[1], 0)} bp` : "—", "positive = repo pressure");
  const draw = () => { const st = back(new Date().toISOString().slice(0, 10), perDays(per));
    $("#as1").innerHTML = T.length ? asof(last(T)[0], "DTS") : "";
    lineChart($("#c1"), [{ name: "TGA daily (DTS), $bn", color: COLORS[0], data: from(T, st).map((p) => [p[0], p[1] / 1e3]) }, { name: "TGA weekly (H.4.1), $bn", color: COLORS[3], dash: true, data: from(S.WTREGEN, st).map((p) => [p[0], p[1] / 1e3]) }].filter((s) => s.data.length), { h: 220, y0: 0, yfmt: (v) => `$${v.toFixed(0)}bn` });
    lineChart($("#c2"), [{ name: "Reserves, $tn", color: COLORS[1], data: from(S.WRESBAL, st).map((p) => [p[0], p[1] / 1e6]) }, { name: "ON RRP, $tn", color: COLORS[2], data: from(S.RRPONTSYD, st).map((p) => [p[0], p[1] / 1e3]) }].filter((s) => s.data.length), { h: 220, y0: 0, yfmt: (v) => `$${v.toFixed(1)}tn` });
    lineChart($("#c3"), [{ name: "Total assets, $tn", color: COLORS[0], data: from(S.WALCL, st).map((p) => [p[0], p[1] / 1e6]) }, { name: "Treasuries held, $tn", color: COLORS[1], data: from(S.TREAST, st).map((p) => [p[0], p[1] / 1e6]) }].filter((s) => s.data.length), { h: 220, y0: 0, yfmt: (v) => `$${v.toFixed(1)}tn` });
    lineChart($("#c4"), [{ name: "Effective fed funds", color: COLORS[0], data: from(S.DFF, st) }, { name: "SOFR", color: COLORS[1], data: from(S.SOFR, st) }, { name: "IORB", color: COLORS[3], dash: true, data: from(S.IORB, st) }].filter((s) => s.data.length), { h: 220, yfmt: (v) => `${v.toFixed(2)}%` });
    const sp = from(sofrIorb, st); $("#t4").innerHTML = sp.length ? `<p class="note">SOFR − IORB over the period: min ${f(Math.min(...sp.map((p) => p[1])), 0)} bp, max ${f(Math.max(...sp.map((p) => p[1])), 0)} bp, latest ${f(last(sp)[1], 0)} bp (${esc(last(sp)[0])}). Repo trading above IORB is a common sign that reserves are becoming less ample.</p><p class="src">FRED DFF, SOFR (NY Fed), IORB (Federal Reserve Board).</p>` : "";
  };
  if (fr.status === "rejected") $("#c2").innerHTML = unavailable("FRED liquidity series", fr.reason.message);
  root.querySelector(".seg")?.addEventListener("click", (e) => { const b = /** @type {HTMLElement} */ (e.target).closest("button[data-per]"); if (!b) return; per = b.dataset.per || "3Y"; root.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); draw(); });
  draw();
}
