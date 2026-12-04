"""Build public/air/data/aircraft.json from OpenAP (https://github.com/TUDelft-CNS-ATM/openap, LGPL-3.0).
Takes aircraft properties, engine options, clean drag polars and fuel-flow model coefficients, and the matching rows of
the OpenAP engine table (derived from the ICAO Aircraft Engine Emissions Databank).
Usage: python3 tools/air/build_openap.py <openap repo dir> <out json>"""
import csv, json, os, subprocess, sys, yaml
repo, out = sys.argv[1:3]; d = os.path.join(repo, 'openap', 'data')
commit = subprocess.run(['git', '-C', repo, 'log', '-1', '--format=%H %cs'], capture_output=True, text=True).stdout.split()
engines = {r['name'].upper(): r for r in csv.DictReader(open(os.path.join(d, 'engine', 'engines.csv')))}
fuel = {r['typecode'].lower(): r for r in csv.DictReader(open(os.path.join(d, 'fuel', 'fuel_models.csv')))}
syn = {r['orig']: r['new'] for r in csv.DictReader(open(os.path.join(d, 'aircraft', '_synonym.csv')))}
num = lambda x: None if x in (None, '') else float(x)
types, used = {}, set()
for f in sorted(os.listdir(os.path.join(d, 'aircraft'))):
    if not f.endswith('.yml'): continue
    tc = f[:-4]; a = yaml.safe_load(open(os.path.join(d, 'aircraft', f)))
    eng = a.get('engine') or {}; opts = eng.get('options') or []
    opts = list(opts.values()) if isinstance(opts, dict) else list(opts)
    pol = os.path.join(d, 'dragpolar', f)
    clean = (yaml.safe_load(open(pol)).get('clean') if os.path.exists(pol) else None) or a.get('drag') or {}
    deng = str(eng.get('default') or '').upper()
    for e in set([deng] + [str(o).upper() for o in opts]): used.add(e)
    fm = fuel.get(tc)
    types[tc.upper()] = {
        'name': a.get('aircraft'), 'mtow': a.get('mtow'), 'mlw': a.get('mlw'), 'oew': a.get('oew'), 'mfc': a.get('mfc'), 'mmo': a.get('mmo'), 'ceiling': a.get('ceiling'),
        'pax': a.get('pax'), 'cruise': a.get('cruise'), 'wing': {'area': (a.get('wing') or {}).get('area'), 'span': (a.get('wing') or {}).get('span')},
        'engine': {'type': eng.get('type'), 'number': eng.get('number'), 'default': deng, 'options': sorted(set(str(o).upper() for o in opts)) or [deng]},
        'drag': {'cd0': clean.get('cd0'), 'k': clean.get('k')} if clean.get('cd0') else None,
        'fuel': {'c1': float(fm['c1']), 'c2': float(fm['c2']), 'c3': float(fm['c3']), 'engine': fm['engine_type'].upper()} if fm else None,
    }
    if fm: used.add(fm['engine_type'].upper())
fd = fuel['default']; used_eng = {}
for e in sorted(used):
    r = engines.get(e)
    if r: used_eng[e] = {'manufacturer': r['manufacturer'], 'type': r['type'], 'bpr': num(r['bpr']), 'max_thrust': num(r['max_thrust']), 'ff_to': num(r['ff_to']), 'ff_co': num(r['ff_co']), 'ff_app': num(r['ff_app']), 'ff_idl': num(r['ff_idl']), 'fuel_lto': num(r['fuel_lto'])}
json.dump({'source': 'OpenAP aircraft performance model — TU Delft (LGPL-3.0)', 'url': 'https://github.com/TUDelft-CNS-ATM/openap', 'commit': commit[0] if commit else '', 'commitDate': commit[1] if len(commit) > 1 else '',
           'types': types, 'synonyms': {k.upper(): v.upper() for k, v in syn.items()}, 'engines': used_eng,
           'defaultFuel': {'c1': float(fd['c1']), 'c2': float(fd['c2']), 'c3': float(fd['c3'])}}, open(out, 'w'), separators=(',', ':'))
print(len(types), 'types;', len(used_eng), 'engines of', len(used))
