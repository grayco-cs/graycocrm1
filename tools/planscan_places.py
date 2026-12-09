#!/usr/bin/env python3
"""tools/planscan_places.py — patch PLANSCAN: builds netlify/functions/_lib/planscan-places.json, the list of every incorporated
city / town and every county within 150 miles of Memphis TN, Little Rock AR or Nashville TN, with its point and population.

Inputs (public U.S. Census Bureau files, downloaded by hand; not kept in the repository):
  2023_Gaz_place_national.txt     www2.census.gov/geo/docs/maps-data/data/gazetteer/2023_Gazetteer/
  2023_Gaz_counties_national.txt  (same folder)
  sub-est2023.csv                 www2.census.gov/programs-surveys/popest/datasets/2020-2023/cities/totals/
Usage: python3 tools/planscan_places.py <dir with the three files> [out.json]
Only incorporated places (FUNCSTAT A, not a CDP) and counties. The distance is to the place's internal point (great circle).
"""
import csv, json, math, os, sys

METROS = [('memphis', 'Memphis', 35.1495, -90.0490), ('littlerock', 'Little Rock', 34.7465, -92.2896), ('nashville', 'Nashville', 36.1627, -86.7816)]
RADIUS = 150.0
FIPS = {'01': 'AL', '05': 'AR', '13': 'GA', '17': 'IL', '18': 'IN', '21': 'KY', '22': 'LA', '28': 'MS', '29': 'MO', '40': 'OK', '47': 'TN', '48': 'TX'}
SUFFIX = [' metropolitan government (balance)', ' city (balance)', ' unified government (balance)', ' metro township', ' city', ' town', ' village']


def miles(a, b, c, d):
    r = 3958.8
    p1, p2 = math.radians(a), math.radians(c)
    dp, dl = math.radians(c - a), math.radians(d - b)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def nearest(lat, lon):
    best = None
    for key, name, mlat, mlon in METROS:
        m = miles(lat, lon, mlat, mlon)
        if best is None or m < best[1]:
            best = (key, m)
    near = [k for k, n, a, b in METROS if miles(lat, lon, a, b) <= RADIUS]
    return best, near


def clean_name(n):
    if n.startswith('Nashville-Davidson metropolitan government'):   # Metro Nashville (the consolidated city-county's balance)
        return 'Nashville'
    for s in SUFFIX:
        if n.endswith(s):
            return n[: -len(s)]
    return n


def main():
    src = sys.argv[1]
    out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), '..', 'netlify', 'functions', '_lib', 'planscan-places.json')
    pop_place, pop_county = {}, {}
    with open(os.path.join(src, 'sub-est2023.csv'), encoding='latin-1') as f:
        for r in csv.DictReader(f):
            if r['SUMLEV'] == '162':
                pop_place[r['STATE'] + r['PLACE']] = int(r['POPESTIMATE2023'] or 0)
            elif r['SUMLEV'] == '050':
                pop_county[r['STATE'] + r['COUNTY']] = int(r['POPESTIMATE2023'] or 0)
    rows = []

    def add(kind, geoid, st, name, lat, lon, pop):
        best, near = nearest(lat, lon)
        if not near:
            return
        slug = ''.join(ch if ch.isalnum() else '-' for ch in name.lower()).strip('-')
        while '--' in slug:
            slug = slug.replace('--', '-')
        rows.append({'id': st.lower() + '-' + ('co-' if kind == 'county' else '') + slug, 'name': name, 'kind': kind, 'st': st, 'geoid': geoid,
                     'lat': round(lat, 4), 'lon': round(lon, 4), 'pop': pop, 'metro': best[0], 'mi': round(best[1]), 'near': near})

    with open(os.path.join(src, '2023_Gaz_place_national.txt'), encoding='latin-1') as f:
        for r in csv.DictReader(f, delimiter='\t'):
            r = {k.strip(): (v or '').strip() for k, v in r.items()}
            if r['USPS'] not in FIPS.values() or r['FUNCSTAT'] not in ('A', 'F') or r['LSAD'] == '57':
                continue
            add('city', r['GEOID'], r['USPS'], clean_name(r['NAME']), float(r['INTPTLAT']), float(r['INTPTLONG']), pop_place.get(r['GEOID'], 0))
    with open(os.path.join(src, '2023_Gaz_counties_national.txt'), encoding='latin-1') as f:
        for r in csv.DictReader(f, delimiter='\t'):
            r = {k.strip(): (v or '').strip() for k, v in r.items()}
            if r['USPS'] not in FIPS.values():
                continue
            add('county', r['GEOID'], r['USPS'], r['NAME'], float(r['INTPTLAT']), float(r['INTPTLONG']), pop_county.get(r['GEOID'], 0))
    seen = {}
    for r in rows:   # two places with one name in one state (rare): the GEOID makes the id unique
        if r['id'] in seen:
            r['id'] += '-' + r['geoid'][-5:]
        seen[r['id']] = 1
    rows.sort(key=lambda r: (-r['pop'], r['id']))
    doc = {'v': 1, 'radiusMiles': RADIUS, 'metros': [{'key': k, 'name': n, 'lat': a, 'lon': b} for k, n, a, b in METROS],
           'source': 'U.S. Census Bureau 2023 Gazetteer + Vintage 2023 population estimates', 'places': rows}
    with open(out, 'w') as f:
        f.write('{"v":1,"radiusMiles":%d,"metros":%s,"source":%s,"places":[\n' % (RADIUS, json.dumps(doc['metros'], separators=(',', ':')), json.dumps(doc['source'])))
        f.write(',\n'.join(json.dumps(r, separators=(',', ':')) for r in rows))
        f.write('\n]}\n')
    by = {}
    for r in rows:
        by.setdefault((r['st'], r['kind']), 0)
        by[(r['st'], r['kind'])] += 1
    print(len(rows), 'jurisdictions;', sorted(by.items()))


if __name__ == '__main__':
    main()
