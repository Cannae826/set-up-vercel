"""Build compact SIMBA AIR reference data from public datasets.
Inputs (cloned locally, not committed):
  OurAirports  https://github.com/davidmegginson/ourairports-data  (public domain)  airports.csv
  OpenFlights  https://github.com/jpatokal/openflights/tree/master/data (data under ODbL 1.0; routes as of June 2014) airlines.dat, routes.dat
Usage: python3 tools/air/build_data.py <ourairports_dir> <openflights_data_dir> <out_dir>
"""
import csv, json, sys, collections, os
oa, of, out = sys.argv[1:4]
air = []
for r in csv.DictReader(open(os.path.join(oa, 'airports.csv'), encoding='utf-8')):
    if r['type'] in ('large_airport', 'medium_airport') and r['scheduled_service'] == 'yes' and r['iata_code']:
        air.append([r['iata_code'], r['icao_code'] or r['gps_code'], r['name'], r['municipality'], r['iso_country'], round(float(r['latitude_deg']), 4), round(float(r['longitude_deg']), 4), 'L' if r['type'] == 'large_airport' else 'M'])
codes = {a[0] for a in air}
airlines = {}
for row in csv.reader(open(os.path.join(of, 'airlines.dat'), encoding='utf-8')):
    _id, name, alias, iata, icao, callsign, country, active = (row + [''] * 8)[:8]
    if icao and icao not in ('\\N', 'N/A', '') and active == 'Y':
        airlines[icao] = [iata if iata not in ('\\N', '-') else '', name, callsign if callsign != '\\N' else '', country]
routes = collections.defaultdict(set); deg = collections.Counter()
for row in csv.reader(open(os.path.join(of, 'routes.dat'), encoding='utf-8')):
    al, _aid, src, _sid, dst, _did, codeshare, stops = row[:8]
    if src in codes and dst in codes and stops == '0':
        routes[al].add((src, dst)); deg[src] += 1; deg[dst] += 1
top = sorted(routes, key=lambda a: -len(routes[a]))[:80]
os.makedirs(out, exist_ok=True)
json.dump({'source': 'OurAirports (public domain), large and medium airports with scheduled service', 'url': 'https://ourairports.com/data/', 'cols': ['iata', 'icao', 'name', 'city', 'country', 'lat', 'lon', 'size'], 'rows': sorted(air)}, open(os.path.join(out, 'airports.json'), 'w'), separators=(',', ':'))
json.dump({'source': 'OpenFlights route database (ODbL 1.0) — routes as of June 2014, nonstop only; historical, not current schedules', 'url': 'https://openflights.org/data.php', 'airlines': {k: sorted(map(list, routes[k])) for k in top}, 'degree': dict(deg)}, open(os.path.join(out, 'routes.json'), 'w'), separators=(',', ':'))
json.dump({'source': 'OpenFlights airline database (ODbL 1.0), active airlines keyed by ICAO code', 'url': 'https://openflights.org/data.php', 'cols': ['iata', 'name', 'callsign', 'country'], 'byIcao': airlines}, open(os.path.join(out, 'airlines.json'), 'w'), separators=(',', ':'))
print(len(air), 'airports;', len(airlines), 'airlines;', len(top), 'route sets')
