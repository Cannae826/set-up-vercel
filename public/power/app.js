// @ts-check
/* Power Intelligence shell: workspace router under /terminal/energy/power, shared selections. */
import { $ } from "./ui.js";
import { mountOverview, mountRegions } from "./observe.js";
import { mountCongestion, mountDispatch, mountGeneration, mountStorage } from "./sim.js";
import { mountDataCenters, mountFinance, mountRisk, mountTrading } from "./fin.js";
import { mountInfra } from "./infra.js";
import { mountSatLab } from "./satlab.js";
import { mountBacktest, mountCatalysts, mountCompany, mountExposure, mountScreener, mountSensitivity } from "./equities.js";

export const WS = [
  ["", "Power Market Overview", mountOverview], ["regions", "US Regional Markets", mountRegions], ["generation", "Generation & Plants", mountGeneration],
  ["dispatch", "Merit Order & Dispatch", mountDispatch], ["congestion", "LMP & Congestion Lab", mountCongestion], ["storage", "Renewables & Storage", mountStorage],
  ["data-centers", "AI Data Center Economics", mountDataCenters], ["trading", "Power Trading Lab", mountTrading], ["project-finance", "Project Finance", mountFinance], ["risk", "Scenario & Risk", mountRisk],
  ["infrastructure", "Infrastructure Map", (r) => mountInfra(r)], ["data-center-atlas", "AI Data Center Atlas", (r) => mountInfra(r, "datacenters")], ["plant-atlas", "Power Plant Atlas", (r) => mountInfra(r, "plants")], ["satellite-research", "Satellite Alt-Data Lab", mountSatLab],
  ["exposure", "Corporate Asset Exposure", mountExposure], ["equities", "Power Equity Screener", mountScreener], ["equities/scenarios", "Equity Sensitivity Lab", mountSensitivity],
  ["equities/catalysts", "Catalyst Monitor", mountCatalysts], ["equities/backtesting", "Equity Backtesting", mountBacktest],
];
const GROUP2 = "infrastructure";
/** Power 360 = its own Terminal tab for the 3D infrastructure + equity tools (same modules, separate entry point). */
const P360 = /^\/terminal\/energy\/power-360(\/|$)/.test(location.pathname);
const ALL_WS = WS.slice();
if (P360) { WS.splice(0, WS.length, ...ALL_WS.slice(ALL_WS.findIndex((w) => w[0] === GROUP2)).map((w) => (w[0] === GROUP2 ? ["", "3D Infrastructure Map", (r) => mountInfra(r, null, "map")] : w))); document.querySelector(".brand span").textContent = "Terminal · Energy · Power 360"; }
const BASE = P360 ? "/terminal/energy/power-360" : "/terminal/energy/power";
const slug = () => { const p = location.pathname.replace(/\/$/, ""); const s = p.startsWith(BASE) ? p.slice(BASE.length).replace(/^\//, "") : ""; return WS.some((w) => w[0] === s) || /^equities\/[A-Za-z.\-]{1,6}$/.test(s) ? s : ""; };
/** §87 Power Intelligence left sidebar: grouped, collapsible to an icon rail, independently scrollable. Every existing
 * workspace stays reachable; labels follow the spec where a workspace maps to it. Power 360 keeps its own tab strip. */
export const SIDEBAR = [
  ["Markets", [["", "Market Overview", "MO"], ["regions", "Regional Power Markets", "RM"], ["congestion", "LMP & Congestion", "LMP"]]],
  ["Geospatial", [["infrastructure", "Infrastructure Map", "MAP"], ["data-center-atlas", "AI Data Center Atlas", "DC"], ["plant-atlas", "Power Plant Atlas", "PP"], ["satellite-research", "Satellite Alt-Data Lab", "SAT"]]],
  ["Generation & Dispatch", [["generation", "Generation & Plants", "GEN"], ["dispatch", "Merit Order & Dispatch", "MOD"], ["storage", "Renewables & Storage", "RS"]]],
  ["Power Equity Intelligence", [["equities", "Equity Screener", "EQ"], ["exposure", "Corporate Asset Exposure", "EX"], ["equities/scenarios", "Equity Sensitivity Lab", "SL"], ["equities/catalysts", "Catalyst Monitor", "CM"], ["equities/backtesting", "Backtesting", "BT"]]],
  ["Trading, Finance & Risk", [["trading", "Power Trading Lab", "TL"], ["project-finance", "Project Finance", "PF"], ["data-centers", "AI Data Center Economics", "DCE"], ["risk", "Scenario & Risk Analytics", "SR"]]],
];
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} return null; };
if (P360) $("#ws").innerHTML = WS.map(([s, l]) => `<a href="${BASE}${s ? "/" + s : ""}" data-ws="${s}">${l}</a>`).join("") + `<a href="/terminal/energy/power" class="p360">Power Intelligence ↗</a>`;
else {
  const nav = $("#ws"), closed = new Set(JSON.parse(LS("simba.power.sidegroups") || "[]"));
  nav.className = "pside"; nav.setAttribute("aria-label", "Power Intelligence workspaces"); document.body.classList.add("has-side");
  if (LS("simba.power.side") === "rail" || (LS("simba.power.side") == null && matchMedia("(max-width: 760px)").matches)) document.body.classList.add("side-rail");
  nav.innerHTML = `<button class="sidetog" type="button" aria-label="Collapse or expand the sidebar" title="Collapse / expand sidebar"><span class="sidech" aria-hidden="true"></span><b>Power Intelligence</b></button><div class="sidescroll">`
    + SIDEBAR.map(([g, items]) => `<details class="sgrp" data-g="${g}" ${closed.has(g) ? "" : "open"}><summary title="${g}">${g}</summary>${items.map(([w, l, ic]) => `<a href="${BASE}${w ? "/" + w : ""}" data-ws="${w}" title="${l}"><i aria-hidden="true">${ic}</i><span>${l}</span></a>`).join("")}</details>`).join("")
    + `</div><div class="sidefoot"><a href="/terminal/energy/power-360" title="Power 360 (3D infrastructure + equity)"><i aria-hidden="true">360</i><span>Power 360 ↗</span></a><a href="/terminal" title="Back to Terminal"><i aria-hidden="true">←</i><span>Terminal</span></a></div>`;
  /* icon rail shows every icon: groups are opened while railed and the saved open/closed state is restored on expand */
  const rail = () => document.body.classList.contains("side-rail"), groups = () => [...nav.querySelectorAll("details.sgrp")];
  const applyRail = () => { const c = new Set(JSON.parse(LS("simba.power.sidegroups") || "[]")); for (const d of groups()) d.open = rail() || !c.has(d.getAttribute("data-g")); };
  nav.querySelector(".sidetog").addEventListener("click", () => { const r = document.body.classList.toggle("side-rail"); LS("simba.power.side", r ? "rail" : "full"); applyRail(); dispatchEvent(new Event("resize")); });
  nav.addEventListener("toggle", () => { if (!rail()) LS("simba.power.sidegroups", JSON.stringify(groups().filter((d) => !d.open).map((d) => d.getAttribute("data-g")))); }, true);
  applyRail();
  const missing = WS.filter((w) => !SIDEBAR.some(([, it]) => it.some((x) => x[0] === w[0]))); if (missing.length) console.warn("sidebar missing workspaces", missing.map((w) => w[0]));
}
async function go(s, push = true) {
  if (P360 && s === GROUP2) s = "";
  if (P360 && !WS.some((x) => x[0] === s) && !/^equities\/[A-Za-z.\-]{1,6}$/.test(s)) { location.href = `/terminal/energy/power${s ? "/" + s : ""}`; return; } // simulator links open Power Intelligence
  if (push) history.pushState({}, "", `${BASE}${s ? "/" + s : ""}`);
  document.querySelectorAll("#ws a").forEach((a) => a.setAttribute("aria-current", String(a.getAttribute("data-ws") === s || (s.startsWith("equities/") && !WS.some((x) => x[0] === s) && a.getAttribute("data-ws") === "equities"))));
  const cur = document.querySelector('#ws a[aria-current="true"]'); const grp = cur?.closest("details"); if (grp && !grp.open) grp.open = true; cur?.scrollIntoView?.({ block: "nearest" });
  const tk = /^equities\/([A-Za-z.\-]{1,6})$/.exec(s), isTicker = tk && !WS.some((x) => x[0] === s);
  const w = isTicker ? [s, `${tk[1].toUpperCase()} research`, (r) => mountCompany(r, tk[1].toUpperCase())] : WS.find((x) => x[0] === s) || WS[0]; document.title = `${w[1]} · ${P360 ? "Power 360" : "Power Intelligence"} · Simba Fund`;
  const view = $("#view"); view.replaceWith(view.cloneNode(false)); const fresh = $("#view"); fresh.innerHTML = `<p class="loading">Loading…</p>`;
  // @ts-ignore
  for (let i = 0; i < 50 && !window.d3; i++) await new Promise((r) => setTimeout(r, 60));
  try { await w[2](fresh); } catch (e) { fresh.innerHTML = `<p class="warn">This workspace failed to load: ${String(/** @type {any} */ (e)?.message || e)}</p>`; console.error(e); }
}
document.addEventListener("click", (e) => { const a = /** @type {HTMLElement} */ (e.target).closest("#ws a, a[data-go]"); if (!a || /** @type {MouseEvent} */ (e).metaKey || /** @type {MouseEvent} */ (e).ctrlKey) return; e.preventDefault(); go(a.getAttribute("data-ws") ?? a.getAttribute("data-go") ?? ""); });
addEventListener("popstate", () => go(slug(), false));
go(slug(), false);
