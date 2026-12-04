// @ts-check
import { $, esc, src } from "/eqd/ui.js";
import { COMPANIES, industryOf } from "/commerce/entities.js";
export async function mount(root) {
  const rows = COMPANIES.filter((c) => c.roles.includes("merchant") || c.roles.includes("supplier") || c.roles.includes("provider"));
  root.innerHTML = `<section class="card"><header><h2>Merchant Intelligence</h2><input id="q" placeholder="Filter by name, ticker or industry"></header>
    <div class="tscroll"><table class="t"><thead><tr><th>Company</th><th>ID</th><th>Ticker</th><th>Industry</th><th>Roles</th></tr></thead><tbody id="tb"></tbody></table></div>${src("Shared company registry — the same records SIMBA AIR uses")}</section>`;
  const draw = (q = "") => { $("#tb", root).innerHTML = rows.filter((c) => `${c.name} ${c.ticker} ${industryOf(c)?.short}`.toLowerCase().includes(q.toLowerCase())).map((c) => `<tr><td><a data-go="merchant?co=${c.id}" href="#">${esc(c.name)}</a></td><td class="muted">${c.id}</td><td>${c.ticker || ""}</td><td>${esc(industryOf(c)?.short || "")}</td><td>${c.roles.join(", ")}</td></tr>`).join(""); };
  $("#q", root).addEventListener("input", (e) => draw(/** @type {HTMLInputElement} */ (e.target).value)); draw();
}
