// @ts-check
/* Power Equity Intelligence: screener, company research, sensitivity lab, catalysts/contracts/network, exposure,
 * backtesting & event study. Fundamentals: SEC EDGAR XBRL (free, public). Equity prices: NO licensed provider is
 * connected (pending approval) — price-based analytics run only on a CSV the user supplies, processed in the browser. */
import { CONTRACTS, EVENTS, MODEL_LABEL, UNIVERSE } from "./registry.js";
import { dcOperator, equipment, evBridge, eventStudy, gasProducer, merchant, midstream, perf, regulated, returns, rolling, screen, tornado } from "./equity.js";
import { $, PAL, api, badge, bars, esc, f, kv, lineChart, note, src, when } from "./ui.js";

const M = (x) => f(x, "$");
const last = (rows) => (rows && rows.length ? rows[rows.length - 1] : null);
const prev = (rows) => (rows && rows.length > 1 ? rows[rows.length - 2] : null);
async function secBatch(tickers) { const r = await api(`sec-batch?tickers=${tickers.join(",")}`); return r; }
/** Fundamental factors from SEC facts (latest fiscal year; missing stays missing). */
function fundamentals(c) {
  if (!c?.resolved || !c.concepts) return null;
  const g = (k) => c.concepts[k]?.rows, rev = last(g("revenue")), rev0 = prev(g("revenue")), eb = last(c.derived.ebitda), eb0 = prev(c.derived.ebitda), fcf = last(c.derived.fcf), debt = last(g("debt")), cash = last(g("cash")), capex = last(g("capex")), ni = last(g("netIncome"));
  return {
    fy: rev?.end || eb?.end || null, revenue: rev?.val ?? null, ebitda: eb?.val ?? null, netIncome: ni?.val ?? null, fcf: fcf?.val ?? null, debt: debt?.val ?? null, cash: cash?.val ?? null, capex: capex?.val ?? null,
    revGrowth: rev && rev0 && rev0.val ? rev.val / rev0.val - 1 : null, ebitdaGrowth: eb && eb0 && eb0.val > 0 ? eb.val / eb0.val - 1 : null,
    debtToEbitda: debt && eb && eb.val > 0 ? (debt.val - (cash?.val || 0)) / eb.val : null, capexIntensity: capex && rev?.val ? capex.val / rev.val : null, fcfMargin: fcf && rev?.val ? fcf.val / rev.val : null, netMargin: ni && rev?.val ? ni.val / rev.val : null,
    contractedMW: CONTRACTS.filter((x) => x.seller === c.ticker).reduce((a, x) => a + x.mw, 0) || null,
  };
}
const FACTORS = {
  revGrowth: { label: "Revenue growth", dir: 1, fmt: (v) => f(v, "%", 1) }, ebitdaGrowth: { label: "EBITDA growth (derived)", dir: 1, fmt: (v) => f(v, "%", 1) }, fcfMargin: { label: "FCF margin", dir: 1, fmt: (v) => f(v, "%", 1) },
  netMargin: { label: "Net margin", dir: 1, fmt: (v) => f(v, "%", 1) }, debtToEbitda: { label: "Net debt / EBITDA", dir: -1, fmt: (v) => (v == null ? "—" : `${v.toFixed(1)}×`) }, capexIntensity: { label: "Capex / revenue", dir: -1, fmt: (v) => f(v, "%", 1) },
  contractedMW: { label: "Verified contracted MW (sell side)", dir: 1, fmt: (v) => (v == null ? "—" : `${v.toLocaleString()} MW`) },
};

