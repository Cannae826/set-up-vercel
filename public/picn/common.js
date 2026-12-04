// @ts-check
/* PICN shared UI helpers: deal banner, editable fields bound to the shared deal state, SIMBA AIR action bar. */
import { esc, f } from "/eqd/ui.js";
import { byId, isAviation } from "/commerce/entities.js";
import { kindTag } from "/commerce/data.js";
export const get = (o, path) => path.split(".").reduce((x, k) => x?.[k], o);
export const set = (o, path, v) => { const ks = path.split("."), last = ks.pop(); ks.reduce((x, k) => (x[k] ||= {}), o)[last] = v; };
/** Editable field. unit: pct (stored decimal, shown %), num, money, days, int. */
export function fld(d, path, label, unit = "num", kind = "hypothetical") {
  const v = get(d, path), shown = unit === "pct" ? +(v * 100).toFixed(4) : v;
  return `<label>${esc(label)}${unit === "pct" ? " (%)" : ""} ${kindTag(kind)}<input data-path="${path}" data-unit="${unit}" type="number" step="any" value="${shown ?? ""}"></label>`;
}
export function readFld(t) { const u = t.dataset.unit, v = t.value === "" ? null : +t.value; return u === "pct" && v != null ? v / 100 : v; }
export function dealBanner(d) { const co = byId(d.co || ""); return `<p class="note">Deal profile: <b>${co ? esc(co.name) : "generic merchant"}</b> · volume ${(d.p.volume / 1e6).toLocaleString(undefined, { maximumFractionDigits: 1 })}m · ${(d.p.txns / 1e6).toLocaleString(undefined, { maximumFractionDigits: 2 })}m transactions · source: ${esc(d.source)} ${d.source.startsWith("modeled") ? kindTag("modeled") : kindTag("hypothetical")} · <a data-go="merchants" href="#">change merchant</a></p>`; }
/** Actions from PICN into SIMBA AIR for an aviation merchant (spec: bidirectional navigation). */
export function airActions(co) {
  if (!isAviation(co)) return ""; const q = `co=${encodeURIComponent(co.id)}`;
  return co.kind === "airline" ? `<div class="actions"><span class="lab">SIMBA AIR:</span><a href="/terminal/air/airline?${q}">Open aviation company profile</a><a href="/terminal/air/supply-chain?${q}">Explore supply chain</a><a href="/terminal/air/network?${q}">Airport & route exposure</a><a href="/terminal/air/traffic">Passenger & cargo traffic</a><a href="/terminal/air/airline?${q}#fin">Operational & financial drivers</a></div>`
    : `<div class="actions"><span class="lab">SIMBA AIR:</span><a href="/terminal/air/airports">Airports operated</a><a href="/terminal/air/supply-chain?${q}">Explore supply chain</a><a href="/terminal/air/traffic">Passenger & cargo traffic</a></div>`;
}
export const pctf = (r, d = 2) => (r == null ? "—" : `${f(r * 100, d)}%`), bpf = (r) => (r == null ? "—" : `${f(r * 10000, 1)} bp`);
