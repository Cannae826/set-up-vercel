#!/usr/bin/env python3
"""Build compact, versioned infrastructure layers for Power Intelligence (run offline; outputs are committed).

Inputs (clone them first; nothing is fetched by this script):
  IM3 Open Source Data Center Atlas repo  https://github.com/IMMM-SFA/datacenter-atlas
    - static/im3_datacenter_footprints.geojson   existing facilities, OpenStreetMap-derived  -> ODbL 1.0
    - static/projected/*_epsg4326_centroids.geojson  modelled 2035 sites (IM3 Projected US DC Locations v1.1) -> CC BY 4.0
    - static/conus_state_boundary.geojson        US Census TIGER/Line 2024 state boundaries -> public domain
  WRI Global Power Plant Database repo     https://github.com/wri/global-power-plant-database (output_database CSV) -> CC BY 4.0

Usage: python3 tools/power/build_infra_data.py /path/to/datacenter-atlas /path/to/global-power-plant-database public/power/data
Rules: no values are invented; blanks stay null; each output carries source, version (git commit), licence and build time.
"""
import csv, json, math, subprocess, sys, datetime, os

def commit(path):
    try: return subprocess.check_output(["git", "-C", path, "log", "-1", "--format=%H %cs"], text=True).strip()
    except Exception: return None

def ring_centroid(r):
    a = cx = cy = 0.0
    for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]):
        c = x0 * y1 - x1 * y0; a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c
    if abs(a) < 1e-15: xs, ys = zip(*r); return sum(xs) / len(xs), sum(ys) / len(ys), 0.0
    return cx / (3 * a), cy / (3 * a), a / 2

def geom_centroid(g):
    if g["type"] == "Point": return tuple(g["coordinates"][:2])
    polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
    tot = sx = sy = 0.0
    for p in polys:
        x, y, a = ring_centroid(p[0]); w = abs(a) or 1e-12; tot += w; sx += x * w; sy += y * w
    return sx / tot, sy / tot

def in_ring(x, y, r):
    inside = False
    for (x0, y0), (x1, y1) in zip(r, r[1:] + r[:1]):
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0 + 1e-300) + x0: inside = not inside
    return inside

def in_geom(x, y, g):
    polys = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]
    return any(in_ring(x, y, p[0]) and not any(in_ring(x, y, h) for h in p[1:]) for p in polys)

def rdp(pts, eps):
    if len(pts) < 3: return pts
    (x0, y0), (x1, y1) = pts[0], pts[-1]; dx, dy = x1 - x0, y1 - y0; n = math.hypot(dx, dy) or 1e-12
    dmax, idx = 0.0, 0
    for i in range(1, len(pts) - 1):
        d = abs(dy * pts[i][0] - dx * pts[i][1] + x1 * y0 - y1 * x0) / n
        if d > dmax: dmax, idx = d, i
    if dmax > eps: return rdp(pts[: idx + 1], eps)[:-1] + rdp(pts[idx:], eps)
    return [pts[0], pts[-1]]

def r4(v): return None if v is None else round(v, 4)