/* ---------------- Screener ---------------- */
export async function mountScreener(root) {
  const w = Object.fromEntries(Object.keys(FACTORS).map((k) => [k, k === "contractedMW" ? 0 : 1]));
  root.innerHTML = `<section class="card"><header><h2>Power Equity Screener</h2>${badge("obs")}<span class="sp"></span><span class="muted">Fundamentals: SEC EDGAR XBRL · peer-relative within business model</span></header>
    ${note("Research watchlists only — not recommendations. Scores are z-scores computed <b>within</b> each business-model group (utilities are not ranked against developers); missing data is excluded and reweighted, never scored as zero; coverage is shown separately. Valuation, momentum, volatility and volume factors need a licensed price feed (pending approval) and are not computed.")}
    <div class="row" id="weights">${Object.entries(FACTORS).map(([k, x]) => `<label class="fld" style="min-width:170px"><span>${esc(x.label)} weight <b data-wv="${k}">${w[k]}</b></span><input type="range" min="0" max="3" step="0.5" value="${w[k]}" data-w="${k}"></label>`).join("")}</div>
    <div id="scr" class="tscroll"><p class="loading">Loading SEC filings for ${UNIVERSE.length} companies (first load can take ~30 s)…</p></div></section>`;
  const r = await secBatch(UNIVERSE.map((u) => u.ticker)); if (r.err) { $("#scr").innerHTML = `<p class="warn">SEC data unavailable: ${esc(r.err)}</p>`; return; }
  const comp = r.ok.companies;
  const draw = () => {
    const rows = UNIVERSE.map((u) => ({ ticker: u.ticker, group: u.model, u, c: comp[u.ticker], fx: fundamentals(comp[u.ticker]) })).map((x) => ({ ...x, factors: x.fx || {} }));
    const s = screen(rows, Object.fromEntries(Object.entries(FACTORS).map(([k, x]) => [k, { weight: w[k], dir: x.dir }]))).sort((a, b) => (a.group < b.group ? -1 : a.group > b.group ? 1 : (b.score ?? -9) - (a.score ?? -9)));
    let grp = "";
    $("#scr").innerHTML = `<table class="t"><thead><tr><th>Ticker</th><th style="text-align:left">Company</th><th>FY</th><th>Revenue</th><th>EBITDA (derived)</th>${Object.values(FACTORS).map((x) => `<th>${esc(x.label)}</th>`).join("")}<th>Score (peer z)</th><th>Coverage</th></tr></thead><tbody>${s.map((x) => {
      const head = x.group !== grp ? ((grp = x.group), `<tr><td colspan="${Object.keys(FACTORS).length + 7}" style="text-align:left;color:var(--gold)">${esc(MODEL_LABEL[x.group])}</td></tr>`) : "";
      const c = x.c, bad = !c || c.error || !c.resolved;
      return `${head}<tr><td><a data-go="equities/${x.ticker}" href="#">${x.ticker}</a></td><td style="text-align:left">${esc(x.u.name)}${bad ? ` <span class="warn" title="${esc(c?.error || c?.note || "")}">no SEC XBRL</span>` : ""}</td><td>${esc(x.fx?.fy || "—")}</td><td>${M(x.fx?.revenue)}</td><td>${M(x.fx?.ebitda)}</td>${Object.entries(FACTORS).map(([k, fac]) => `<td>${fac.fmt(x.fx?.[k] ?? null)}</td>`).join("")}<td><b>${x.score == null ? "—" : x.score.toFixed(2)}</b></td><td class="${x.coverage < 0.5 ? "warn" : ""}">${f(x.coverage, "%", 0)}</td></tr>`;
    }).join("")}</tbody></table>${src(`SEC EDGAR XBRL company facts (annual 10-K / 20-F / 40-F, first-reported values), retrieved ${when(r.ok.retrieved)}. EBITDA derived = operating income + D&A (same fiscal year); FCF = operating cash flow − capital expenditure. Tag choices and revisions are shown on each company page.`)}`;
  };
  $("#weights").addEventListener("input", (e) => { /** @type {any} */ const t = e.target; const k = t.getAttribute("data-w"); if (!k) return; w[k] = Number(t.value); $(`[data-wv="${k}"]`).textContent = t.value; draw(); });
  draw();
}

