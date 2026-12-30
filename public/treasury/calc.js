// @ts-check
/* CALC — fixed-coupon bond calculator: price ↔ yield, duration, convexity, DV01, scenario P&L. Your inputs; optional
 * pre-fill from the latest FRED constant-maturity yield. Simplified conventions (no accrued interest, semi-annual). */
import { esc, f } from "/eqd/ui.js";
import { fred, CURVE, CURVE_IDS, last, interp } from "./data.js";
import { price, yieldFromPrice, risk, approxDelta } from "./bondmath.js";

export async function mount(root) {
  root.innerHTML = `<section class="card"><header><h2>Bond Calculator</h2><span class="badge">Calculated from your inputs</span></header>
    <div class="form"><label>Coupon % (annual)<input id="c" type="number" step="0.125" value="4.25"></label><label>Years to maturity<input id="n" type="number" step="0.5" value="10" min="0.5" max="50"></label><label>Solve from<select id="m"><option value="y">Yield</option><option value="p">Price</option></select></label><label id="ly">Yield %<input id="y" type="number" step="0.01" value="4.50"></label><label id="lp" hidden>Clean price<input id="p" type="number" step="0.01" value="98.00"></label><label>Face amount ($mm)<input id="q" type="number" step="1" value="10"></label></div>
    <div class="row"><button id="fill">Use latest Treasury yield for this maturity</button><span class="muted" id="fs"></span></div><div class="grid2"><div id="out"></div><div id="scn"></div></div>
    <p class="note">Semi-annual coupons, settlement on a coupon date (no accrued interest or day-count adjustment), yield as semi-annual bond-equivalent. Good for intuition and interview-style checks; use a pricing system for exact Treasury settlement prices.</p></section>`;
  const $ = (s) => /** @type {HTMLInputElement} */ (root.querySelector(s));
  const calc = () => {
    const c = +$("#c").value, n = +$("#n").value, face = +$("#q").value * 1e6, mode = $("#m").value; root.querySelector("#ly").hidden = mode !== "y"; root.querySelector("#lp").hidden = mode !== "p";
    if (!(n > 0)) return; const y = mode === "y" ? +$("#y").value : yieldFromPrice(c, +$("#p").value, n), r = risk(c, y, n);
    root.querySelector("#out").innerHTML = `<dl class="kv"><dt>Price (per 100)</dt><dd><b>${f(r.price, 4)}</b></dd><dt>Yield</dt><dd><b>${f(y, 4)}%</b></dd><dt>Macaulay duration</dt><dd>${f(r.macaulay, 3)} yrs</dd><dt>Modified duration</dt><dd>${f(r.modified, 3)}</dd><dt>Convexity</dt><dd>${f(r.convexity, 2)}</dd><dt>DV01 per 100 face</dt><dd>${f(r.dv01, 4)}</dd><dt>DV01 on $${f(face / 1e6, 0)}mm</dt><dd><b>$${f((r.dv01 * face) / 100, 0)}</b> per bp</dd><dt>Market value</dt><dd>$${f((r.price * face) / 100, 0)}</dd></dl>`;
    root.querySelector("#scn").innerHTML = `<table class="t"><tr><th>Yield move</th><th>New price</th><th>Exact P&amp;L</th><th>Duration + convexity</th></tr>${[-100, -50, -25, 25, 50, 100].map((d) => { const p1 = price(c, y + d / 100, n), ex = ((p1 - r.price) * face) / 100, ap = (approxDelta(r, d) * face) / 100; return `<tr><td>${d > 0 ? "+" : ""}${d} bp</td><td>${f(p1, 3)}</td><td class="${ex >= 0 ? "up" : "dn"}">$${f(ex, 0)}</td><td>$${f(ap, 0)}</td></tr>`; }).join("")}</table>`;
  };
  root.querySelector(".form")?.addEventListener("input", calc); calc();
  $("#fill").onclick = async () => { const fs = root.querySelector("#fs"); fs.textContent = "Loading FRED…"; try { const { s } = await fred(CURVE_IDS); const curve = CURVE.map(([, id, t]) => [t, last(s[id])?.[1] ?? NaN]), y = interp(curve, +$("#n").value), d = last(s.DGS10)?.[0]; if (y == null) throw new Error("no data"); $("#m").value = "y"; $("#y").value = y.toFixed(3); fs.innerHTML = `Interpolated constant-maturity yield ${f(y, 3)}% (FRED H.15, ${esc(d)}). Constant-maturity yields are par-curve estimates, not a specific CUSIP.`; calc(); } catch (e) { fs.textContent = `FRED unavailable: ${/** @type {any} */ (e).message}`; } };
}
