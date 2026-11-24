// @ts-check
/* Power Intelligence shell: workspace router under /terminal/energy/power, shared selections. */
import { $ } from "./ui.js";
import { mountOverview, mountRegions } from "./observe.js";
import { mountCongestion, mountDispatch, mountGeneration, mountStorage } from "./sim.js";
import { mountDataCenters, mountFinance, mountRisk, mountTrading } from "./fin.js";

export const WS = [
  ["", "Power Market Overview", mountOverview], ["regions", "US Regional Markets", mountRegions], ["generation", "Generation & Plants", mountGeneration],
  ["dispatch", "Merit Order & Dispatch", mountDispatch], ["congestion", "LMP & Congestion Lab", mountCongestion], ["storage", "Renewables & Storage", mountStorage],
  ["data-centers", "AI Data Center Economics", mountDataCenters], ["trading", "Power Trading Lab", mountTrading], ["project-finance", "Project Finance", mountFinance], ["risk", "Scenario & Risk", mountRisk],
];
const BASE = "/terminal/energy/power";
const slug = () => { const p = location.pathname.replace(/\/$/, ""); const s = p.startsWith(BASE) ? p.slice(BASE.length).replace(/^\//, "") : ""; return WS.some((w) => w[0] === s) ? s : ""; };
$("#ws").innerHTML = WS.map(([s, l]) => `<a href="${BASE}${s ? "/" + s : ""}" data-ws="${s}">${l}</a>`).join("");
async function go(s, push = true) {
  if (push) history.pushState({}, "", `${BASE}${s ? "/" + s : ""}`);
  document.querySelectorAll("#ws a").forEach((a) => a.setAttribute("aria-current", String(a.getAttribute("data-ws") === s)));
  const w = WS.find((x) => x[0] === s) || WS[0]; document.title = `${w[1]} · Power Intelligence · Simba Fund`;
  const view = $("#view"); view.replaceWith(view.cloneNode(false)); const fresh = $("#view"); fresh.innerHTML = `<p class="loading">Loading…</p>`;
  // @ts-ignore
  for (let i = 0; i < 50 && !window.d3; i++) await new Promise((r) => setTimeout(r, 60));
  try { await w[2](fresh); } catch (e) { fresh.innerHTML = `<p class="warn">This workspace failed to load: ${String(/** @type {any} */ (e)?.message || e)}</p>`; console.error(e); }
}
document.addEventListener("click", (e) => { const a = /** @type {HTMLElement} */ (e.target).closest("#ws a, a[data-go]"); if (!a || /** @type {MouseEvent} */ (e).metaKey || /** @type {MouseEvent} */ (e).ctrlKey) return; e.preventDefault(); go(a.getAttribute("data-ws") ?? a.getAttribute("data-go") ?? ""); });
addEventListener("popstate", () => go(slug(), false));
go(slug(), false);