/* ---------------- Company research page ---------------- */
export async function mountCompany(root, ticker) {
  const u = UNIVERSE.find((x) => x.ticker === ticker) || { ticker, name: ticker, categories: [], model: "merchant" };
  root.innerHTML = `<section class="card"><header><h2>${esc(u.ticker)} — ${esc(u.name)}</h2><span class="badge hyp">${esc(MODEL_LABEL[u.model] || "")}</span><span class="sp"></span><span class="muted">${esc(u.categories.join(" · "))}</span></header><div id="co"><p class="loading">Loading SEC filings…</p></div></section>
    <div class="grid2"><section class="card"><header><h2>Verified contracts & catalysts</h2>${badge("obs")}</header><div id="co-ev"></div></section><section class="card"><header><h2>Physical asset exposure</h2></header><div id="co-px"></div></section></div>
    <section class="card"><header><h2>Market data</h2></header>${note("Share price, market capitalisation, returns, volume, volatility and drawdown need a licensed price provider (pending owner approval — see docs/POWER-EQUITY-DATA-SOURCES.md). The Backtesting workspace can analyse a daily price CSV you supply. Enterprise value and P/E are therefore not shown.")}</section>`;
  const r = await api(`sec-facts?ticker=${encodeURIComponent(ticker)}`), el = $("#co");
  if (r.err) el.innerHTML = `<p class="warn">SEC data unavailable: ${esc(r.err)}</p>`;
  else if (!r.ok.resolved) el.innerHTML = `<p class="warn">${esc(r.ok.note)}</p>`;
  else {
    const c = r.ok, names = { revenue: "Revenue", operatingIncome: "Operating income", netIncome: "Net income", eps: "Diluted EPS", da: "D&A", ocf: "Operating cash flow", capex: "Capital expenditure", cash: "Cash", debt: "Long-term debt", shares: "Shares outstanding" };
    const ends = [...new Set(Object.values(c.concepts).flatMap((x) => x.rows.map((r) => r.end)))].sort().slice(-5);
    const cell = (rows, e) => { const x = rows?.find((r) => r.end === e); return x ? `${Math.abs(x.val) >= 1e5 ? M(x.val) : x.val.toLocaleString()}${x.revised ? `<sup title="Later filing reported a different value; first-reported value shown">r</sup>` : ""}` : "—"; };
    el.innerHTML = `<p class="muted">SEC entity: ${esc(c.entity)} · CIK ${c.cik} · <a href="${c.filings}" target="_blank" rel="noopener">filings</a></p><div class="tscroll"><table class="t"><thead><tr><th>Fiscal year end</th>${ends.map((e) => `<th>${e}</th>`).join("")}<th style="text-align:left">XBRL tag</th></tr></thead><tbody>
      ${Object.entries(names).map(([k, l]) => `<tr><td>${l}</td>${ends.map((e) => `<td>${cell(c.concepts[k]?.rows, e)}</td>`).join("")}<td style="text-align:left" class="muted">${esc(c.concepts[k]?.tag || "not reported")}</td></tr>`).join("")}
      <tr><td><b>EBITDA (derived)</b></td>${ends.map((e) => `<td>${cell(c.derived.ebitda, e)}</td>`).join("")}<td style="text-align:left" class="muted">operating income + D&A</td></tr><tr><td><b>Free cash flow (derived)</b></td>${ends.map((e) => `<td>${cell(c.derived.fcf, e)}</td>`).join("")}<td style="text-align:left" class="muted">OCF − capex</td></tr></tbody></table></div>
      ${src(`${esc(c.source)}, retrieved ${when(c.retrieved)}. First-reported annual values (point-in-time); <sup>r</sup> = later revised. Companies use different tags; a missing row means the concept was not found, not zero.`)}`;
  }
  const cons = CONTRACTS.filter((x) => x.seller === ticker || x.buyer === ticker), evs = EVENTS.filter((e) => e.companies.includes(ticker));
  $("#co-ev").innerHTML = cons.length || evs.length ? `${cons.map((x) => `<p><b>${esc(x.sellerName)} → ${esc(x.buyerName)}</b>: ${esc(x.asset)} — ${esc(x.mwNote)}, ${esc(x.term)}, ${esc(x.start)}; price not disclosed. <a href="${x.source}" target="_blank" rel="noopener">${esc(x.sourceTitle)}</a></p>`).join("")}${evs.filter((e) => !cons.some((x) => x.source === e.source)).map((e) => `<p><b>${e.date}</b> ${esc(e.title)} <a href="${e.source}" target="_blank" rel="noopener">source</a></p>`).join("")}` : `<p class="muted">No verified contracts or catalysts recorded yet for ${esc(ticker)}.</p>`;
  $("#co-px").innerHTML = `${note("Attributable generation by technology and region requires generator-level ownership (EIA-860 Schedule 4) resolved to this issuer — not yet ingested, so no capacity is attributed. Plants are never linked to a ticker from location or historical owner text.")}${cons.filter((x) => x.seller === ticker).length ? kv(cons.filter((x) => x.seller === ticker).map((x) => [esc(x.asset), `${x.mw.toLocaleString()} MW contracted (not ownership)`])) : ""}<a data-go="infrastructure" href="#">Open Infrastructure Map →</a> · <a data-go="equities/scenarios" href="#">Sensitivity Lab →</a>`;
}

