// @ts-check
/* Delta One subpages shell: routing, tabs, search, scenario, KPIs, detail panel, positions.
 * Pages: Overview, Clients, Products, Risk, Full Network. Each page module exports { mount(root), update(reason), destroy() }. */
import {
  $, ALL, AMBER, BAD, BASE, CAT_COL, CAT_OF, CAT_SHORT, CLIENTS, COUNTERPARTIES, CP_COL, CP_INFO, E, GROUPS, GROUP_OF, MKT_COL, PCOL, PRESETS, S, TYPE_LABEL, UND_COL,
  VIEWS, clearTips, cls, colorOf, esc, fitSelection, fmtDate, hideTip, kv, minibars, money, nameOf, pct, plist, recompute, save, select, selIds, selRows, setOnChange, short, stress,
} from "/delta-one-3d/common.js";
import { bindPositions, positionsTable } from "/delta-one-3d/charts.js";
import { AS_OF } from "/delta-one-3d/sim-data.js";
import overview from "/delta-one-3d/page-overview.js";
import clients from "/delta-one-3d/page-clients.js";
import products from "/delta-one-3d/page-products.js";
import risk from "/delta-one-3d/page-risk.js";
import network from "/delta-one-3d/page-network.js";

const BASE_PATH = "/delta-one-3d";
const PAGES = [
  { slug: "", key: "overview", label: "Overview", code: "OV", mod: overview, sub: "The business at a glance: who the desk trades with, through which products, on which benchmarks." },
  { slug: "clients", key: "clients", label: "Clients", code: "CL", mod: clients, sub: "Clients grouped by institution type. Select a client to open its legal entities, products and benchmarks." },
  { slug: "products", key: "products", label: "Products", code: "PR", mod: products, sub: "ETFs, futures, total return swaps and baskets. Expand a product to see its benchmarks and the clients behind it." },
  { slug: "risk", key: "risk", label: "Risk", code: "RK", mod: risk, sub: "Exposure heatmaps, concentration, simulated P&L, stress tests and counterparty credit." },
  { slug: "network", key: "network", label: "Full Network", code: "3D", mod: network, sub: "Every client, legal counterparty, product and benchmark in one 3D network (advanced exploration)." },
];
let current = null;

