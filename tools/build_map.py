"""Overture Maps 공개 데이터로 data/map.js 를 만든다.  pip install pyarrow shapely scipy
places.json 의 장소나 좌표를 바꾸면 다시 실행한다: python3 tools/build_map.py [캐시폴더]"""
import json, math, os, sys
import numpy as np
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq
import shapely
from scipy.sparse import csr_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REL = '2026-12-16.0'
WIDE, CITY = (128.3, 34.7, 129.8, 35.7), (128.72, 34.98, 129.32, 35.40)
BASES = [['부산시청', 35.17991, 129.07507], ['서면', 35.15780, 129.05920], ['부산역', 35.11529, 129.04168],
         ['해운대역', 35.16362, 129.1592], ['센텀시티', 35.16890, 129.13050], ['동래역', 35.20570, 129.07850],
         ['금정구청', 35.24281, 129.09219], ['화명동', 35.23240, 129.01080], ['사상구청', 35.15489, 128.99049],
         ['하단역', 35.10630, 128.96680], ['명지국제신도시', 35.09850, 128.92400], ['영도구청', 35.09117, 129.06787],
         ['경성대·부경대역', 35.13750, 129.10030], ['기장읍', 35.24480, 129.21840], ['정관신도시', 35.32300, 129.17800]]
# 신호 대기를 감안한 평균 속도(km/h)
SPEED = {'motorway': 75, 'trunk': 42, 'primary': 28, 'secondary': 24, 'tertiary': 20, 'unclassified': 18, 'residential': 14, 'living_street': 10, 'service': 10}
cache = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '.cache')
os.makedirs(cache, exist_ok=True)

def load(theme, typ, box, cols, classes=None):
    f = os.path.join(cache, f'{typ}-{box[0]}-{len(classes or [])}.parquet')
    if not os.path.exists(f):
        s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY'), tls_ca_file_path=os.environ.get('SSL_CERT_FILE', ''))
        q = (pc.field('bbox', 'xmin') < box[2]) & (pc.field('bbox', 'xmax') > box[0]) & (pc.field('bbox', 'ymin') < box[3]) & (pc.field('bbox', 'ymax') > box[1])
        if classes: q &= pc.field('class').isin(classes)
        pq.write_table(ds.dataset(f'overturemaps-us-west-2/release/{REL}/theme={theme}/type={typ}/', filesystem=s3).to_table(filter=q, columns=cols), f)
    return pq.read_table(f).to_pylist()

box = shapely.box(*WIDE)
def ints(cs): return [round((v - o) * 1e4) for x, y in cs for v, o in ((x, WIDE[0]), (y, WIDE[1]))]
def polys(rows, tol, area):
    g = shapely.union_all([shapely.make_valid(shapely.from_wkb(r['geometry'])) for r in rows if shapely.from_wkb(r['geometry']).geom_type.endswith('Polygon')])
    g = shapely.make_valid(g.intersection(box).simplify(tol))
    return [[ints(p.exterior.coords)] + [ints(h.coords) for h in p.interiors if shapely.Polygon(h).area > area] for p in shapely.get_parts(g) if p.geom_type == 'Polygon' and p.area > area]
def lines(rows, tol):
    g = shapely.line_merge(shapely.union_all([shapely.from_wkb(r['geometry']) for r in rows]).intersection(box))
    return [ints(p.simplify(tol).coords) for p in shapely.get_parts(g) if p.length > 0.002]

water = load('base', 'water', WIDE, ['subtype', 'class', 'geometry'])
land = load('base', 'land', WIDE, ['subtype', 'class', 'geometry'], ['wood', 'forest'])
MAJOR = ['motorway', 'trunk', 'primary']
major = load('transportation', 'segment', WIDE, ['class', 'geometry'], MAJOR)
city = [r for r in load('transportation', 'segment', CITY, ['class', 'geometry', 'connectors', 'access_restrictions'], list(SPEED)) if r['class'] in SPEED]
out = {
    'o': WIDE[:2], 'b': WIDE,
    'sea': polys([r for r in water if r['subtype'] in ('ocean', 'river', 'lake', 'reservoir')], 2e-4, 4e-6),
    'wood': polys(land, 5e-4, 3e-5),
    'r1': lines([r for r in major if r['class'] in ('motorway', 'trunk')], 3e-4),
    'r2': lines([r for r in major if r['class'] == 'primary'], 3e-4),
    'r3': lines([r for r in city if r['class'] in ('secondary', 'tertiary')], 2e-4),
}

# 도로망 그래프: 노드는 connector, 간선 비용은 분
ids, xy, E = {}, [], {}
def node(c, p):
    if c not in ids: ids[c] = len(xy); xy.append((p.x, p.y))
    return ids[c]
KX = 111.32 * math.cos(math.radians(35.17))
for r in city:
    g = shapely.from_wkb(r['geometry'])
    km = sum(math.hypot((b[0] - a[0]) * KX, (b[1] - a[1]) * 111.2) for a, b in zip(g.coords, g.coords[1:]))
    deny = {(a.get('when') or {}).get('heading') for a in r['access_restrictions'] or [] if a['access_type'] == 'denied' and not any((a.get('when') or {}).get(k) for k in ('mode', 'during', 'using', 'recognized', 'vehicle'))}
    cs = sorted(r['connectors'], key=lambda c: c['at'])
    for a, b in zip(cs, cs[1:]):
        i, j = (node(c['connector_id'], g.interpolate(c['at'], normalized=True)) for c in (a, b))
        w = max(km * (b['at'] - a['at']) / SPEED[r['class']] * 60, 1e-4)
        for u, v, h in ((i, j, 'forward'), (j, i, 'backward')):
            if h not in deny: E[u, v] = min(w, E.get((u, v), 1e9))
n = len(xy)
G = csr_matrix((list(E.values()), ([k[0] for k in E], [k[1] for k in E])), shape=(n, n))
lab = connected_components(G, connection='strong')[1]
big = np.bincount(lab).argmax()
ok = [i for i in range(n) if lab[i] == big]
tree = cKDTree([(xy[i][0] * KX, xy[i][1] * 111.2) for i in ok])
places = json.load(open(f'{ROOT}/data/places.json'))
pts = [(b[1], b[2]) for b in BASES] + [p['ll'] for p in places if p['ll']]
d, near = tree.query([(p[1] * KX, p[0] * 111.2) for p in pts])
assert max(d) < 0.6, '도로에서 600m 넘게 떨어진 좌표가 있다'
src = [ok[i] for i in near]
D = dijkstra(G, indices=src)[:, src]
assert D.max() < 180, '연결되지 않는 장소가 있다'
# 주차와 출차에 2분을 더한다
out.update(bases=BASES, ids=[p['id'] for p in places if p['ll']], min=[[0 if i == j else round(v) + 2 for j, v in enumerate(row)] for i, row in enumerate(D)])
dump = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
open(f'{ROOT}/data/map.js', 'w').write('// tools/build_map.py 가 만든 파일. 직접 고치지 않는다.\nwindow.MAP=' + dump(out) + ';\nwindow.PLACES=' + dump(places) + ';\n')
print({k: len(v) for k, v in out.items()}, os.path.getsize(f'{ROOT}/data/map.js') // 1024, 'KB', 'nodes', n, 'snap max km', round(max(d), 2))
name = [b[0] for b in BASES] + out['ids']
for a, b in ((0, 1), (0, 3), (0, 10), (0, 14), (2, 3)): print(name[a], '->', name[b], out['min'][a][b], '분')
