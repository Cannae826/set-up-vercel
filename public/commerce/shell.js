// @ts-check
/* Shared Terminal shell for SIMBA AIR: left sidebar (grouped, collapsible icon rail), router with query
 * parameters (?co=CO-DAL, ?iata=JFK …) so pages deep-link. Light institutional theme from
 * /eqd/style.css. */
import { $, esc } from "/eqd/ui.js";

export function shell({ base, title, groups, other }) {
  const WS = groups.flatMap(([, it]) => it), side = $("#side");
  const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} return null; };
  side.innerHTML = `<button class="sidetog" type="button" aria-label="Collapse or expand the sidebar"><span class="ch" aria-hidden="true"></span><b>${esc(title)}</b></button><div class="sidescroll">${groups.map(([g, it]) => `<details class="sgrp" open><summary>${g}</summary>${it.filter((x) => !x[4]).map(([s, l, ic]) => `<a href="${base}${s ? "/" + s : ""}" data-ws="${s}" title="${l}"><i aria-hidden="true">${ic}</i><span>${l}</span></a>`).join("")}</details>`).join("")}<details class="sgrp" open><summary>Connected</summary>${other.map(([href, l, ic]) => `<a href="${href}" title="${l}"><i aria-hidden="true">${ic}</i><span>${l}</span></a>`).join("")}</details></div>`;
  const key = `simba.${base.split("/").pop()}.side`;
  if (LS(key) === "rail" || (LS(key) == null && matchMedia("(max-width: 760px)").matches)) document.body.classList.add("rail");
  $(".sidetog").addEventListener("click", () => { const r = document.body.classList.toggle("rail"); LS(key, r ? "rail" : "full"); dispatchEvent(new Event("resize")); });
  let cur = null;
  async function go(path, push = true) {
    const [slug, qs] = path.split("?"), w = WS.find((x) => x[0] === slug) || WS[0], q = new URLSearchParams(qs || "");
    if (push) history.pushState({}, "", `${base}${w[0] ? "/" + w[0] : ""}${qs ? "?" + qs : ""}`);
    const parent = w[4] || w[0];
    side.querySelectorAll("a[data-ws]").forEach((a) => a.setAttribute("aria-current", String(a.getAttribute("data-ws") === parent)));
    document.title = `${w[1]} · ${title} · Simba Fund Terminal`;
    const view = $("#view"); view.innerHTML = `<p class="loading">Loading ${esc(w[1])}…</p>`;
    try { cur?.dispose?.(); const m = await w[3](); const r = document.createElement("div"); r.style.display = "contents"; view.innerHTML = ""; view.append(r); cur = (await m.mount(r, q, go)) || null; scrollTo(0, 0); try { sessionStorage.removeItem("simba.reloaded"); } catch {} }
    catch (e) {
      // A deploy replaced the modules this open tab was started with: reload once to pick up the current version.
      const stale = /dynamically imported module|Importing a module script failed|error loading dynamically imported/i.test(String(/** @type {any} */ (e)?.message || e));
      let tried = false; try { tried = sessionStorage.getItem("simba.reloaded") === location.pathname; if (stale && !tried) sessionStorage.setItem("simba.reloaded", location.pathname); } catch {}
      if (stale && !tried) { location.reload(); return; }
      view.innerHTML = `<section class="card"><p class="warn">Could not load ${esc(w[1])}: ${esc(String(/** @type {any} */ (e).message || e))}</p></section>`; console.error(e); }
    if (matchMedia("(max-width: 760px)").matches) document.body.classList.add("rail");
  }
  document.addEventListener("click", (e) => {
    const a = /** @type {HTMLElement} */ (e.target).closest("a[data-ws], a[data-go]"); if (!a || /** @type {MouseEvent} */ (e).metaKey || /** @type {MouseEvent} */ (e).ctrlKey) return;
    e.preventDefault(); go(a.getAttribute("data-ws") ?? a.getAttribute("data-go") ?? "");
  });
  const here = () => location.pathname.replace(base, "").replace(/^\//, "") + (location.search ? location.search : "");
  addEventListener("popstate", () => go(here(), false));
  const tick = () => { const c = $("#clock"); if (c) c.textContent = new Date().toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "2-digit", minute: "2-digit" }) + " ET"; };
  tick(); setInterval(tick, 30000);
  go(here(), false);
  return go;
}