/* ---------------- Sensitivity lab ---------------- */
const MODELS = {
  merchant: { fn: merchant, inputs: { genMWh: [40e6, "Annual generation", "MWh"], powerHedge: [0.7, "Power hedged", "share"], dPower: [5, "Power price shock", "$/MWh"], gasGenMWh: [15e6, "Gas-fired generation", "MWh"], heatRate: [7.2, "Fleet heat rate", "MMBtu/MWh"], gasHedge: [0.6, "Gas hedged", "share"], dGas: [0.5, "Gas price shock", "$/MMBtu"], capacityMW: [15000, "Capacity cleared", "MW"], dCapacityMWDay: [0, "Capacity price change", "$/MW-day"] }, out: "dEBITDA" },
  regulated: { fn: regulated, inputs: { rateBase: [40e9, "Rate base", "$"], equityRatio: [0.5, "Equity ratio", "share"], roe: [0.098, "Allowed ROE", "share"], capex: [5e9, "Incremental capex", "$"], lagShare: [0.3, "Share not yet in rates (lag)", "share"], debtCost: [0.05, "Debt cost", "share"], dRate: [0, "Interest-rate shock", "share"], dRoe: [0, "ROE change", "share"] }, out: "dNetIncome" },
  gasProducer: { fn: gasProducer, inputs: { production: [2e12 / 1e3, "Annual production", "MMBtu"], hedge: [0.6, "Hedged", "share"], dGas: [0.5, "Gas price shock", "$/MMBtu"] }, out: "dEBITDA" },
  midstream: { fn: midstream, inputs: { volume: [1e9, "Annual throughput", "MMBtu"], dVolumePct: [0.05, "Volume change", "share"], contracted: [0.9, "Take-or-pay share", "share"], tariff: [0.4, "Tariff", "$/MMBtu"], margin: [0.7, "Incremental margin", "share"] }, out: "dEBITDA" },
  equipment: { fn: equipment, inputs: { dOrders: [2e9, "Change in orders", "$"], conversion: [0.35, "Converted to revenue this year", "share"], margin: [0.15, "Operating margin", "share"] }, out: "dEBITDA" },
  dcOperator: { fn: dcOperator, inputs: { mwh: [5e6, "Electricity use", "MWh"], hedge: [0.5, "Price fixed / hedged", "share"], dPower: [5, "Power price shock", "$/MWh"], revenue: [5e9, "Compute / lease revenue", "$"], dRevenuePct: [0, "Revenue change", "share"] }, out: "dEBITDA" },
};
export async function mountSensitivity(root) {
  const sel = ["VST", "CEG", "D", "EQT", "GEV", "DLR"];
  root.innerHTML = `<section class="card"><header><h2>Equity Sensitivity Lab</h2>${badge("sim")}<span class="sp"></span><button id="csv">Export CSV</button></header><div class="chips" id="pick" aria-label="Companies (2–10)">${UNIVERSE.map((u) => `<label class="tog" style="margin-right:6px"><input type="checkbox" value="${u.ticker}" ${sel.includes(u.ticker) ? "checked" : ""}>${u.ticker}</label>`).join("")}</div>
    ${note("Each company uses the model for its business type — merchant wholesale exposure is never applied to regulated utilities. All inputs are <b>hypothetical defaults</b> to replace with figures from filings (hedge disclosures, generation volumes, rate base). EBITDA × multiple is a mechanical value bridge, not a predicted stock return.")}
    <div class="row"><label>Valuation multiple (EV/EBITDA) <input type="number" id="mult" value="10" step="0.5" style="width:80px"></label><label>Scenario <select id="scn"><option value="base">Base (inputs as set)</option><option value="bull">Bull (shocks × 2)</option><option value="bear">Bear (shocks × −1)</option></select></label></div>
    <div id="sl"></div></section>`;
  const state = {};
  const draw = () => {
    const picked = [...$("#pick").querySelectorAll("input:checked")].map((o) => /** @type {any} */ (o).value).slice(0, 10), mult = Number(/** @type {any} */ ($("#mult")).value) || 10, sc = /** @type {any} */ ($("#scn")).value, k = sc === "bull" ? 2 : sc === "bear" ? -1 : 1;
    const shockKeys = ["dPower", "dGas", "dCapacityMWDay", "dRate", "dRoe", "dVolumePct", "dOrders", "dRevenuePct"];
    $("#sl").innerHTML = picked.map((t) => { const u = UNIVERSE.find((x) => x.ticker === t), m = MODELS[u.model]; state[t] = state[t] || Object.fromEntries(Object.entries(m.inputs).map(([key, v]) => [key, v[0]]));
      return `<details open data-t="${t}"><summary><b>${t}</b> — ${esc(MODEL_LABEL[u.model])}</summary><div class="grid2"><div>${Object.entries(m.inputs).map(([key, [, lab, unit]]) => `<label class="fld"><span>${esc(lab)} <i>${unit}</i></span><input type="number" data-in="${key}" value="${state[t][key]}" step="any"></label>`).join("")}</div><div data-out></div></div></details>`; }).join("") || `<p class="muted">Select companies.</p>`;
    const rows = [];
    for (const t of picked) {
      const u = UNIVERSE.find((x) => x.ticker === t), m = MODELS[u.model], inp = { ...state[t] }; for (const sk of shockKeys) if (sk in inp) inp[sk] *= k;
      const r = m.fn(inp), d = r[m.out], ev = evBridge({ ebitda: d, multiple: mult, netDebt: 0 });
      const tor = tornado((x) => m.fn(x)[m.out], inp, Object.keys(m.inputs).filter((x) => inp[x] !== 0), 0.2);
      rows.push({ t, model: u.model, d, ev: u.model === "regulated" ? null : ev.ev, r });
      const box = $(`[data-t="${t}"] [data-out]`); box.innerHTML = `${kv([[u.model === "regulated" ? "Δ Net income" : "Δ EBITDA", `<b>${M(d)}</b>`], ...(r.dRevenue != null ? [["Δ Revenue", M(r.dRevenue)]] : []), ...(r.dFuel != null ? [["Δ Fuel expense", M(r.dFuel)]] : []), [u.model === "regulated" ? "EV effect" : `Δ EV at ${mult}×`, u.model === "regulated" ? "valued on earnings / rate base, not EBITDA × multiple" : M(ev.ev)], ["Equity value effect", u.model === "regulated" ? "—" : `${M(ev.ev)} (net debt unchanged)`]])}<div data-tor></div>`;
      bars(box.querySelector("[data-tor]"), tor.map((x) => ({ label: x.key, value: x.swing, color: PAL[2] })), { height: 150, yFmt: (v) => `$${(v / 1e6).toFixed(0)}m`, fmt: M });
    }
    state._rows = rows;
  };
  root.addEventListener("input", (e) => { /** @type {any} */ const t = e.target, d = t.closest("[data-t]"); if (t.getAttribute("data-in") && d) { state[d.getAttribute("data-t")][t.getAttribute("data-in")] = Number(t.value); draw(); } });
  root.addEventListener("change", (e) => { /** @type {any} */ const t = e.target; if (["mult", "scn"].includes(t.id) || t.closest?.("#pick")) { if (t.closest?.("#pick") && $("#pick").querySelectorAll("input:checked").length > 10) t.checked = false; draw(); } });
  $("#csv").addEventListener("click", () => { const rows = state._rows || [], csv = "ticker,model,scenario,delta,delta_ev\n" + rows.map((r) => [r.t, r.model, /** @type {any} */ ($("#scn")).value, r.d, r.ev ?? ""].join(",")).join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = "simba-power-sensitivity.csv"; a.click(); });
  draw();
}

