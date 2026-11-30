// @ts-check
/* Pricing Lab — indicative fair terms for equity-linked notes (autocallable, reverse convertible, capital-protected
 * participation), with sensitivities, a terms trade-off grid, client-outcome scenarios and the payoff at maturity.
 * Monte Carlo under the model stated in mc.js. Indicative model values — not quotes, offers or advice. */
import { outcomesAt, sensitivities, solveNote } from "./mc.js";
import { $, S, badge, esc, f, lineChart, note, store } from "./ui.js";

const D0 = { type: "autocall", phoenix: true, memory: true, n: 1, names: ["SPX", "NDX", "RTY"], vols: [18, 22, 24], qs: [1.4, 0.8, 1.2], rho: 70, tenorY: 3, freqM: 3, ac: 100, step: 0, cb: 70, ki: 60, nc: 1, prot: 100, cap: "", r: 4, fund: 60, margin: 1.5, paths: 20000, volFrom: "manual" };
const pc = (x) => Number(x) / 100;
export function specFrom(P) {
  if (P.type === "cpn") return { type: "cpn", tenorY: +P.tenorY, freqM: 12 * +P.tenorY, protection: pc(P.prot), cap: P.cap === "" ? null : pc(P.cap) };
  if (P.type === "rc") return { type: "rc", tenorY: +P.tenorY, freqM: +P.freqM, kiBarrier: P.ki === "" ? null : pc(P.ki) };
  return { type: "autocall", tenorY: +P.tenorY, freqM: +P.freqM, acBarrier: pc(P.ac), stepDown: pc(P.step), cpnBarrier: P.phoenix ? pc(P.cb) : null, memory: !!P.memory, kiBarrier: pc(P.ki), nonCallPeriods: +P.nc };
}
export const mktFrom = (P) => ({ assets: Array.from({ length: +P.n }, (_, i) => ({ vol: pc(P.vols[i]), q: pc(P.qs[i]) })), rho: +P.n > 1 ? pc(P.rho) : 0, r: pc(P.r), fund: Number(P.fund) / 10000 });
const DESC = { autocall: "Autocallable note — redeems early at par plus coupon when the worst underlying is at or above the autocall level on an observation date; at maturity, capital is at risk below the knock-in barrier.", rc: "Reverse convertible — fixed coupon every period; at maturity, redemption follows the worst underlying below the barrier (or below 100% without a barrier).", cpn: "Capital-protected participation note — returns the protected amount at maturity plus participation in the worst underlying's rise (optionally capped). Protection depends on the issuer's credit." };

