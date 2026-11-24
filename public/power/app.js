// @ts-check
/* Power Intelligence shell: workspace router under /terminal/energy/power, shared selections. */
import { $ } from "./ui.js";
import { mountOverview, mountRegions } from "./observe.js";
import { mountCongestion, mountDispatch, mountGeneration, mountStorage } from "./sim.js";
import { mountDataCenters, mountFinance, mountRisk, mountTrading } from "./fin.js";
import { mountInfra } from "./infra.js";
import { mountBacktest, mountCatalysts, mountCompany, mountExposure, mountScreener, mountSensitivity } from "./equities.js";

export const WS = [
  ["", "Power Market Overview", mountOverview], ["regions", "US Regional Markets", mountRegions], ["generation", "Generation & Plants", mountGeneration],
  ["dispatch", "Merit Order & Dispatch", mountDispatch], ["congestion", "LMP & Congestion Lab", mountCongestion], ["storage", "Renewables & Storage", mountStorage],
  ["data-centers", "AI Data Center Economics", mountDataCenters], ["trading", "Power Trading Lab", mountTrading], ["project-finance", "Project Finance", mountFinance], ["risk", "Scenario & Risk", mountRisk],
  ["infrastructure", "Infrastructure Map", (r) => mountInfra(r)], ["data-center-atlas", "AI Data Center Atlas", (r) => mountInfra(r, "datacenters")], ["plant-atlas", "Power Plant Atlas", (r) => mountInfra(r, "plants")],
  ["exposure", "Corporate Asset Exposure", mountExposure], ["equities", "Power Equity Screener", mountScreener], ["equities/scenarios", "Equity Sensitivity Lab", mountSensitivity],
  ["equities/catalysts", "Catalyst Monitor", mountCatalysts], ["equities/backtesting", "Equity Backtesting", mountBacktest],
];
const GROUP2 = "infrastructure";
const BASE = "/terminal/energy/power";
const slug = () => { const p = location.pathname.replace(/\/$/, ""); const s = p.startsWith(BASE) ? p.slice(BASE.length).replace(/^\//, "") : ""; return WS.some((w) => w[0] === s) || /^equities\/[A-Za-z.\-]{1,6}$/.test(s) ? s : ""; };
$("#ws").innerHTML = WS.map(([s, l]) => `${s === GROUP2 ? `<span class="wsdiv" aria-hidden="true">Equity & infrastructure</span>` : ""}<a href="${BASE}${s ? "/" + s : ""}" data-ws="${s}">${l}</a>`).join("");
async function go(s, push = true) {
  if (push) history.pushState({}, "", `${BASE}${s ? "/" + s : ""}`);
  document.querySelectorAll("#ws a").forEach((a) => a.setAttribute("aria-current", String(a.getAttribute("data-ws") === s || (s.startsWith("equities/") && !WS.some((x) => x[0] === s) && a.getAttribute("data-ws") === "equities"))));
  const tk = /^equities\/([A-Za-z.\-]{1,6})$/.exec(s), isTicker = tk && !WS.some((x) => x[0] === s);
  const w = isTicker ? [s, `${tk[1].toUpperCase()} research`, (r) => mountCompany(r, tk[1].toUpperCase())] : WS.find((x) => x[0] === s) || WS[0]; document.title = `${w[1]} · Power Intelligence · Simba Fund`;
  const view = $("#view"); view.replaceWith(view.cloneNode(false)); const fresh = $("#view"); fresh.innerHTML = `<p class="loading">Loading…</p>`;
  // @ts-ignore
  for (let i = 0; i < 50 && !window.d3; i++) await new Promise((r) => setTimeout(r, 60));
  try { await w[2](fresh); } catch (e) { fresh.innerHTML = `<p class="warn">This workspace failed to load: ${String(/** @type {any} */ (e)?.message || e)}</p>`; console.error(e); }
}
document.addEventListener("click", (e) => { const a = /** @type {HTMLElement} */ (e.target).closest("#ws a, a[data-go]"); if (!a || /** @type {MouseEvent} */ (e).metaKey || /** @type {MouseEvent} */ (e).ctrlKey) return; e.preventDefault(); go(a.getAttribute("data-ws") ?? a.getAttribute("data-go") ?? ""); });
addEventListener("popstate", () => go(slug(), false));
go(slug(), false);
