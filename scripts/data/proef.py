"""Eén bronaanvraag voor vier runners; controleer daarna de naden."""
import hashlib
import json
import struct
import sys
import time
import urllib.request
from pathlib import Path

KEY = 'Copernicus_DSM_COG_10_N13_00_W082_00_DEM'
URL = f'https://copernicus-dem-30m.s3.amazonaws.com/{KEY}/{KEY}.tif'
ROOT = Path('dist/proef')


def download():
    target = ROOT / 'bron' / '13.tif'
    target.parent.mkdir(parents=True, exist_ok=True)
    start = time.monotonic()
    with urllib.request.urlopen(URL, timeout=45) as response:
        data = response.read(2_000_000)
    if hashlib.sha256(data).hexdigest() != '42d5e95b9b994d3280415c5e9171a5da5d81fd42a70271a03122b0b2e5f5de9e':
        raise ValueError('onbekende DEM-versie; controleer bron')
    target.write_bytes(data)
    (target.parent / 'bron.txt').write_text(URL + '\n' + next(
        line for line in Path('README.md').read_text().splitlines() if '`data/san-andres/hoogte.bin`' in line
    ).split('|', 2)[2])
    print(URL, len(data), time.monotonic()-start)


def check():
    grids = []
    for i in range(4):
        folder = ROOT / f'tegel-{i}'
        meta = json.loads((folder / 'hoogte.json').read_text())
        assert meta['tegel'] == i and meta['bron'] and meta['licentie']
        raw = (folder / 'hoogte.bin').read_bytes()
        assert len(raw) == meta['bytes'] == 193 * 257 * 2
        grids.append(list(struct.iter_unpack('<193h', raw)))
    for a, b in [(0, 1), (2, 3)]:
        assert all(left[-1] == right[0] for left, right in zip(grids[a], grids[b]))
    for a, b in [(0, 2), (1, 3)]:
        assert grids[a][-1] == grids[b][0]
    peak = max(max(row) for grid in grids for row in grid) / 10
    assert 300 < peak < 400, peak
    print('Vier naden gelijk; top (m):', peak)


{'download': download, 'check': check}[sys.argv[1]]()
