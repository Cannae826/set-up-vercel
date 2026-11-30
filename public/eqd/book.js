// @ts-check
/* Book & Risk — a paper book kept in this browser: listed-style options on one underlying (Black–Scholes Greeks,
 * spot × vol P&L grid, theta decay) and notes added from the Pricing Lab (distance to barriers, next observation,
 * approximate re-mark and spot stresses). Paper positions only; nothing is sent anywhere. */
import { bs } from "./bs.js";
import { pvAt } from "./mc.js";
import { mktFrom, specFrom } from "./pricing.js";
import { $, badge, cls, esc, f, heat, note, sgn, store } from "./ui.js";

const DAY = 86400000;
const EX = { spot: 6000, r: 4, q: 1.3, options: [
  { name: "Long 1m put spread (long leg)", call: false, K: 5700, days: 30, vol: 19, qty: 10, mult: 100 },
  { name: "Long 1m put spread (short leg)", call: false, K: 5400, days: 30, vol: 24, qty: -10, mult: 100 },
  { name: "Short 3m call", call: true, K: 6300, days: 91, vol: 14, qty: -5, mult: 100 },
  { name: "Long 6m straddle (call)", call: true, K: 6000, days: 182, vol: 17, qty: 3, mult: 100 },
  { name: "Long 6m straddle (put)", call: false, K: 6000, days: 182, vol: 17, qty: 3, mult: 100 }] };
/** Aggregate Greeks in currency: delta $ (per 100% move ×1%=1% of it shown), gamma $ per 1% move, vega $ per vol pt, theta $ per day. */
export function bookGreeks(opts, S, r, q, dv = 0, dS = 1, dDays = 0) {
  let pv = 0, d = 0, g = 0, v = 0, t = 0;
  for (const o of opts) { const T = Math.max(0, o.days - dDays) / 365, x = bs(S * dS, o.K, T, r, q, Math.max(0.01, o.vol / 100 + dv), o.call), n = o.qty * o.mult, s = S * dS; pv += x.price * n; d += x.delta * n * s; g += x.gamma * n * s * s * 0.01; v += x.vega * n; t += x.theta * n; }
  return { pv, delta$: d, gamma$1pct: g, vega$: v, theta$: t };
}
export function addMonths(iso, m) { const d = new Date(iso + "T00:00:00Z"), day = d.getUTCDate(); d.setUTCMonth(d.getUTCMonth() + m); if (d.getUTCDate() !== day) d.setUTCDate(0); return d.toISOString().slice(0, 10); }

