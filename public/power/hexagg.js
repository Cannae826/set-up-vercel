// @ts-check
/* H3 hexagonal aggregation for the US regional map (§79–80). Pure functions (no DOM) so they are unit-tested in Node.
 * h3-js 4.5.0 (Apache-2.0, Uber) is vendored as an ES-module bundle in ./vendor/h3/.
 * Rules: one layer (kind) and one metric per column set — units are never mixed; market observations (zonal prices,
 * zonal load) are never allocated to cells because no documented spatial allocation method exists for them. */
import { cellArea, cellToBoundary, latLngToCell } from "./vendor/h3/h3-js.js";

export const RENEWABLE = new Set(["Hydro", "Wind", "Solar", "Geothermal", "Biomass", "Wave and Tidal"]);
/** Metric catalogue per layer: [id, label, unit, unavailable-reason?]. Unavailable metrics are listed, never faked. */
export const METRICS = {
  plant: [["capacity", "Power generation capacity", "MW"], ["renewable", "Renewable generation capacity", "MW"], ["gen2019", "Historical electricity generation (2019)", "GWh"], ["count", "Power plant count", "plants"]],
  dc: [["sqft", "Existing data-center footprint", "sq ft"], ["count", "Existing data-center count", "facilities"], ["it", "Existing data-center IT capacity", "MW", "Not published in IM3 / OpenStreetMap"], ["demand", "Estimated facility electricity demand", "MW", "Needs IT capacity, which is not published"]],
  proj: [["count", "Modelled 2035 feasible sites (IM3 scenario)", "sites"]],
};
/** Layers that may be aggregated into cells. price / load / contract / announced stay as individual markers. */
export const HEXABLE = Object.keys(METRICS);
export const LAYER_LABEL = { plant: "Power plants (WRI GPPD)", dc: "Existing data centers (IM3 / OSM)", proj: "Modelled 2035 sites (IM3)" };
/** Approximate H3 average cell edge length and area (H3 documentation tables). */
export const RES_INFO = { 3: "≈69 km edge · ≈12,400 km²", 4: "≈26 km edge · ≈1,770 km²", 5: "≈9.9 km edge · ≈253 km²", 6: "≈3.7 km edge · ≈36 km²" };

/** Resolution for a map zoom level; 0 = show individual assets (local zoom). A fixed choice overrides auto. */
export function resForZoom(z, fixed = "auto") {
  if (fixed !== "auto" && fixed != null && fixed !== "") return Number(fixed);
  return z < 4.2 ? 3 : z < 5.6 ? 4 : z < 7 ? 5 : z < 8.3 ? 6 : 0;
}
export function metricOf(kind, id) { const list = METRICS[kind] || []; return list.find((m) => m[0] === id && !m[3]) || list.find((m) => !m[3]) || null; }
/** Value of one item for a metric, or null when the item has no value for it (then it is excluded, and counted). */
export function metricValue(it, m) {
  const r = it.ref || {};
  if (m === "count") return 1;
  if (it.kind === "plant") { if (m === "capacity") return r.capacityMW ?? it.value ?? null; if (m === "renewable") return RENEWABLE.has(r.fuel) ? r.capacityMW ?? null : null; if (m === "gen2019") return r.gen2019GWh ?? null; }
  if (it.kind === "dc" && m === "sqft") return r.sqft ?? null;
  return null;
}
/** Aggregate one layer into H3 cells. Returns {cells:[{cell,sum,n,items,dom}], excluded, max}. */
export function aggregate(items, kind, metric, res) {
  const m = new Map(); let excluded = 0;
  for (const it of items) {
    if (it.kind !== kind || it.lat == null || it.lon == null) continue;
    const v = metricValue(it, metric); if (v == null || !Number.isFinite(v)) { excluded++; continue; }
    const c = latLngToCell(it.lat, it.lon, res); let e = m.get(c);
    if (!e) m.set(c, (e = { cell: c, sum: 0, n: 0, items: [], by: {}, dom: "" }));
    e.sum += v; e.n++; e.items.push(it); const k = it.ref?.fuel || kind; e.by[k] = (e.by[k] || 0) + Math.abs(v);
  }
  const cells = [...m.values()]; let max = 1e-9;
  for (const e of cells) { e.dom = Object.entries(e.by).sort((a, b) => b[1] - a[1])[0][0]; max = Math.max(max, Math.abs(e.sum)); }
  return { cells, excluded, max };
}
/** Closed GeoJSON ring [lng,lat] for a cell; null for cells that straddle the antimeridian (not needed for US work). */
export function cellRing(cell) {
  const b = cellToBoundary(cell, true), lons = b.map((p) => p[0]);
  if (Math.max(...lons) - Math.min(...lons) > 180) return null;
  const f = b[0], l = b[b.length - 1]; if (f[0] !== l[0] || f[1] !== l[1]) b.push(f);
  return b;
}
export const cellKm2 = (cell) => cellArea(cell, "km2");
