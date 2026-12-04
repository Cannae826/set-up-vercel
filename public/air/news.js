// @ts-check
/* NEWS — aviation headlines from public RSS feeds (headline, publisher, time, link only; no article text). */
import { esc } from "/eqd/ui.js";
import { getJson, tag, utc } from "./feed.js";

export const CATS = [["Safety & regulation", /\b(faa|easa|ntsb|safety|incident|accident|crash|directive|regulat|investigat|ground(ed|ing))/i], ["Manufacturers", /\b(airbus|boeing|embraer|comac|atr|delivery|deliveries|order|backlog|production)/i], ["Engines & MRO", /\b(engine|pratt|cfm|leap|rolls-royce|ge aerospace|gtf|mro|maintenance)/i], ["Airlines", /\b(airline|airways|carrier|route|fleet|lounge|loyalty|codeshare|flight)/i], ["Cargo", /\b(cargo|freight|freighter)/i], ["Fuel & sustainability", /\b(fuel|saf|emission|sustainab|carbon|hydrogen|electric)/i]];
export const categorize = (t) => CATS.filter(([, re]) => re.test(t)).map(([k]) => k);
export async function mount(root) {
  root.innerHTML = `<section class="card"><header><h2><span class="code">NEWS</span>Aviation News</h2><div class="row" id="cats"></div></header><div id="list"><p class="muted">Loading feeds…</p></div><p class="src" id="src"></p></section>`;
  try { const j = await getJson("/api/air/news", 20000); let cat = ""; const items = j.items.map((x) => ({ ...x, cats: categorize(x.title) }));
    root.querySelector("#cats").innerHTML = `<button data-c="" aria-pressed="true">All</button>${CATS.map(([k]) => `<button data-c="${k}">${k}</button>`).join("")}`;
    const draw = () => { const L = items.filter((x) => !cat || x.cats.includes(cat)); root.querySelector("#list").innerHTML = L.length ? `<table class="t"><tr><th class="l">Headline</th><th class="l">Publisher</th><th class="l">Topics</th><th>Published</th></tr>${L.slice(0, 120).map((x) => `<tr><td class="w"><a href="${esc(x.link)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a></td><td class="l">${esc(x.publisher)}</td><td class="w">${x.cats.map((c) => `<span class="pill">${esc(c)}</span>`).join("")}</td><td>${esc(x.date ? x.date.slice(0, 16).replace("T", " ") : "—")}</td></tr>`).join("")}</table>` : `<p class="muted">No headlines in this category.</p>`; };
    root.querySelector("#cats").addEventListener("click", (e) => { const b = /** @type {HTMLElement} */ (e.target).closest("button"); if (!b) return; cat = b.dataset.c || ""; root.querySelectorAll("#cats button").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); draw(); }); draw();
    root.querySelector("#src").innerHTML = `Feeds: ${j.feeds.map((f) => `${esc(f.name)} ${f.ok ? `(${f.count})` : `<span class="warn">unavailable: ${esc(f.error)}</span>`}`).join(" · ")}. Retrieved ${utc(j.generated)}; refreshed every 15 min. ${tag("reported")} Headlines and links only — read the article at the publisher. Topics are keyword-tagged automatically.`;
  } catch (e) { root.querySelector("#list").innerHTML = `<p class="warn">News feeds unavailable: ${esc(/** @type {any} */ (e).message || e)}</p>`; }
}