/* ---------- routing ---------- */
function pageFromUrl() {
  const p = location.pathname.replace(/\/+$/, "");
  const slug = p.startsWith(BASE_PATH) ? p.slice(BASE_PATH.length).replace(/^\//, "").split("/")[0] : "";
  return PAGES.find((x) => x.slug === slug) || PAGES[0];
}
const hrefOf = (pg) => (pg.slug ? `${BASE_PATH}/${pg.slug}` : BASE_PATH);
export function go(key, { push = true } = {}) {
  const pg = PAGES.find((x) => x.key === key) || PAGES[0];
  if (push && location.pathname.replace(/\/+$/, "") !== hrefOf(pg)) history.pushState({}, "", hrefOf(pg));
  mount(pg);
}
window.addEventListener("popstate", () => mount(pageFromUrl()));

function renderTabs(active) {
  $("#tabs").innerHTML = PAGES.map((p) => `<a href="${hrefOf(p)}" data-nav="${p.key}" ${p === active ? 'aria-current="page"' : ""}><i>${p.code}</i>${esc(p.label)}</a>`).join("");
}
function mount(pg) {
  if (current?.mod.destroy) current.mod.destroy();
  for (const { v } of VIEWS.values()) v.destroy();
  VIEWS.clear(); clearTips(); hideTip();
  current = pg;
  renderTabs(pg);
  $("#page-title").textContent = pg.label; $("#page-sub").textContent = pg.sub;
  document.title = `${pg.label} · Simba Delta One`;
  /** @type {HTMLDetailsElement} */ ($("#scen")).open = pg.key === "risk";
  recompute();
  pg.mod.mount($("#page"));
  refresh({ mount: true });
  window.scrollTo({ top: 0 });
}

/* ---------- refresh everything that depends on state ---------- */
function refresh(reason = {}) {
  recompute(); clearTips();
  renderKpis(); renderScenarioSummary(); renderDetail(); renderPositions();
  if (!reason.mount) current?.mod.update(reason);
}
setOnChange((reason) => refresh(reason));

/* ---------- KPIs (whole book under the scenario) ---------- */
function renderKpis() {
  const rs = ALL, t = E.sumUp(rs), base = E.sumUp(BASE), st = stress(rs);
  const exp = st.reduce((a, c) => a + c.exposure, 0), el = st.reduce((a, c) => a + c.expectedLoss, 0), cb = E.clientBreakdown(rs, CLIENTS);
  const n = st.filter((c) => c.exposure > 0).length;
  const cards = [
    ["Gross exposure", money(t.gross), `${t.count} positions · ${CLIENTS.length} clients`],
    ["Net exposure", money(t.net, { sign: true }), `${pct(t.gross ? t.net / t.gross : 0)} of gross`, cls(t.net)],
    ["β-adj delta", money(t.betaDelta, { sign: true }), "vs S&P 500 (after hedges)", cls(t.betaDelta)],
    ["Scenario P&L", S.move ? money(t.pnl - base.pnl, { sign: true }) : "—", S.move ? `S&P ${S.move > 0 ? "+" : ""}${S.move}%` : "base scenario", cls(t.pnl - base.pnl)],
    ["1-day VaR 99%", money(E.betaVaR(rs, S.vol / 100)), `β only · vol ${S.vol}%`],
    ["Credit exposure", money(exp), `${n} counterpart${n === 1 ? "y" : "ies"} uncovered`, exp > 0 ? "warn" : ""],
    ["Expected loss", money(el), `LGD ${S.lgd}% · haircut ${S.haircut}%`, el > 0 ? "down" : ""],
    ["Largest client", cb.top ? pct(cb.top.share, 0) : "—", cb.top ? short(cb.top.key, 26) : ""],
  ];
  $("#kpis").innerHTML = cards.map(([l, v, sub, c]) => `<div class="stat"><span class="l">${esc(l)}</span><span class="v ${c || ""}" title="${esc(v)}">${esc(v)}</span><span class="s" title="${esc(sub)}">${esc(sub)}</span></div>`).join("");
}

/* ---------- scenario ---------- */
function renderScenarioSummary() {
  const name = Object.values(PRESETS).find((p) => p.v.join() === [S.move, S.vol, S.haircut, S.lgd].join())?.name ?? "Custom";
  $("#scen-sum").innerHTML = `${esc(name)} · S&amp;P <b>${S.move > 0 ? "+" : ""}${S.move}%</b> · vol <b>${S.vol}%</b> · haircut <b>${S.haircut}%</b> · LGD <b>${S.lgd}%</b>`;
  $("#scen-presets").innerHTML = Object.entries(PRESETS).map(([k, p]) => `<button type="button" class="tbtn" data-preset="${k}" aria-pressed="${p.name === name}">${esc(p.name)}</button>`).join("");
  const set = (id, v) => { const el = /** @type {HTMLInputElement} */ ($(id)); if (el && Number(el.value) !== v) el.value = String(v); };
  set("#s-move", S.move); set("#s-vol", S.vol); set("#s-hc", S.haircut); set("#s-lgd", S.lgd);
  $("#o-move").textContent = `${S.move > 0 ? "+" : ""}${S.move}%`; $("#o-move").className = S.move > 0 ? "up" : S.move < 0 ? "down" : "";
  $("#o-vol").textContent = `${S.vol}%`; $("#o-hc").textContent = `${S.haircut}%`; $("#o-lgd").textContent = `${S.lgd}%`;
}
let pending = 0;
const schedule = () => { if (pending) return; pending = requestAnimationFrame(() => { pending = 0; save(); refresh({ scenario: true }); }); };
document.addEventListener("input", (e) => {
  const t = /** @type {HTMLInputElement} */ (e.target), map = { "s-move": "move", "s-vol": "vol", "s-hc": "haircut", "s-lgd": "lgd" };
  if (!map[t.id]) return; S[map[t.id]] = Number(t.value); schedule();
});

/* ---------- detail panel ---------- */
const CAT_RISK = {
  "Hedge Funds": ["Leveraged, fast-moving positions; collateral can be withdrawn quickly", "Wrong-way risk when the client is long the market the desk is short", "Watch margin-call capacity in a sell-off"],
  "Pension Funds": ["Large, slow-moving notionals; often VM-only or low initial margin", "Credit exposure grows when the desk's short swaps gain in a sell-off", "Low default risk, high concentration"],
  "Asset Managers": ["Exposure sits with each fund's legal entity, not the manager", "Subscriptions and redemptions change positions quickly"],
  "Sovereign Wealth Funds": ["Often unsecured (no collateral posted)", "Very large single-name concentration", "Sovereign immunity and documentation risk"],
  "Insurance Companies": ["Typically hedging equity risk on their books (desk long swap)", "Regulatory capital drives trade timing"],
  "Banks and Broker-Dealers": ["Interbank, VM-only CSA; exposure is mostly the add-on", "Correlated with the desk's own credit and funding"],
  "ETFs and Investment Funds": ["Synthetic ETFs depend on the swap; collateral rules set by the fund (e.g. UCITS)", "Creation/redemption flows can change size daily"],
  "Family Offices": ["Smaller, concentrated books; documentation and KYC risk", "Collateral liquidity can be uneven"],
  "Other Institutional Investors": ["Endowments and foundations: long horizon, usually low leverage", "Governance limits on derivatives use"],
};
const PRODUCT_NOTE = {
  ETF: "Cash ETF inventory from client facilitation and hedging. Risk: delta, premium/discount to NAV, creation/redemption cost.",
  Future: "Exchange-traded index futures cleared at CME, margined daily. Risk: delta, basis to fair value, roll.",
  TRS: "Bilateral total return swaps against SOFR + spread. Risk: delta (hedged elsewhere), financing spread, dividends and counterparty credit.",
  Basket: "Cash equity baskets for hedging and client program trades. Risk: delta, tracking versus the index, liquidity, borrow on shorts.",
};
const HOME_PAGE = { client: "clients", category: "clients", product: "products", underlying: "products", group: "products", counterparty: "risk" };
const actions = (type) => {
  const btn = (k, label) => (current?.key === k ? "" : `<button type="button" class="tbtn" data-go="${k}">${esc(label)}</button>`);
  return `<div class="actions">${btn(HOME_PAGE[type], `Open in ${PAGES.find((p) => p.key === HOME_PAGE[type]).label}`)}${btn("network", "Show in Full Network")}${current?.mod.focusable ? `<button type="button" class="tbtn" data-focus aria-pressed="${S.focus}">Focus mode</button>` : ""}<button type="button" class="tbtn" data-clear>Clear selection</button></div>`;
};
function renderDetail() {
  const el = $("#detail"), sel = S.sel;
  const scen = S.move || S.haircut || S.vol !== 18 ? `<p class="explain warn">Scenario: S&amp;P ${S.move >= 0 ? "+" : ""}${S.move}%, vol ${S.vol}%, haircut ${S.haircut}%, LGD ${S.lgd}%.</p>` : "";
  let title = "Desk overview", body = "";
  if (sel?.type === "client") {
    const name = sel.key, cat = CAT_OF[name], cr = ALL.filter((r) => r.client === name), ct = E.sumUp(cr), allC = ALL.filter((r) => r.client).reduce((a, r) => a + r.gross, 0), cs = stress(cr);
    const ents = COUNTERPARTIES.filter((c) => c.client === name);
    title = name;
    body = `<div class="dh"><span class="type" style="color:${CAT_COL[cat]}">${esc(cat)}</span><span class="name">${esc(name)}</span><span class="sub">${ents.length} legal entit${ents.length === 1 ? "y" : "ies"} · ${cr.length} positions</span></div>${scen}${actions("client")}
      ${kv([["Gross notional", money(ct.gross)], ["Net exposure (desk side)", money(ct.net, { sign: true }), cls(ct.net)], ["β-adj delta", money(ct.betaDelta, { sign: true })], ["Unrealised P&L (desk)", money(ct.pnl, { sign: true }), cls(ct.pnl)], ["Share of all client gross", pct(allC ? ct.gross / allC : 0)]])}
      <div class="meter"><i style="width:${(100 * (allC ? ct.gross / allC : 0)).toFixed(1)}%;background:${CAT_COL[cat]}"></i></div>
      <div class="sec">Products</div>${minibars(E.groupBy(cr, "product", E.PRODUCTS).map((g) => ({ k: E.PRODUCT_LABEL[g.key], v: g.gross, c: PCOL[g.key], dot: PCOL[g.key], sq: true, sel: ["product", g.key] })))}
      <div class="sec">Benchmarks</div>${minibars(E.groupBy(cr, "underlying").map((g) => ({ k: g.key, v: g.gross, c: UND_COL, sel: ["underlying", g.key] })))}
      <div class="sec">Legal entities &amp; credit</div>${cs.map((c) => `<div ${`data-sel="counterparty|${esc(c.key)}" tabindex="0" role="button"`} style="cursor:pointer">${kv(c.info.kind === "Bilateral" ? [[short(c.key, 32), c.info.rating ?? ""], ["MTM owed · add-on", `${money(c.mtm, { sign: true })} · ${money(c.addOn)}`], ["Collateral after haircut", money(c.collAfter)], ["Stressed exposure", money(c.exposure), c.exposure > 0 ? "down" : ""]] : [[short(c.key, 32), "Cash, settled"]])}</div>`).join("")}
      <div class="sec">Key risks</div><ul class="risks">${(CAT_RISK[cat] || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
      <div class="sec">Positions (desk side)</div>${plist(cr)}`;
  } else if (sel?.type === "counterparty") {
    const name = sel.key, info = CP_INFO[name], cr = ALL.filter((r) => r.counterparty === name), c = stress(cr)[0], ct = E.sumUp(cr);
    title = name;
    body = `<div class="dh"><span class="type" style="color:${info?.client ? CP_COL : MKT_COL}">${info?.client ? `Legal entity of ${esc(info.client)}` : "Market counterparty"}</span><span class="name">${esc(name)}</span><span class="sub">${esc(info?.type ?? "")} · ${esc(info?.rating ?? "")}</span></div>${scen}${actions("counterparty")}
      ${info?.client ? `<p class="crumb">Client: <a href="#" data-sel="client|${esc(info.client)}">${esc(info.client)}</a> (${esc(CAT_SHORT[CAT_OF[info.client]])})</p>` : ""}
      ${kv([["Relationship", info?.kind === "Bilateral" ? "Bilateral (ISDA/CSA)" : info?.kind === "Cleared" ? "Cleared" : "Cash, settled"], ["Gross notional", money(ct.gross)], ["Net exposure", money(ct.net, { sign: true }), cls(ct.net)], ["β-adj delta", money(ct.betaDelta, { sign: true })]])}
      ${info?.kind === "Bilateral" && c ? `<div class="sec">Credit (stressed)</div>${kv([["MTM owed to the desk", money(c.mtm, { sign: true }), cls(c.mtm)], ["10-day 99% add-on", money(c.addOn)], ["Collateral held", money(c.collateral)], ["After haircut", money(c.collAfter)], ["Stressed exposure", money(c.exposure), c.exposure > 0 ? "down" : ""], ["Expected loss (× LGD)", money(c.expectedLoss), c.expectedLoss > 0 ? "down" : ""]])}<p class="explain">Exposure = max(MTM + add-on − collateral × (1 − haircut), 0).</p>`
        : `<p class="explain">${info?.kind === "Cleared" ? "Futures clear through the clearing house and are margined daily, so there is no bilateral credit line." : "Cash securities settle delivery-versus-payment; after settlement there is no ongoing credit exposure."}</p>`}
      <div class="sec">Products</div>${minibars(E.groupBy(cr, "product", E.PRODUCTS).map((g) => ({ k: E.PRODUCT_LABEL[g.key], v: g.gross, c: PCOL[g.key], dot: PCOL[g.key], sq: true, sel: ["product", g.key] })))}
      <div class="sec">Positions (desk side)</div>${plist(cr)}`;
  } else if (sel) {
    const rs = selRows(), t = E.sumUp(rs), st = stress(rs), col = colorOf(sel.type, sel.key);
    title = nameOf(sel.type, sel.key);
    const note = sel.type === "product" ? `<p class="explain">${esc(PRODUCT_NOTE[sel.key])}</p>` : sel.type === "category" ? `<ul class="risks">${(CAT_RISK[sel.key] || []).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : sel.type === "underlying" ? `<p class="crumb">Benchmark group: <a href="#" data-sel="group|${esc(GROUP_OF[sel.key] ?? "")}">${esc(GROUP_OF[sel.key] ?? "—")}</a></p>` : sel.type === "group" ? `<p class="explain">Benchmarks: ${esc(Object.keys(GROUP_OF).filter((k) => GROUP_OF[k] === sel.key).join(", "))}</p>` : "";
    const hedge = rs.filter((r) => !r.client).reduce((a, r) => a + r.gross, 0);
    body = `<div class="dh"><span class="type" style="color:${col}">${esc(TYPE_LABEL[sel.type])}</span><span class="name">${esc(nameOf(sel.type, sel.key))}</span><span class="sub">${rs.length} positions</span></div>${scen}${actions(sel.type)}${note}
      ${kv([["Gross", money(t.gross)], ["Net", money(t.net, { sign: true }), cls(t.net)], ["Long / short", `${money(t.long)} / ${money(t.short)}`], ["β-adj delta", money(t.betaDelta, { sign: true })], ["Unrealised P&L", money(t.pnl, { sign: true }), cls(t.pnl)], ["Client trades / desk hedges", `${money(t.gross - hedge)} / ${money(hedge)}`], ["Stressed credit exposure", money(st.reduce((a, c) => a + c.exposure, 0))]])}
      <div class="sec">Clients</div>${minibars(E.groupBy(rs.filter((r) => r.client), "client").slice(0, 8).map((g) => ({ k: g.key, v: g.gross, c: CAT_COL[CAT_OF[g.key]], dot: CAT_COL[CAT_OF[g.key]], sel: ["client", g.key] }))) || ""}
      ${sel.type !== "product" ? `<div class="sec">Products</div>${minibars(E.groupBy(rs, "product", E.PRODUCTS).map((g) => ({ k: E.PRODUCT_LABEL[g.key], v: g.gross, c: PCOL[g.key], dot: PCOL[g.key], sq: true, sel: ["product", g.key] })))}` : `<div class="sec">Benchmarks</div>${minibars(E.groupBy(rs, "underlying").map((g) => ({ k: g.key, v: g.gross, c: UND_COL, sel: ["underlying", g.key] })))}`}
      <div class="sec">Positions (desk side)</div>${plist(rs)}`;
  } else {
    const st = stress(ALL), top = st.filter((c) => c.exposure > 0).sort((a, b) => b.exposure - a.exposure).slice(0, 5), cb = E.clientBreakdown(ALL, CLIENTS);
    body = `<div class="dh"><span class="type" style="color:${AMBER}">Desk overview</span><span class="name">Delta One book</span><span class="sub">${CLIENTS.length} clients · ${COUNTERPARTIES.length} legal counterparties · ${ALL.length} positions</span></div>${scen}
      <p class="explain">Click or search for a client, legal counterparty, product or benchmark to see its relationships and risk here.</p>
      <div class="sec">Largest stressed credit exposures</div>${top.length ? minibars(top.map((c) => ({ k: c.key, v: c.exposure, c: c.exposure > 15e6 ? BAD : AMBER, sel: ["counterparty", c.key] }))) : `<p class="explain">All swap counterparties are covered by collateral in this scenario.</p>`}
      <div class="sec">Largest clients</div>${minibars(cb.byClient.slice(0, 5).map((c) => ({ k: c.key, v: c.gross, c: CAT_COL[c.category], dot: CAT_COL[c.category], sel: ["client", c.key] })))}
      ${kv([["Client HHI", cb.hhi.toFixed(3)], ["Equivalent # of equal clients", cb.hhi ? (1 / cb.hhi).toFixed(1) : "—"]])}`;
  }
  el.innerHTML = `<button type="button" class="sheet-handle" data-sheet aria-expanded="${el.classList.contains("open")}"><span>${esc(short(title, 34))}</span><span aria-hidden="true">${el.classList.contains("open") ? "▾" : "▴"}</span></button>${body}`;
  if (sel) el.classList.add("open");
}

/* ---------- positions (selection) ---------- */
function renderPositions() {
  const rs = selRows();
  $("#pos-sub").textContent = S.sel ? `${nameOf(S.sel.type, S.sel.key)} · ${rs.length}` : `all · ${rs.length}`;
  positionsTable($("#t-pos"), rs);
}
bindPositions($("#t-pos"), () => selRows());

/* ---------- search ---------- */
const INDEX = [
  ...CLIENTS.map((c) => ({ type: "client", key: c.name, hint: CAT_SHORT[c.category] })),
  ...Object.keys(CAT_COL).map((k) => ({ type: "category", key: k, hint: "Client type" })),
  ...COUNTERPARTIES.map((c) => ({ type: "counterparty", key: c.name, hint: c.client ? "Legal entity" : "Market counterparty" })),
  ...E.PRODUCTS.map((p) => ({ type: "product", key: p, hint: "Product" })),
  ...Object.keys(GROUP_OF).map((u) => ({ type: "underlying", key: u, hint: "Benchmark" })),
  ...GROUPS.map((g) => ({ type: "group", key: g, hint: "Benchmark group" })),
];
let hits = [], hi = 0;
const q = /** @type {HTMLInputElement} */ ($("#q")), list = $("#q-list");
function renderHits() {
  list.hidden = !hits.length; q.setAttribute("aria-expanded", String(!!hits.length));
  list.innerHTML = hits.map((h, i) => `<li role="option" id="qh${i}" aria-selected="${i === hi}" data-hit="${i}"><span class="nm"><span class="pdot ${h.type === "product" ? "sq" : ""}" style="background:${colorOf(h.type, h.key)}"></span>${esc(nameOf(h.type, h.key))}</span><small>${esc(h.hint)}</small></li>`).join("");
  if (hits.length) q.setAttribute("aria-activedescendant", `qh${hi}`); else q.removeAttribute("aria-activedescendant");
}
q.addEventListener("input", () => {
  const s = q.value.trim().toLowerCase();
  hits = s ? INDEX.filter((h) => nameOf(h.type, h.key).toLowerCase().includes(s) || h.hint.toLowerCase().includes(s)).slice(0, 9) : [];
  hi = 0; renderHits();
});
function choose(h) {
  hits = []; renderHits(); q.value = ""; q.blur();
  S.focus = false;
  const target = current?.mod.accepts?.includes(h.type) ? current.key : HOME_PAGE[h.type];
  if (target !== current.key) { S.sel = { type: h.type, key: h.key }; save(); go(target); }
  else select(h.type, h.key, { toggle: false });
  for (const view of VIEWS.values()) setTimeout(() => fitSelection(view), 60);
}
q.addEventListener("keydown", (e) => {
  if (!hits.length) return;
  if (e.key === "ArrowDown") { hi = (hi + 1) % hits.length; renderHits(); e.preventDefault(); }
  else if (e.key === "ArrowUp") { hi = (hi - 1 + hits.length) % hits.length; renderHits(); e.preventDefault(); }
  else if (e.key === "Enter") { choose(hits[hi]); e.preventDefault(); }
  else if (e.key === "Escape") { hits = []; renderHits(); }
});
list.addEventListener("pointerdown", (e) => { const li = /** @type {HTMLElement} */ (e.target).closest("[data-hit]"); if (li) { e.preventDefault(); choose(hits[Number(li.getAttribute("data-hit"))]); } });
q.addEventListener("blur", () => setTimeout(() => { hits = []; renderHits(); }, 120));

/* ---------- global clicks ---------- */
document.addEventListener("click", (e) => {
  const t = /** @type {HTMLElement} */ (e.target);
  const nav = t.closest("[data-nav]");
  if (nav && !(/** @type {MouseEvent} */ (e).metaKey || /** @type {MouseEvent} */ (e).ctrlKey)) { e.preventDefault(); go(nav.getAttribute("data-nav")); return; }
  const g = t.closest("[data-go]"); if (g) { go(g.getAttribute("data-go")); return; }
  const pr = t.closest("[data-preset]"); if (pr) { e.preventDefault(); const v = PRESETS[pr.getAttribute("data-preset")].v; Object.assign(S, { move: v[0], vol: v[1], haircut: v[2], lgd: v[3] }); schedule(); return; }
  if (t.closest("[data-sheet]")) { const el = $("#detail"); el.classList.toggle("open"); renderDetail(); return; }
  if (t.closest("[data-focus]")) { S.focus = !S.focus; save(); refresh({ selection: true }); return; }
  if (t.closest("[data-clear]")) { S.focus = false; select(null); $("#detail").classList.remove("open"); return; }
  const z = t.closest("[data-zoom]");
  if (z) {
    const view = VIEWS.get(z.getAttribute("data-stage")); if (!view) return;
    const k = z.getAttribute("data-zoom");
    if (k === "in") view.v.zoom(0.8); else if (k === "out") view.v.zoom(1.25); else if (k === "fit") fitSelection(view); else view.v.resetView();
    return;
  }
  const s = t.closest("[data-sel]");
  if (s) { e.preventDefault(); const [type, ...rest] = s.getAttribute("data-sel").split("|"); select(type, rest.join("|")); }
});
document.addEventListener("keydown", (e) => {
  const t = /** @type {HTMLElement} */ (e.target);
  if ((e.key === "Enter" || e.key === " ") && t.matches("[data-sel]")) { e.preventDefault(); t.click(); }
  if (e.key === "Escape" && S.sel && t !== q) { S.focus = false; select(null); }
});

$("#asof").textContent = `Simulated book marked to ${fmtDate(AS_OF, true)}`;
mount(pageFromUrl());
void selIds; void MKT_COL;