export async function mount(root) {
  const P = { ...D0, ...(store("simba.eqd.pricing") || {}) };
  let MK = null; try { MK = await (await import("./monitor.js")).snapshot(); } catch {}
  /** Market inputs from FRED: index implied vols (VIX3M / VXN / RVX) as flat vols, Treasury yield matched to tenor. */
  const fillMarket = () => { if (!MK) return; const v = [MK.v3m ?? MK.vix, MK.vxn, MK.rvx]; P.names = ["SPX", "NDX", "RTY"]; P.vols = v.map((x, i) => (x != null ? +x.toFixed(1) : P.vols[i])); const r = +P.tenorY >= 1.5 ? MK.r2 ?? MK.r1 : MK.r1 ?? MK.r3m; if (r != null) P.r = +r.toFixed(2); P.volFrom = `market: VIX3M ${f(MK.v3m, 2)}, VXN ${f(MK.vxn, 2)}, RVX ${f(MK.rvx, 2)}, UST ${f(P.r, 2)}% (FRED, ${MK.asOf})`; };
  if (store("simba.eqd.pricing") == null) fillMarket();
  const inp = (k, l, o = {}) => `<label>${l}<input data-k="${k}" type="${o.type || "number"}" step="${o.step || "any"}" value="${esc(P[k])}" ${o.ph ? `placeholder="${o.ph}"` : ""}></label>`;
  function form() {
    const ac = P.type === "autocall", rc = P.type === "rc", cp = P.type === "cpn";
    return `<div class="row"><span class="seg" role="group" aria-label="Product">${[["autocall", "Autocallable"], ["rc", "Reverse convertible"], ["cpn", "Capital-protected"]].map(([k, l]) => `<button data-type="${k}" aria-pressed="${P.type === k}">${l}</button>`).join("")}</span>
      <label class="muted">Underlyings <select data-k="n">${[1, 2, 3].map((n) => `<option ${+P.n === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>${+P.n > 1 ? `<span class="muted">worst-of</span>` : ""}</div>
      <p class="note">${DESC[P.type]}</p>
      <h3>Underlyings</h3><div class="tscroll"><table class="t"><thead><tr><th>Name</th><th>Vol (%)</th><th>Carry q (%)</th></tr></thead><tbody>${Array.from({ length: +P.n }, (_, i) => `<tr><td><input data-a="names" data-i="${i}" value="${esc(P.names[i] || "")}" style="width:110px"></td><td><input data-a="vols" data-i="${i}" type="number" step="0.1" value="${P.vols[i]}" style="width:80px"></td><td><input data-a="qs" data-i="${i}" type="number" step="0.1" value="${P.qs[i]}" style="width:80px"></td></tr>`).join("")}</tbody></table></div>
      ${S.surface && +P.n === 1 ? `<div class="row"><button data-vol="atm">Use ${esc(S.chainName)} surface: ATM vol at tenor</button><button data-vol="ki">…vol at the barrier strike</button><span class="muted">${esc(P.volFrom)}</span></div>` : `${MK ? `<div class="row"><button data-mkt="1">Fill from market data (FRED ${esc(MK.asOf)})</button><span class="muted">${esc(P.volFrom)}</span></div>` : ""}<p class="note">${+P.n === 1 ? "Load a chain in Vol Surface & Skew to fill the vol from your surface." : "Vols are flat per underlying; skew is not modelled across names."} Index implied vols (VIX3M, VXN, RVX) are 30-day / 3-month measures used as a proxy for the note tenor. Carry = dividend yield + borrow (take it from the surface's implied carry if loaded).</p>`}
      <div class="form">
        ${inp("tenorY", "Tenor (years)", { step: "0.25" })}${!cp ? `<label>Observation<select data-k="freqM">${[[1, "Monthly"], [3, "Quarterly"], [6, "Semi-annual"], [12, "Annual"]].map(([v, l]) => `<option value="${v}" ${+P.freqM === v ? "selected" : ""}>${l}</option>`).join("")}</select></label>` : ""}
        ${ac ? inp("ac", "Autocall level (%)") + inp("step", "Step-down / obs (%)") + inp("nc", "Non-call periods", { step: "1" }) + `<label>Coupon type<select data-k="phoenix"><option value="1" ${P.phoenix ? "selected" : ""}>Conditional (Phoenix)</option><option value="" ${!P.phoenix ? "selected" : ""}>Paid on call (snowball)</option></select></label>` + (P.phoenix ? inp("cb", "Coupon barrier (%)") + `<label>Memory<select data-k="memory"><option value="1" ${P.memory ? "selected" : ""}>Yes</option><option value="" ${!P.memory ? "selected" : ""}>No</option></select></label>` : "") : ""}
        ${ac || rc ? inp("ki", rc ? "Barrier (%, blank = none)" : "Knock-in barrier (%)", { ph: rc ? "none" : "" }) : ""}
        ${cp ? inp("prot", "Protection (%)") + inp("cap", "Cap (%, blank = none)", { ph: "none" }) : ""}
        ${+P.n > 1 ? inp("rho", "Correlation (%)") : ""}${inp("r", "Rate (% cc)", { step: "0.01" })}${inp("fund", "Issuer funding spread (bp)", { step: "1" })}${inp("margin", "Fees / margin (% of notional)", { step: "0.1" })}
        <label>Paths<select data-k="paths">${[5000, 20000, 50000].map((v) => `<option ${+P.paths === v ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      </div><div class="row"><button class="pri" id="price">Price</button><span class="muted" id="busy"></span></div>`;
  }
  root.innerHTML = `<section class="card"><header><h2>Pricing Lab</h2><span>${badge("model · indicative", "sim")}</span></header><div id="frm">${form()}</div><div id="res"></div>
    ${note("Model: correlated GBM, flat vol per underlying, constant carry and rates; cash flows discounted at rate + issuer funding spread; barriers observed on observation dates only (daily knock-in monitoring would lower the fair coupon). The solved coupon makes the note's model value equal 100% − fees. Not a quote.")}</section>`;
  const frm = $("#frm", root), save = () => store("simba.eqd.pricing", P);
  frm.addEventListener("change", (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target), k = t.getAttribute("data-k"), a = t.getAttribute("data-a");
    if (a) { P[a] = [...P[a]]; P[a][+(t.getAttribute("data-i") || 0)] = a === "names" ? t.value : +t.value; if (a === "vols") P.volFrom = "manual"; }
    else if (k) { P[k] = k === "phoenix" || k === "memory" ? !!t.value : t.value; if (k === "n" || k === "phoenix") frm.innerHTML = form(); }
    save();
  });
  frm.addEventListener("click", (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest("button"); if (!b) return;
    if (b.dataset.type) { P.type = b.dataset.type; frm.innerHTML = form(); save(); }
    if (b.dataset.vol) import("./surface.js").then((m) => { const days = Math.round(+P.tenorY * 365), mny = b.dataset.vol === "ki" ? pc(P.ki || 100) : 1, v = m.surfaceVol(S.surface, days, mny); if (v != null) { P.vols = [+(v * 100).toFixed(2), ...P.vols.slice(1)]; P.names = [S.chainName, ...P.names.slice(1)]; const e0 = S.surface.reduce((a, x) => (Math.abs(x.days - days) < Math.abs(a.days - days) ? x : a)); P.qs = [+(e0.carry * 100).toFixed(2), ...P.qs.slice(1)]; P.volFrom = `${b.dataset.vol === "ki" ? `vol at ${P.ki}% strike` : "ATM vol"} ${f(v * 100, 2)} and carry ${f(e0.carry * 100, 2)}% from ${S.chainName} (${e0.exp})`; frm.innerHTML = form(); save(); } });
    if (b.dataset.mkt) { fillMarket(); frm.innerHTML = form(); save(); run(); }
    if (b.id === "price") run();
  });
  setTimeout(run, 30); // price on open with the current inputs
  function run() {
    $("#busy", root).textContent = "Simulating…";
    setTimeout(() => {
      try { render(); } catch (err) { $("#res", root).innerHTML = `<p class="warn">${esc(String(/** @type {any} */ (err).message || err))}</p>`; }
      $("#busy", root).textContent = "";
    }, 20);
  }
  function render() {
    const spec = specFrom(P), m = mktFrom(P), margin = pc(P.margin), N = +P.paths, res = solveNote(spec, m, margin, N), x = res.x, cpn = spec.type === "cpn";
    const sens = sensitivities(spec, m, x, Math.min(N, 20000)), bp = (v) => (v == null ? "—" : f(v * 10000, 1));
    const out = outcomesAt(res, x), names = P.names.slice(0, +P.n).join(" / ");
    const scen = [["Up (+8% p.a.)", 0.08, 0], ["Flat (0%)", 0, 0], ["Down (−10% p.a.)", -0.1, 0], ["Stressed (−20% p.a., vol +10)", -0.2, 0.1]].map(([l, mu, dv]) => { const r = solveNote(spec, { ...m, drift: /** @type {number} */ (mu), assets: m.assets.map((a) => ({ ...a, vol: a.vol + /** @type {number} */ (dv) })) }, margin, Math.min(N, 10000), 11); return [l, outcomesAt(r, x)]; });
    // trade-off grid
    const grid = spec.type === "cpn" ? { rows: [0.9, 0.95, 1], cols: [null, 1.2, 1.3, 1.5], rl: "Protection", cl: "Cap", mk: (rw, cl) => ({ ...spec, protection: rw, cap: cl }) }
      : spec.type === "rc" ? { rows: [null, 0.8, 0.7, 0.6, 0.5], cols: [1, 2, 3], rl: "Barrier", cl: "Tenor (y)", mk: (rw, cl) => ({ ...spec, kiBarrier: rw, tenorY: cl }) }
      : { rows: [0.7, 0.65, 0.6, 0.55, 0.5], cols: [0.9, 0.95, 1, 1.05], rl: "Knock-in", cl: "Autocall level", mk: (rw, cl) => ({ ...spec, kiBarrier: rw, cpnBarrier: spec.cpnBarrier != null ? Math.min(spec.cpnBarrier, cl) : null, acBarrier: cl }) };
    const gv = grid.rows.map((rw) => grid.cols.map((cl) => solveNote(grid.mk(rw, cl), m, margin, 6000, 3).x));
    const lab = (v, isCol) => (v == null ? "none" : grid.cl === "Tenor (y)" && isCol ? `${v}y` : `${f(v * 100, 0)}%`);
    S.lastPrice = { P: { ...P }, x, names, at: new Date().toISOString() };
    $("#res", root).innerHTML = `<h3>Result — ${esc(names)}</h3>
      <div class="tiles">
        <div class="tile"><div class="k">${cpn ? "Fair participation" : "Fair coupon p.a."}</div><div class="v">${Number.isFinite(x) ? f(x * 100, 2) + "%" : "n/a"}</div><div class="s">model value = ${f((1 - margin) * 100, 2)}% (fees ${f(margin * 100, 2)}%)</div></div>
        ${!cpn ? `<div class="tile"><div class="k">Expected life</div><div class="v">${f(res.expLife, 2)}y</div><div class="s">early redemption ${f(out.pEarly * 100, 0)}%</div></div>` : ""}
        <div class="tile"><div class="k">P(capital loss)</div><div class="v">${f(res.pLoss * 100, 1)}%</div><div class="s">avg loss if loss ${f(res.lossGivenLoss * 100, 1)}%</div></div>
        <div class="tile"><div class="k">Coupon-free value</div><div class="v">${f(res.A * 100, 2)}%</div><div class="s">PV of redemption leg; each 1% p.a. of ${cpn ? "participation" : "coupon"} adds ${f(res.B, 3)}%</div></div>
      </div>
      ${!Number.isFinite(x) || x < 0 ? `<p class="warn">No positive ${cpn ? "participation" : "coupon"} reaches the target value with these inputs — lower the fees or protection, or raise the funding spread or risk taken.</p>` : ""}
      <div class="grid2"><div><h3>Sensitivities (bp of notional, at the solved terms)</h3><table class="t"><tbody>
        <tr><td>Delta — all spots +1%</td><td>${bp(sens.delta1pct)}</td></tr><tr><td>Gamma — Δ(+1%) + Δ(−1%)</td><td>${bp(sens.gamma1pct)}</td></tr><tr><td>Vega — all vols +1 pt</td><td>${bp(sens.vega1pt)}</td></tr>${sens.corr10 != null ? `<tr><td>Correlation +10 pts</td><td>${bp(sens.corr10)}</td></tr>` : ""}<tr><td>Rate +10 bp</td><td>${bp(sens.rate10bp)}</td></tr><tr><td>Carry (div/borrow) +1%</td><td>${bp(sens.div1pct)}</td></tr></tbody></table>
        <p class="note">Investor's position (long the note). A short-volatility note loses value when vol rises; worst-of notes gain when correlation rises (names move together, fewer bad draws). Bump-and-reprice with the same random paths.</p></div>
        <div><h3>${!cpn ? "Early redemption by date" : "Payoff at maturity"}</h3>${!cpn ? `<div class="tscroll"><table class="t"><thead><tr><th>Obs.</th><th>Time</th><th>P(redeem here)</th><th>Cumulative</th></tr></thead><tbody>${(() => { let c = 0; return res.pCall.map((p, i) => { c += p; return p > 0.0005 || i === res.pCall.length - 1 ? `<tr><td>${i + 1}</td><td>${f(res.times[i], 2)}y</td><td>${f(p * 100, 1)}%</td><td>${f(c * 100, 1)}%</td></tr>` : ""; }).join(""); })()}</tbody></table></div>` : ""}<div id="pay"></div></div></div>
      <h3>Terms trade-off — ${cpn ? "participation" : "coupon p.a."} by ${grid.rl.toLowerCase()} × ${grid.cl.toLowerCase()}</h3><div class="tscroll"><table class="t"><thead><tr><th>${grid.rl} \\ ${grid.cl}</th>${grid.cols.map((c) => `<th>${lab(c, true)}</th>`).join("")}</tr></thead><tbody>${grid.rows.map((rw, i) => `<tr><td>${lab(rw, false)}</td>${gv[i].map((v) => `<td>${Number.isFinite(v) ? f(v * 100, 2) + "%" : "—"}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="note">More protection (a lower barrier) or an easier autocall costs coupon. 6,000 paths per cell — read differences of less than ~0.2% as noise.</p>
      <h3>Investor outcomes under scenarios</h3><div class="tscroll"><table class="t"><thead><tr><th>Scenario (real-world drift)</th><th>Mean return p.a.</th><th>5th pct</th><th>Median</th><th>95th pct</th>${!cpn ? "<th>Early redemption</th><th>Exp. life</th>" : ""}<th>P(loss)</th></tr></thead><tbody>${[["Risk-neutral (pricing)", out], ...scen].map(([l, o]) => `<tr><td>${l}</td><td>${f(o.mean * 100, 2)}%</td><td>${f(o.p5 * 100, 1)}%</td><td>${f(o.p50 * 100, 1)}%</td><td>${f(o.p95 * 100, 1)}%</td>${!cpn ? `<td>${f(o.pEarly * 100, 0)}%</td><td>${f(o.expLife, 2)}y</td>` : ""}<td>${f(o.pLoss * 100, 1)}%</td></tr>`).join("")}</tbody></table></div>
      <p class="note">Simple annualised return = (coupons + redemption − 100%) / life, undiscounted. Scenarios change the drift (and vol in the stressed case) but keep the priced terms. Illustrative, not forecasts.</p>
      <div class="row"><button id="tobook">Add to Book</button><button id="torq">Log as request</button><span class="muted" id="saved"></span></div>`;
    // payoff at maturity (not called): redemption + final coupon vs worst performance
    const per = spec.freqM / 12, pay = Array.from({ length: 81 }, (_, i) => { const w = 0.2 + i * 0.015; let v;
      if (spec.type === "cpn") v = (spec.protection ?? 1) + x * Math.max(0, (spec.cap != null ? Math.min(w, spec.cap) : w) - 1);
      else if (spec.type === "rc") v = (w < (spec.kiBarrier ?? 1) ? w : 1) + x * per;
      else v = (w < /** @type {number} */ (spec.kiBarrier) ? w : 1) + (spec.cpnBarrier != null ? (w >= spec.cpnBarrier ? x * per : 0) : w >= spec.acBarrier ? x * spec.tenorY : 0);
      return [w * 100, v * 100]; });
    lineChart($("#pay", root), [{ name: spec.type === "autocall" ? "Final redemption + last coupon if not called earlier (no memory catch-up)" : "Redemption at maturity incl. final coupon", data: pay }, { name: "Underlying (worst) performance", data: pay.map((p) => [p[0], p[0]]), dash: true, color: "#9AA2AC" }], { xfmt: (v) => f(v, 0) + "%", yfmt: (v) => f(v, 0) + "%", h: 200, xlab: "worst final level" });
    $("#tobook", root).addEventListener("click", () => { const b = store("simba.eqd.book") || { options: [], notes: [] }; (b.notes ||= []).push({ id: Date.now(), name: `${{ autocall: "Autocall", rc: "Reverse conv.", cpn: "Cap. protected" }[spec.type]} on ${names}`, type: spec.type, start: new Date().toISOString().slice(0, 10), tenorY: spec.tenorY, freqM: spec.freqM, kiBarrier: spec.kiBarrier ?? null, acBarrier: spec.acBarrier ?? null, cpnBarrier: spec.cpnBarrier ?? null, x, notional: 1000000, lastPerf: 1, P: { ...P } }); store("simba.eqd.book", b); $("#saved", root).textContent = "Added to Book (this browser)."; });
    $("#torq", root).addEventListener("click", () => { store("simba.eqd.rq.draft", { product: { autocall: "Autocallable", rc: "Reverse convertible", cpn: "Capital-protected note" }[spec.type], underlying: names, tenor: `${spec.tenorY}y`, terms: spec.type === "cpn" ? `Protection ${f((spec.protection ?? 1) * 100, 0)}%, cap ${spec.cap ? f(spec.cap * 100, 0) + "%" : "none"}` : `KI ${spec.kiBarrier != null ? f(spec.kiBarrier * 100, 0) + "%" : "none"}${spec.acBarrier ? `, AC ${f(spec.acBarrier * 100, 0)}%` : ""}${spec.cpnBarrier ? `, CB ${f(spec.cpnBarrier * 100, 0)}%` : ""}, ${spec.freqM}m obs`, quote: `${cpn ? "Participation" : "Coupon"} ${f(x * 100, 2)}% (model, fees ${f(margin * 100, 2)}%)` }); location.href = "/terminal/equity-derivatives/requests"; });
  }
}
