"""Vytvoří public/geo/*.json: zastávky, obchody a fakulty pro výpočet vzdáleností.

Zdroj: Overture Maps (zastávky pocházejí z OpenStreetMap). Spuštění jednou za čas:
    pip install pyarrow shapely && python scripts/geo.py 2026-12-16.0
Číslo je vydání dat, seznam je na https://docs.overturemaps.org/release/.
"""
import json
import re
import sys
from pathlib import Path

import pyarrow.dataset as ds
import pyarrow.fs as fs
from shapely import wkb

RELEASE = sys.argv[1]
OUT = Path(__file__).parent.parent / 'public' / 'geo'
# západ, jih, východ, sever
CITIES = {'Brno': (16.42, 49.10, 16.73, 49.30), 'Olomouc': (17.17, 49.54, 17.34, 49.65)}
CHAINS = re.compile(r'\b(Lidl|Albert|Billa|Kaufland|Tesco|Penny|Globus|Coop|Brněnka|Hruška|Žabka)\b', re.I)
SCHOOLS = {
    'Brno': [
        ['MU', 'kampus Bohunice', 49.1777, 16.5700], ['MU', 'ESF', 49.1934, 16.5773], ['MU', 'PrávF', 49.2083, 16.5924],
        ['MU', 'FI', 49.2099, 16.5989], ['MU', 'PřF', 49.2043, 16.5979], ['MU', 'FF', 49.2003, 16.5986],
        ['MU', 'FSS', 49.1972, 16.6024], ['MU', 'PdF', 49.1861, 16.5989],
        ['VUT', 'FEKT', 49.2272, 16.5742], ['VUT', 'FAST', 49.2066, 16.5924], ['VUT', 'FIT', 49.2262, 16.5969],
        ['VUT', 'FaVU', 49.1982, 16.5924], ['VUT', 'FA', 49.1868, 16.5938], ['VUT', 'FP', 49.2310, 16.5733],
        ['VUT', 'FCH', 49.2319, 16.5782],
        ['MENDELU', 'Zemědělská', 49.2102, 16.6155], ['VETUNI', 'Palackého', 49.2175, 16.5970],
        ['JAMU', 'Beethovenova', 49.1961, 16.6104], ['UNOB', 'Šumavská', 49.2140, 16.5980], ['UNOB', 'Kounicova', 49.2076, 16.5951],
    ],
    'Olomouc': [
        ['UP', 'PřF', 49.5924, 17.2631], ['UP', 'PF', 49.5904, 17.2624], ['UP', 'FF', 49.5949, 17.2598],
        ['UP', 'PdF', 49.5958, 17.2647], ['UP', 'CMTF', 49.5948, 17.2549], ['UP', 'LF a FZV', 49.5863, 17.2366],
        ['UP', 'FTK', 49.5945, 17.2139],
    ],
}

s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')
field = ds.field


def rows(path, columns, box, extra):
    west, south, east, north = box
    where = (field('bbox', 'xmin') > west) & (field('bbox', 'xmax') < east) & (field('bbox', 'ymin') > south) & (field('bbox', 'ymax') < north) & extra
    data = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/{path}/', filesystem=s3, format='parquet')
    for r in data.to_table(columns=['geometry', 'names', *columns], filter=where).to_pylist():
        name = (r['names'] or {}).get('primary')
        if name:
            p = wkb.loads(r['geometry']).representative_point()
            yield name, round(p.y, 4), round(p.x, 4), r


def unique(points):
    """Obě strany ulice a sloupky jedné zastávky leží u sebe, stačí jeden bod na každých asi 50 metrů."""
    seen = {}
    for name, lat, lng in points:
        seen.setdefault((name, round(lat * 2000), round(lng * 1400)), [name, lat, lng])
    return sorted(seen.values())


for city, box in CITIES.items():
    tram, bus = [], []
    for name, lat, lng, r in rows('theme=base/type=infrastructure', ['class', 'source_tags'], box, field('subtype') == 'transit'):
        tags = dict(r['source_tags'] or [])
        if tags.get('tram') == 'yes' or tags.get('railway') == 'tram_stop':
            tram.append((name, lat, lng))
        if tags.get('bus') == 'yes' or tags.get('trolleybus') == 'yes' or tags.get('highway') == 'bus_stop':
            bus.append((name, lat, lng))
    shop = []
    for name, lat, lng, r in rows('theme=places/type=place', ['taxonomy', 'confidence', 'operating_status'], box, field('confidence') > 0.6):
        chain = CHAINS.search(name)
        kind = (r['taxonomy'] or {}).get('primary')
        if chain and kind in ('grocery_store', 'convenience_store') and r['operating_status'] in (None, 'open'):
            shop.append((chain[1].capitalize(), lat, lng))
    data = {'tram': unique(tram), 'bus': unique(bus), 'shop': unique(shop), 'school': SCHOOLS[city]}
    (OUT / f'{city.lower()}.json').write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(city, {k: len(v) for k, v in data.items()})