/* ---------------- Catalysts, contracts, relationship network ---------------- */
export async function mountCatalysts(root) {
  const nodes = [...new Set(CONTRACTS.flatMap((c) => [c.seller, c.buyer]))];
  const sellers = nodes.filter((n) => CONTRACTS.some((c) => c.seller === n)), buyers = nodes.filter((n) => !sellers.includes(n));
  root.innerHTML = `<section class="card"><header><h2>Infrastructure Catalyst Monitor</h2>${badge("obs")}</header>${note("Publicly sourced events only. Each lists the economic transmission mechanism and open uncertainties; no buy/sell inference is drawn from headlines.")}
    <div class="tscroll"><table class="t"><thead><tr><th>Event date</th><th style="text-align:left">Event</th><th style="text-align:left">Category</th><th style="text-align:left">Companies</th><th style="text-align:left">Region</th><th style="text-align:left">Mechanism</th><th style="text-align:left">Uncertainty</th><th style="text-align:left">Relationship</th><th>Source</th></tr></thead><tbody>${[...EVENTS].reverse().map((e) => `<tr><td>${e.date}</td><td style="text-align:left;white-space:normal">${esc(e.title)}</td><td style="text-align:left">${esc(e.category)}</td><td style="text-align:left">${e.companies.map((c) => `<a data-go="equities/${c}" href="#">${c}</a>`).join(", ") || "—"}</td><td style="text-align:left">${esc(e.region)}</td><td style="text-align:left;white-space:normal">${esc(e.mechanism)}</td><td style="text-align:left;white-space:normal">${esc(e.uncertainty)}</td><td style="text-align:left;white-space:normal">${esc(e.relation)}</td><td><a href="${e.source}" target="_blank" rel="noopener">link</a></td></tr>`).join("")}</tbody></table></div>
    ${src("Publication and retrieval timestamps: event dates are the announcement dates in the cited releases; records last verified 2026-11-23. A database of further events (SEC 8-Ks, ISO auction results, PUC decisions) is the next step.")}</section>
    <section class="card"><header><h2>Publicly disclosed power contracts</h2>${badge("obs")}</header><div class="tscroll"><table class="t"><thead><tr><th style="text-align:left">Seller</th><th style="text-align:left">Buyer</th><th style="text-align:left">Asset</th><th style="text-align:left">Type</th><th>Capacity</th><th>Term</th><th style="text-align:left">Start</th><th>Price</th><th style="text-align:left">Status</th><th>Announced</th><th>Source</th></tr></thead><tbody>${CONTRACTS.map((c) => `<tr><td style="text-align:left">${esc(c.sellerName)} (${c.seller})</td><td style="text-align:left">${esc(c.buyerName)} (${c.buyer})</td><td style="text-align:left;white-space:normal">${esc(c.asset)}</td><td style="text-align:left;white-space:normal">${esc(c.type)}</td><td>${esc(c.mwNote)}</td><td>${esc(c.term)}</td><td style="text-align:left">${esc(c.start)}</td><td class="muted">Not disclosed</td><td style="text-align:left;white-space:normal">${esc(c.status)}</td><td>${c.announced}</td><td><a href="${c.source}" target="_blank" rel="noopener">link</a></td></tr>`).join("")}</tbody></table></div>${note("Contracted capacity is the announced quantity, not plant ownership; no pricing is inferred, and no plant–data center link is inferred from proximity.")}</section>
    <section class="card"><header><h2>Company relationship network</h2>${badge("obs")}</header><svg viewBox="0 0 700 ${Math.max(sellers.length, buyers.length) * 70 + 40}" style="width:100%;max-width:820px" role="img" aria-label="Verified contract relationships">${CONTRACTS.map((c) => { const y1 = 40 + sellers.indexOf(c.seller) * 70, y2 = 40 + buyers.indexOf(c.buyer) * 70; return `<line x1="180" y1="${y1}" x2="520" y2="${y2}" stroke="#D6A34D" stroke-width="${1 + c.mw / 600}"><title>${esc(c.sellerName)} → ${esc(c.buyerName)}: ${esc(c.mwNote)} (verified, ${c.announced})</title></line><text x="350" y="${(y1 + y2) / 2 - 4}" text-anchor="middle" fill="#8fa0a8" font-size="11">${c.mw.toLocaleString()} MW PPA</text>`; }).join("")}${sellers.map((n, i) => `<g><circle cx="160" cy="${40 + i * 70}" r="18" fill="#172630" stroke="#45B8A9"/><text x="135" y="${44 + i * 70}" text-anchor="end" fill="#e5ecef" font-size="13">${n}</text></g>`).join("")}${buyers.map((n, i) => `<g><circle cx="540" cy="${40 + i * 70}" r="18" fill="#172630" stroke="#6FA3D8"/><text x="565" y="${44 + i * 70}" fill="#e5ecef" font-size="13">${n}</text></g>`).join("")}</svg>
    ${note("Solid gold edges = publicly disclosed PPAs with a cited source (edge width ∝ MW). Modelled regional-exposure edges will use a dashed style once ownership data is resolved. This is an economic exposure graph, not an electrical connectivity map.")}</section>`;
}

