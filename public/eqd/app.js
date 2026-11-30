// @ts-check
/* Equity Derivatives terminal — router and left sidebar (same pattern as Power Intelligence). */
import { $, esc } from "./ui.js";

const BASE = "/terminal/equity-derivatives";
/** [slug, label, icon, loader] grouped for the sidebar. */
export const GROUPS = [
  ["Markets", [["", "Daily Monitor", "MON", () => import("./monitor.js")], ["surface", "Vol Surface & Skew", "VS", () => import("./surface.js")]]],
  ["Products", [["pricing", "Pricing Lab", "PL", () => import("./pricing.js")], ["variance", "Variance & Vol Swaps", "VAR", () => import("./varswap.js")]]],
  ["Workflow", [["book", "Book & Risk", "BR", () => import("./book.js")], ["requests", "Request Blotter", "RQ", () => import("./blotter.js")]]],
  ["Reference", [["method", "Methods & Sources", "REF", () => import("./method.js")]]],
];
const WS = GROUPS.flatMap(([, it]) => it);
const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} return null; };
const side = $("#side");
side.innerHTML = `<button class="sidetog" type="button" aria-label="Collapse or expand the sidebar"><span class="ch" aria-hidden="true"></span><b>Equity Derivatives</b></button><div class="sidescroll">${GROUPS.map(([g, it]) => `<details class="sgrp" open><summary>${g}</summary>${it.map(([s, l, ic]) => `<a href="${BASE}${s ? "/" + s : ""}" data-ws="${s}" title="${l}"><i aria-hidden="true">${ic}</i><span>${l}</span></a>`).join("")}</details>`).join("")}</div>`;
if (LS("simba.eqd.side") === "rail" || (LS("simba.eqd.side") == null && matchMedia("(max-width: 760px)").matches)) document.body.classList.add("rail");
$(".sidetog").addEventListener("click", () => { const r = document.body.classList.toggle("rail"); LS("simba.eqd.side", r ? "rail" : "full"); dispatchEvent(new Event("resize")); });

let cur = null;
export async function go(slug, push = true) {
  const w = WS.find((x) => x[0] === slug) || WS[0];
  if (push) history.pushState({}, "", `${BASE}${w[0] ? "/" + w[0] : ""}`);
  side.querySelectorAll("a[data-ws]").forEach((a) => a.setAttribute("aria-current", String(a.getAttribute("data-ws") === w[0])));
  document.title = `${w[1]} · Equity Derivatives · Simba Fund Terminal`;
  const view = $("#view"); view.innerHTML = `<p class="loading">Loading ${esc(w[1])}…</p>`;
  try { cur?.dispose?.(); const m = await w[3](); const r = document.createElement("div"); r.style.display = "contents"; view.innerHTML = ""; view.append(r); cur = (await m.mount(r)) || null; }
  catch (e) { view.innerHTML = `<section class="card"><p class="warn">Could not load ${esc(w[1])}: ${esc(String(/** @type {any} */ (e).message || e))}</p></section>`; console.error(e); }
  if (matchMedia("(max-width: 760px)").matches) document.body.classList.add("rail"); // close the overlay sidebar on phones
}
document.addEventListener("click", (e) => {
  const a = /** @type {HTMLElement} */ (e.target).closest("a[data-ws], a[data-go]"); if (!a || /** @type {MouseEvent} */ (e).metaKey || /** @type {MouseEvent} */ (e).ctrlKey) return;
  e.preventDefault(); go(a.getAttribute("data-ws") ?? a.getAttribute("data-go") ?? "");
});
addEventListener("popstate", () => go(location.pathname.replace(BASE, "").replace(/^\//, ""), false));
const tick = () => { const c = $("#clock"); if (c) c.textContent = new Date().toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit" }) + " ET"; };
tick(); setInterval(tick, 30000);
go(location.pathname.replace(BASE, "").replace(/^\//, ""), false);
// Beta ribbon: says plainly when the numbers on screen are simulated
import("./monitor.js").then((m) => m.loadMarket()).then((J) => { const b = document.createElement("div"); b.className = `beta ${J.mode}`; b.textContent = J.mode === "dummy" ? "BETA · Dummy data — all market numbers are simulated for demonstration, not real market data." : J.mode === "snapshot" ? `BETA · Market data from the daily FRED snapshot (${String(J.snapshot).slice(0, 10)}). Model outputs are indicative.` : "BETA · Live FRED daily closes. Model outputs are indicative."; $("#view").before(b); }).catch(() => {});