def main(dca, gppd, out):
    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    os.makedirs(out, exist_ok=True); manifest = {}

    # ---- existing data centers (ODbL) ----
    fp = json.load(open(f"{dca}/static/im3_datacenter_footprints.geojson"))["features"]
    campuses = [f for f in fp if f["properties"].get("type") == "campus"]
    rows = []
    for i, f in enumerate(fp):
        p = f["properties"]; x, y = geom_centroid(f["geometry"]); parent = None
        if p.get("type") == "building":
            for j, c in enumerate(campuses):
                if in_geom(x, y, c["geometry"]): parent = fp.index(c); break
        rows.append([i, p.get("name"), p.get("operator"), p.get("type"), p.get("sqft"), p.get("state_abb"), p.get("county"), r4(x), r4(y), parent])
    meta = {"title": "IM3 Open Source Data Center Atlas — existing US data centers", "publisher": "Pacific Northwest National Laboratory (IM3)", "doi": "10.57931/2550666",
            "version": "repo commit " + (commit(dca) or "unknown"), "license": "ODbL 1.0 (derived from OpenStreetMap)", "attribution": "© OpenStreetMap contributors; IM3 Open Source Data Center Atlas (Mongird et al.)",
            "classification": "Observed inventory (crowd-sourced OSM tags, processed by PNNL)", "built": now,
            "notes": "sqft = published footprint area; buildings inside a campus polygon carry its id in `campus` so totals are not double-counted. No electrical capacity is published or inferred.",
            "fields": ["id", "name", "operator", "type", "sqft", "state", "county", "lon", "lat", "campus"]}
    json.dump({"meta": meta, "rows": rows}, open(f"{out}/dc-existing.json", "w"), separators=(",", ":")); manifest["dc-existing.json"] = meta

    # ---- projected sites (CC BY 4.0) ----
    scen = {}
    for g in ["low", "moderate", "high", "higher"]:
        for w in [0, 25, 50, 75, 100]:
            p = f"{dca}/static/projected/{g}_growth_{w}_market_gravity_epsg4326_centroids.geojson"
            if os.path.exists(p): scen[f"{g}_{w}"] = [[r4(c) for c in ft["geometry"]["coordinates"][:2]] for ft in json.load(open(p))["features"]]
    meta = {"title": "IM3 Projected US Data Center Locations (2035)", "publisher": "PNNL (IM3), CERF – Data Centers model", "doi": "10.57931/2571680", "version": "v1.1 (repo commit " + (commit(dca) or "unknown") + ")",
            "license": "CC BY 4.0", "attribution": "Mongird, Burleyson, Akdemir, Vernon & Rice (2026), IM3 Projected US Data Center Locations",
            "classification": "Modelled scenario — not announced or real projects", "built": now,
            "notes": "Each point is a modelled feasible hyperscale site (~1M sq ft per the atlas) in 2035 for a growth scenario (low/moderate/high/higher, from EPRI 2024 growth rates) and market-gravity weight (0–100%). The authors advise against using specific locations for local planning. No IT power is included in these centroid files."}
    json.dump({"meta": meta, "scenarios": scen}, open(f"{out}/dc-projected.json", "w"), separators=(",", ":")); manifest["dc-projected.json"] = meta

    # ---- WRI Global Power Plant Database (CC BY 4.0) ----
    fuels = {}; rows = []
    with open(f"{gppd}/output_database/global_power_plant_database.csv", newline="", encoding="utf-8") as fh:
        for r in csv.DictReader(fh):
            num = lambda k: float(r[k]) if r.get(k) not in (None, "") else None
            gen = num("generation_gwh_2019")
            rows.append([r["gppd_idnr"], r["name"], r["country"], num("capacity_mw"), r["primary_fuel"], r4(num("longitude")), r4(num("latitude")), num("commissioning_year"), r["owner"] or None, gen, r["source"] or None, num("year_of_capacity_data")])
            fuels[r["primary_fuel"]] = fuels.get(r["primary_fuel"], 0) + 1
    meta = {"title": "WRI Global Power Plant Database", "publisher": "World Resources Institute et al.", "version": "output_database, repo commit " + (commit(gppd) or "unknown") + " (v1.3.0 release, 2021; no longer updated)",
            "license": "CC BY 4.0", "attribution": "Global Energy Observatory, Google, KTH Royal Institute of Technology, Enipedia, WRI. Global Power Plant Database v1.3.0.",
            "classification": "Historical inventory (capacity as of `capYear`, mostly 2017–2019)", "built": now,
            "notes": "Owner is a free-text field from the source and is NOT a verified corporate or ticker mapping. Generation is reported GWh for 2019 where available (US: EIA-923). Retirements after the data year are not reflected.",
            "fields": ["id", "name", "country", "capacityMW", "fuel", "lon", "lat", "commissioningYear", "owner", "gen2019GWh", "source", "capYear"], "fuelCounts": fuels}
    json.dump({"meta": meta, "rows": rows}, open(f"{out}/plants-gppd.json", "w"), separators=(",", ":")); manifest["plants-gppd.json"] = meta

    # ---- US state boundaries (public domain), simplified ----
    st = json.load(open(f"{dca}/static/conus_state_boundary.geojson"))["features"]; feats = []
    for f in st:
        g = f["geometry"]; lines = [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]
        out_lines = [l for l in (rdp([[r4(x), r4(y)] for x, y, *_ in line], 0.02) for line in lines) if len(l) >= 2]
        feats.append({"type": "Feature", "id": f["properties"]["STUSPS"], "properties": {"name": f["properties"]["NAME"]}, "geometry": {"type": "MultiLineString", "coordinates": out_lines}})
    meta = {"title": "US state boundaries (contiguous US)", "publisher": "US Census Bureau TIGER/Line 2024 (via IM3 atlas)", "license": "Public domain (US Government work)", "built": now, "notes": "State outlines (line geometry as published), simplified (Douglas–Peucker, 0.02°) for display only."}
    json.dump({"type": "FeatureCollection", "meta": meta, "features": feats}, open(f"{out}/us-states.json", "w"), separators=(",", ":")); manifest["us-states.json"] = meta

    json.dump(manifest, open(f"{out}/MANIFEST.json", "w"), indent=1)
    for k in manifest: print(k, os.path.getsize(f"{out}/{k}") // 1024, "KB")

if __name__ == "__main__": main(*sys.argv[1:4])