/* ---------------- Corporate asset exposure (matrix framework) ---------------- */
export async function mountExposure(root) {
  const isos = ["PJM", "ERCOT", "CAISO", "NYISO", "MISO", "ISO-NE", "SPP", "Non-ISO", "International"], gens = UNIVERSE.filter((u) => ["merchant", "regulated"].includes(u.model));
  root.innerHTML = `<section class="card"><header><h2>Corporate Asset Exposure — company × market</h2><span class="badge hyp">Framework</span></header>
    ${note("Cells will hold <b>verified</b> attributable operating MW (capacity × ownership share, point-in-time) by technology once EIA-860 generator ownership (Schedule 4) is ingested and matched to SEC issuers. Until then cells are empty rather than estimated; the only verified physical items today are the announced contracts below (contracted MW, not ownership).")}
    <div class="tscroll"><table class="t"><thead><tr><th>Company</th>${isos.map((i) => `<th>${i}</th>`).join("")}</tr></thead><tbody>${gens.map((u) => `<tr><td><a data-go="equities/${u.ticker}" href="#">${u.ticker}</a> <span class="muted">${esc(MODEL_LABEL[u.model])}</span></td>${isos.map(() => `<td class="muted">not yet verified</td>`).join("")}</tr>`).join("")}</tbody></table></div>
    <h3>Verified contracted capacity (sell side)</h3>${kv(CONTRACTS.map((c) => [`${c.seller} — ${esc(c.asset)}`, `${c.mw.toLocaleString()} MW to ${esc(c.buyerName)} · ${esc(c.state)}`]))}
    ${src("Market (ISO) assignment for each contract is not shown because the cited releases do not state it; it will come from EIA-860 balancing-authority fields.")}</section>`;
}

