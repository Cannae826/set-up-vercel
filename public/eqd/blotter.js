// @ts-check
/* Request Blotter — log of pricing requests and their outcome: who (a label, no personal data), what, side, size,
 * tenor, terms, reference, quote and validity timer, hedge / borrow notes, outcome and follow-up. Pipeline and hit-ratio
 * statistics. Stored only in this browser; export to CSV. */
import { badge, esc, f, note, store } from "./ui.js";

const KEY = "simba.eqd.rq", STATUS = ["Open", "Quoted", "Traded", "No trade", "Parked"], CPTY = ["Private bank", "Hedge fund", "Asset manager", "Insurer / pension", "Corporate", "Internal / other"];
const now = () => new Date().toISOString();
export function stats(rows) {
  const done = rows.filter((r) => r.status === "Traded" || r.status === "No trade"), traded = rows.filter((r) => r.status === "Traded");
  const by = {}; for (const r of rows) { const k = r.product || "—"; (by[k] ||= { n: 0, t: 0, size: 0 }); by[k].n++; if (r.status === "Traded") { by[k].t++; by[k].size += +r.size || 0; } }
  return { n: rows.length, hit: done.length ? traded.length / done.length : null, open: rows.filter((r) => ["Open", "Quoted", "Parked"].includes(r.status)).length, due: rows.filter((r) => r.follow && r.follow <= now().slice(0, 10) && r.status !== "Traded" && r.status !== "No trade").length, by };
}
export async function mount(root) {
  let rows = store(KEY) || [];
  if (store(KEY) == null) { const t = Date.now(), at = (h) => new Date(t - h * 3600000).toISOString(); rows = [
    { id: t + 1, sample: true, at: at(1), cpty: "Private bank", label: "SAMPLE", product: "Autocallable", underlying: "SPX / NDX / RTY", side: "Investor buys", size: 5000000, tenor: "3y", terms: "KI 60%, AC 100%, CB 70%, 3m obs, memory", ref: "Model, mid", quote: "Coupon 9.8% p.a.", validity: 30, status: "Quoted", quotedAt: at(0.2), hedge: "Short downside vol + correlation", follow: "", notes: "Sample entry — not a real request" },
    { id: t + 2, sample: true, at: at(5), cpty: "Asset manager", label: "SAMPLE", product: "Capital-protected note", underlying: "SPX", side: "Investor buys", size: 10000000, tenor: "2y", terms: "Protection 100%, cap 130%", ref: "Model, mid", quote: "Participation 58%", validity: 60, status: "Parked", hedge: "Long call spread", follow: new Date(t + 2 * 86400000).toISOString().slice(0, 10), notes: "Sample entry — waiting for client decision" },
    { id: t + 3, sample: true, at: at(26), cpty: "Hedge fund", label: "SAMPLE", product: "Variance swap", underlying: "SPX", side: "Investor sells", size: 100000, tenor: "1y", terms: "Vega notional 100k", ref: "vs var strike", quote: "Strike 19.40", validity: 5, status: "Traded", hedge: "Strip of OTM options", follow: "", notes: "Sample entry" },
    { id: t + 4, sample: true, at: at(30), cpty: "Corporate", label: "SAMPLE", product: "Reverse convertible", underlying: "NDX", side: "Investor buys", size: 2000000, tenor: "1y", terms: "Barrier 70%, quarterly coupon", ref: "Model, mid", quote: "Coupon 8.1% p.a.", validity: 15, status: "No trade", hedge: "", follow: "", notes: "Sample entry — priced away" }]; store(KEY, rows); }
  const draft = store("simba.eqd.rq.draft"); if (draft) { rows.unshift({ id: Date.now(), at: now(), cpty: "Private bank", label: "", side: "Investor buys", size: 1000000, ref: "Model, mid", validity: 15, status: "Open", hedge: "", follow: "", notes: "", ...draft }); store(KEY, rows); store("simba.eqd.rq.draft", null); }
  let timer = 0;
  function render() {
    const s = stats(rows);
    root.innerHTML = `<section class="card"><header><h2>Request Blotter</h2><span>${badge("this browser only", "loc")}</span></header>
      <div class="tiles"><div class="tile"><div class="k">Requests</div><div class="v">${s.n}</div></div><div class="tile"><div class="k">Hit ratio</div><div class="v">${s.hit == null ? "—" : f(s.hit * 100, 0) + "%"}</div><div class="s">traded ÷ (traded + no trade)</div></div><div class="tile"><div class="k">Pipeline</div><div class="v">${s.open}</div><div class="s">open, quoted or parked</div></div><div class="tile"><div class="k">Follow-ups due</div><div class="v ${s.due ? "dn" : ""}">${s.due}</div></div></div>
      ${rows.some((r) => r.sample) ? `<p class="warn">Rows labelled SAMPLE are made-up examples to show the workflow — not real requests. <button id="nosample">Remove samples</button></p>` : ""}<div class="row"><button id="new" class="pri">New request</button><button id="csv">Export CSV</button>${rows.length ? `<button id="wipe">Delete all</button>` : ""}<label class="muted">Show <select id="flt"><option value="">All</option>${STATUS.map((x) => `<option>${x}</option>`).join("")}</select></label></div>
      <div class="tscroll"><table class="t" id="tbl"><thead><tr><th>Time</th><th>Counterparty type</th><th>Label</th><th>Product</th><th>Underlying</th><th>Side</th><th>Size</th><th>Tenor</th><th>Terms</th><th>Reference</th><th>Quote</th><th>Valid (min)</th><th>Timer</th><th>Hedge / borrow</th><th>Status</th><th>Follow-up</th><th>Notes</th><th></th></tr></thead><tbody>
      ${rows.map((r, i) => `<tr data-st="${esc(r.status)}"><td class="muted">${esc(r.at.slice(5, 16).replace("T", " "))}</td>
        <td><select data-f="cpty" data-i="${i}">${CPTY.map((c) => `<option ${r.cpty === c ? "selected" : ""}>${c}</option>`).join("")}</select></td>
        ${["label", "product", "underlying"].map((k) => `<td><input data-f="${k}" data-i="${i}" value="${esc(r[k] || "")}" style="width:${k === "label" ? 90 : 130}px"></td>`).join("")}
        <td><select data-f="side" data-i="${i}">${["Investor buys", "Investor sells", "Two-way"].map((c) => `<option ${r.side === c ? "selected" : ""}>${c}</option>`).join("")}</select></td>
        <td><input data-f="size" data-i="${i}" type="number" value="${esc(r.size)}" style="width:110px"></td><td><input data-f="tenor" data-i="${i}" value="${esc(r.tenor || "")}" style="width:56px"></td>
        ${["terms", "ref", "quote"].map((k) => `<td><input data-f="${k}" data-i="${i}" value="${esc(r[k] || "")}" style="width:${k === "terms" ? 220 : 150}px"></td>`).join("")}
        <td><input data-f="validity" data-i="${i}" type="number" value="${esc(r.validity)}" style="width:56px"></td><td class="tm" data-i="${i}"></td>
        <td><input data-f="hedge" data-i="${i}" value="${esc(r.hedge || "")}" style="width:140px"></td>
        <td><select data-f="status" data-i="${i}">${STATUS.map((c) => `<option ${r.status === c ? "selected" : ""}>${c}</option>`).join("")}</select></td>
        <td><input data-f="follow" data-i="${i}" type="date" value="${esc(r.follow || "")}"></td><td><input data-f="notes" data-i="${i}" value="${esc(r.notes || "")}" style="width:180px"></td><td><button data-del="${i}" aria-label="Delete">✕</button></td></tr>`).join("") || `<tr><td colspan="18" class="muted">No requests yet.</td></tr>`}</tbody></table></div>
      ${note("Capture the full ask before pricing: side, size, product, reference, how long the price is good for, whether it can be shown elsewhere, and hedge or borrow constraints. Log untraded quotes too — the levels where clients pass are information. Use a label, not a person's name. Setting status to Quoted starts the validity timer.")}
      <h3>By product</h3><table class="t"><thead><tr><th>Product</th><th>Requests</th><th>Traded</th><th>Traded size</th></tr></thead><tbody>${Object.entries(s.by).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${v.n}</td><td>${v.t}</td><td>${f(v.size, 0)}</td></tr>`).join("") || `<tr><td colspan="4" class="muted">—</td></tr>`}</tbody></table></section>`;
    tick(); clearInterval(timer); timer = setInterval(tick, 1000);
  }
  function tick() {
    root.querySelectorAll("td.tm").forEach((td) => { const r = rows[+(td.getAttribute("data-i") || 0)]; if (!r?.quotedAt || r.status !== "Quoted") { td.textContent = "—"; return; } const left = Date.parse(r.quotedAt) + r.validity * 60000 - Date.now(); td.innerHTML = left > 0 ? `<span class="${left < 60000 ? "warn" : ""}">${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}</span>` : `<span class="dn">lapsed</span>`; });
  }
  root.addEventListener("change", (e) => {
    const t = /** @type {HTMLInputElement} */ (e.target);
    if (t.id === "flt") { root.querySelectorAll("#tbl tbody tr[data-st]").forEach((tr) => { /** @type {HTMLElement} */ (tr).hidden = !!t.value && tr.getAttribute("data-st") !== t.value; }); return; }
    const k = t.getAttribute("data-f"); if (!k) return; const r = rows[+(t.getAttribute("data-i") || 0)];
    r[k] = t.type === "number" ? +t.value : t.value; if (k === "status" && t.value === "Quoted") r.quotedAt = now(); store(KEY, rows); if (k === "status") render(); else tick();
  });
  root.addEventListener("click", (e) => {
    const b = /** @type {HTMLElement} */ (e.target).closest("button"); if (!b) return;
    if (b.id === "new") rows.unshift({ id: Date.now(), at: now(), cpty: "Private bank", label: "", product: "", underlying: "", side: "Investor buys", size: 1000000, tenor: "", terms: "", ref: "", quote: "", validity: 15, status: "Open", hedge: "", follow: "", notes: "" });
    else if (b.dataset.del != null) rows.splice(+b.dataset.del, 1);
    else if (b.id === "nosample") rows = rows.filter((r) => !r.sample);
    else if (b.id === "wipe") { if (!confirmWipe(b)) return; rows = []; }
    else if (b.id === "csv") { const cols = ["at", "cpty", "label", "product", "underlying", "side", "size", "tenor", "terms", "ref", "quote", "validity", "quotedAt", "hedge", "status", "follow", "notes"]; const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([[cols.join(","), ...rows.map((r) => cols.map((c) => q(r[c])).join(","))].join("\n")], { type: "text/csv" })); a.download = "request-blotter.csv"; a.click(); return; }
    else return; store(KEY, rows); render();
  });
  /** Two-click delete without a browser dialog. */
  function confirmWipe(b) { if (b.dataset.arm) return true; b.dataset.arm = "1"; b.textContent = "Click again to delete all"; setTimeout(() => { delete b.dataset.arm; b.textContent = "Delete all"; }, 3000); return false; }
  render();
  return { dispose() { clearInterval(timer); } };
}