export async function mount(root) {
  const B = { spot: 100, r: 4, q: 1.5, options: [], notes: [], ...(store("simba.eqd.book") || {}) };
  let MK = null; try { MK = await (await import("./monitor.js")).snapshot(); } catch {}
  const example = () => { if (!MK?.spx) return structuredClone(EX); const S = MK.spx, k = (m) => Math.round((S * m) / 25) * 25, v1 = MK.vix ?? 18, v3 = MK.v3m ?? v1;
    return { spot: +S.toFixed(2), r: +(MK.r3m ?? 4).toFixed(2), q: 1.3, example: `Example positions (not real trades) on the S&P 500 close of ${f(S, 2)} (${MK.asOf}); vols from VIX ${f(v1, 1)} / VIX3M ${f(v3, 1)} with a simple skew.`, options: [
      { name: "Long 1m 95% put", call: false, K: k(0.95), days: 30, vol: +(v1 + 3).toFixed(1), qty: 10, mult: 100 }, { name: "Short 1m 90% put", call: false, K: k(0.9), days: 30, vol: +(v1 + 7).toFixed(1), qty: -10, mult: 100 },
      { name: "Short 3m 105% call", call: true, K: k(1.05), days: 91, vol: +(v3 - 3).toFixed(1), qty: -5, mult: 100 }, { name: "Long 6m ATM call", call: true, K: k(1), days: 182, vol: +v3.toFixed(1), qty: 3, mult: 100 }, { name: "Long 6m ATM put", call: false, K: k(1), days: 182, vol: +v3.toFixed(1), qty: 3, mult: 100 }] }; };
  if (store("simba.eqd.book") == null) Object.assign(B, example());
  const save = () => store("simba.eqd.book", B);
  function render() {
    const r = B.r / 100, q = B.q / 100, G = bookGreeks(B.options, B.spot, r, q), spots = [-0.2, -0.1, -0.05, -0.02, 0, 0.02, 0.05, 0.1, 0.2], vols = [0.1, 0.05, 0, -0.05, -0.1];
    const grid = vols.map((dv) => spots.map((ds) => bookGreeks(B.options, B.spot, r, q, dv, 1 + ds).pv - G.pv)), gmax = Math.max(1, ...grid.flat().map(Math.abs));
    const today = new Date().toISOString().slice(0, 10);
    root.innerHTML = `<section class="card"><header><h2>Book & Risk — options</h2><span>${badge("paper · this browser", "loc")}</span></header>
      <div class="form"><label>Underlying spot<input data-b="spot" type="number" step="any" value="${B.spot}"></label><label>Rate (% cc)<input data-b="r" type="number" step="0.01" value="${B.r}"></label><label>Carry q (%)<input data-b="q" type="number" step="0.01" value="${B.q}"></label></div>
      <div class="tscroll"><table class="t"><thead><tr><th>Position</th><th>C/P</th><th>Strike</th><th>Days</th><th>Vol %</th><th>Qty</th><th>Mult.</th><th>Value</th><th>Delta $</th><th>Vega $/pt</th><th>Theta $/d</th><th></th></tr></thead><tbody>
      ${B.options.map((o, i) => { const x = bs(B.spot, o.K, o.days / 365, r, q, o.vol / 100, o.call), n = o.qty * o.mult; return `<tr><td><input data-o="name" data-i="${i}" value="${esc(o.name)}" style="width:190px"></td><td><select data-o="call" data-i="${i}"><option value="1" ${o.call ? "selected" : ""}>C</option><option value="" ${!o.call ? "selected" : ""}>P</option></select></td>${["K", "days", "vol", "qty", "mult"].map((k) => `<td><input data-o="${k}" data-i="${i}" type="number" step="any" value="${o[k]}" style="width:76px"></td>`).join("")}<td>${f(x.price * n, 0)}</td><td>${f(x.delta * n * B.spot, 0)}</td><td>${f(x.vega * n, 0)}</td><td>${f(x.theta * n, 0)}</td><td><button data-del="${i}" aria-label="Remove">✕</button></td></tr>`; }).join("") || `<tr><td colspan="12" class="muted">No option positions.</td></tr>`}
      </tbody></table></div>
      <div class="row"><button id="add">Add option</button><button id="ex">Load example book</button><button id="clr">Clear options</button>${MK?.spx ? `<button id="mkspot">Spot = S&P 500 close ${f(MK.spx, 2)}</button>` : ""}</div>${B.example ? `<p class="note">${esc(B.example)}</p>` : ""}
      <div class="tiles"><div class="tile"><div class="k">Book value</div><div class="v">${f(G.pv, 0)}</div></div><div class="tile"><div class="k">Delta $</div><div class="v ${cls(G.delta$)}">${f(G.delta$, 0)}</div><div class="s">${f(G.delta$ / B.spot, 1)} units of underlying</div></div><div class="tile"><div class="k">Gamma $ / 1%</div><div class="v ${cls(G.gamma$1pct)}">${f(G.gamma$1pct, 0)}</div><div class="s">change in delta $ for a 1% move</div></div><div class="tile"><div class="k">Vega $ / vol pt</div><div class="v ${cls(G.vega$)}">${f(G.vega$, 0)}</div></div><div class="tile"><div class="k">Theta $ / day</div><div class="v ${cls(G.theta$)}">${f(G.theta$, 0)}</div></div></div>
      <h3>P&L grid — spot move × parallel vol shift (full revaluation)</h3><div class="tscroll"><table class="t"><thead><tr><th>Vol \\ Spot</th>${spots.map((s) => `<th>${sgn(s * 100, 0, "%")}</th>`).join("")}</tr></thead><tbody>${grid.map((row, i) => `<tr><td>${sgn(vols[i] * 100, 0, " pts")}</td>${row.map((v) => `<td style="${heat(v, gmax)}">${f(v, 0)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <h3>Time decay (spot and vol unchanged)</h3><table class="t"><tbody><tr>${[1, 5, 10, 21].map((d) => `<td>${d}d: <b class="${cls(bookGreeks(B.options, B.spot, r, q, 0, 1, d).pv - G.pv)}">${f(bookGreeks(B.options, B.spot, r, q, 0, 1, d).pv - G.pv, 0)}</b></td>`).join("")}</tr></tbody></table>
      ${note("Black–Scholes per line with the vol you enter (use the Vol Surface for strike-specific vols). Parallel vol shifts ignore skew dynamics; the grid is a stress view, not a VaR.")}</section>
      <section class="card"><header><h2>Book & Risk — notes</h2><span>${badge("from Pricing Lab", "sim")}</span></header>
      ${(B.notes || []).length ? `<div class="tscroll"><table class="t"><thead><tr><th>Note</th><th>Trade date</th><th>Notional</th><th>Coupon / part.</th><th>Next obs.</th><th>Days</th><th>Worst perf. now (%)</th><th>To knock-in</th><th>To autocall</th><th>Status</th><th>Re-mark (approx.)</th><th></th></tr></thead><tbody>
        ${B.notes.map((n, i) => { const obs = Array.from({ length: Math.round((n.tenorY * 12) / n.freqM) }, (_, k) => addMonths(n.start, (k + 1) * n.freqM)), next = obs.find((d) => d >= today), left = next ? Math.round((Date.parse(next) - Date.parse(today)) / DAY) : null, ki = n.kiBarrier != null ? (n.lastPerf - n.kiBarrier) * 100 : null, ac = n.acBarrier != null ? (n.lastPerf - n.acBarrier) * 100 : null;
          const status = !next ? "matured" : ki != null && ki < 0 ? `<span class="dn">below barrier</span>` : ki != null && ki < 10 ? `<span class="warn">near barrier</span>` : ac != null && ac >= 0 ? `<span class="up">above autocall</span>` : "ok";
          return `<tr><td>${esc(n.name)}</td><td>${n.start}</td><td><input data-n="notional" data-i="${i}" type="number" value="${n.notional}" style="width:100px"></td><td>${f(n.x * 100, 2)}%</td><td>${next || "—"}</td><td>${left ?? "—"}</td><td><input data-n="lastPerf" data-i="${i}" type="number" step="0.1" value="${f(n.lastPerf * 100, 1).replace(/,/g, "")}" style="width:76px"></td><td class="${cls(ki)}">${ki == null ? "—" : sgn(ki, 1, " pts")}</td><td class="${cls(ac)}">${ac == null ? "—" : sgn(ac, 1, " pts")}</td><td>${status}</td><td><button data-mark="${i}">Re-mark</button> <span id="mk${i}" class="muted"></span></td><td><button data-ndel="${i}" aria-label="Remove">✕</button></td></tr>`; }).join("")}</tbody></table></div>
        ${note("Enter the current worst-of performance (current level ÷ initial level of the worst underlying). Re-mark reprices the remaining life from today with all underlyings at that level, coupons already paid and memory excluded — an approximation for monitoring, not a valuation. Stresses: worst level −10% / −20%.")}`
      : `<p class="muted">No notes yet — price one in the Pricing Lab and press “Add to Book”.</p>`}</section>`;
  }
  render();
  root.addEventListener("change", (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target), i = +(t.getAttribute("data-i") || 0);
    if (t.dataset.b) B[t.dataset.b] = +t.value;
    else if (t.dataset.o) B.options[i][t.dataset.o] = t.dataset.o === "name" ? t.value : t.dataset.o === "call" ? !!t.value : +t.value;
    else if (t.dataset.n) B.notes[i][t.dataset.n] = t.dataset.n === "lastPerf" ? +t.value / 100 : +t.value;
    else return; save(); render();
  });
  root.addEventListener("click", (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest("button"); if (!b) return;
    if (b.id === "add") B.options.push({ name: "New option", call: true, K: B.spot, days: 30, vol: 20, qty: 1, mult: 100 });
    else if (b.id === "ex") Object.assign(B, example());
    else if (b.id === "clr") { B.options = []; B.example = ""; }
    else if (b.id === "mkspot") B.spot = +MK.spx.toFixed(2);
    else if (b.dataset.del != null) B.options.splice(+b.dataset.del, 1);
    else if (b.dataset.ndel != null) B.notes.splice(+b.dataset.ndel, 1);
    else if (b.dataset.mark != null) { const n = B.notes[+b.dataset.mark], el = $(`#mk${b.dataset.mark}`, root); el.textContent = "…"; setTimeout(() => { el.innerHTML = remark(n); }, 10); return; }
    else return; save(); render();
  });
}
/** Approximate re-mark of a note: remaining tenor from today, all spots at the current worst performance. */
export function remark(n) {
  const elapsed = (Date.now() - Date.parse(n.start)) / (365 * DAY), rem = n.tenorY - elapsed; if (rem <= 0.01) return "matured";
  const P = { ...n.P, tenorY: Math.max(n.freqM / 12, Math.round((rem * 12) / n.freqM) * n.freqM / 12) }, spec = specFrom(P), m0 = mktFrom(P);
  const at = (lvl) => pvAt(spec, { ...m0, assets: m0.assets.map((a) => ({ ...a, spot: lvl })) }, n.x, 5000, 5);
  const v = at(n.lastPerf), d10 = at(n.lastPerf * 0.9) - v, d20 = at(n.lastPerf * 0.8) - v;
  return `${f(v * 100, 1)}% · −10%: ${f(d10 * n.notional, 0)} · −20%: ${f(d20 * n.notional, 0)}`;
}