/* ---------------- Backtesting & event study (bring your own prices) ---------------- */
export async function mountBacktest(root) {
  root.innerHTML = `<section class="card"><header><h2>Power Equity Backtesting & Event Study</h2>${badge("sim")}</header>
    ${note("Paper research only. No licensed equity price feed is connected (pending approval), so this tool runs on a <b>daily adjusted-close CSV that you supply</b> (columns: <code>date,ticker,close</code>; include a benchmark ticker such as SPY or XLU). The file is parsed in your browser and never uploaded. Make sure your data licence allows this use.")}
    <div class="row"><input type="file" id="file" accept=".csv,text/csv"><label>Benchmark ticker <input id="bm" value="SPY" style="width:80px"></label><label>Window <select id="win"><option value="0,1">[0, +1]</option><option value="0,5">[0, +5]</option><option value="1,20">[−1, +20]</option><option value="5,5">[−5, +5]</option></select></label></div>
    <div id="bt"><p class="muted">Bias controls built in: event day = first session on/after the announcement (next session if after 16:00 New York), market-adjusted abnormal returns, no future data used, overlapping events flagged. Historical ownership/infrastructure snapshots do not exist yet, so a physical-exposure factor backtest would be biased and is not offered.</p></div></section>`;
  $("#file").addEventListener("change", async (e) => {
    /** @type {any} */ const file = e.target.files?.[0]; if (!file) return;
    const txt = await file.text(), rows = txt.trim().split(/\r?\n/).slice(1).map((l) => l.split(",")).filter((r) => r.length >= 3 && Number.isFinite(+r[2]));
    const by = {}; for (const [d, t, c] of rows) (by[t.trim().toUpperCase()] ||= []).push([d.trim(), +c]); for (const k in by) by[k].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const bmT = /** @type {any} */ ($("#bm")).value.trim().toUpperCase(), bm = by[bmT]; if (!bm) { $("#bt").innerHTML = `<p class="warn">Benchmark ${esc(bmT)} not found in the file.</p>`; return; }
    const [pre, post] = /** @type {any} */ ($("#win")).value.split(",").map(Number), bmR = returns(bm), out = [];
    for (const ev of EVENTS) for (const t of ev.companies) if (by[t]) { const r = eventStudy(returns(by[t]), bmR, { date: ev.date }, pre, post); if (r) out.push({ t, ev, r, overlap: EVENTS.filter((x) => x !== ev && x.companies.includes(t) && Math.abs(Date.parse(x.date) - Date.parse(ev.date)) < 30 * 86400000).length }); }
    const tickers = Object.keys(by).filter((k) => k !== bmT), eq = (() => { const dates = bm.map((x) => x[0]), rets = []; for (let i = 1; i < dates.length; i++) { const rs = tickers.map((t) => { const s = by[t], a = s.find((x) => x[0] === dates[i - 1]), b = s.find((x) => x[0] === dates[i]); return a && b ? b[1] / a[1] - 1 : null; }).filter((x) => x != null); if (rs.length) rets.push([dates[i], rs.reduce((p, q) => p + q, 0) / rs.length]); } return rets; })();
    const p = perf(eq.map((x) => x[1])), pb = perf(bmR.map((x) => x[1]));
    $("#bt").innerHTML = `<h3>Event study (market-adjusted vs ${esc(bmT)})</h3><div class="tscroll"><table class="t"><thead><tr><th>Ticker</th><th style="text-align:left">Event</th><th>Event day</th><th>CAR [${-pre}, +${post}]</th><th>Window complete</th><th>Overlapping events ±30d</th></tr></thead><tbody>${out.map((o) => `<tr><td>${o.t}</td><td style="text-align:left;white-space:normal">${esc(o.ev.title)}</td><td>${o.r.eventDay}</td><td class="${o.r.car < 0 ? "neg" : "pos"}">${f(o.r.car, "%", 2)}</td><td>${o.r.complete ? "yes" : "partial"}</td><td class="${o.overlap ? "warn" : ""}">${o.overlap}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">No event companies found in the file.</td></tr>`}</tbody></table></div>
      ${note("Abnormal return = stock return − benchmark return. Earnings dates are not in this dataset, so earnings overlap is not flagged automatically — check before drawing conclusions. A price move in the window is not evidence that the event caused it.")}
      <h3>Equal-weight portfolio of uploaded tickers (daily rebalanced, no costs)</h3>${kv([["Cumulative", f(p?.cumulative, "%", 1)], ["Annualised", f(p?.annualized, "%", 1)], ["Volatility", f(p?.vol, "%", 1)], ["Sharpe (rf = 0)", p?.sharpe?.toFixed(2) ?? "—"], ["Max drawdown", f(p?.maxDrawdown, "%", 1)], [`Benchmark cumulative (${esc(bmT)})`, f(pb?.cumulative, "%", 1)]])}<div id="bt-c"></div>
      ${note("Survivorship bias: results only cover tickers in your file. Daily rebalancing without transaction costs overstates achievable returns.")}`;
    if (p) lineChart($("#bt-c"), { time: true, series: [{ label: "Equal-weight (uploaded)", color: PAL[1], data: eq.map((x, i) => [Date.parse(x[0]), p.curve[i]]) }, { label: bmT, color: PAL[2], data: bmR.map((x, i) => [Date.parse(x[0]), pb.curve[i]]) }], fmtY: (v) => `${v.toFixed(2)}×`, yFmt: (v) => `${v}×` });
    void rolling;
  });
}
