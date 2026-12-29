// 실행: node logic.test.js
const assert = require('assert'), L = require('./logic.js');
const places = require('./data/places.json');
const P = id => places.find(p => p.id === id);
global.window = {}; require('./data/map.js');
const M = window.MAP;

assert.equal(L.openOn(P('mu-sea'), '2026-12-28').s, 'closed'); // 월요일
assert.equal(L.openOn(P('mu-sea'), '2026-12-29').txt, '09:00~18:00');
assert.equal(L.openOn(P('mu-sea'), '2027-01-01').s, 'closed');
assert.equal(L.openOn(P('fr-sealife'), '2027-01-01').s, 'unknown');
assert.equal(L.openOn(P('cc-buk'), '2026-12-29').s, 'unknown');
const D = n => places.find(p => p.n.startsWith(n));
assert.equal(L.openOn(D('금정체육공원'), '2026-12-29').s, 'closed'); // 월·화 휴관
assert.equal(L.openOn(D('나르며'), '2026-12-27').s, 'closed'); // 일·월 휴관
assert.equal(L.openOn(D('부산시청 들락날락'), '2026-12-27').s, 'open');
assert.equal(L.openOn(D('부산시청 들락날락'), '2027-01-01').s, 'closed');
assert.equal(L.fits(P('mu-science'), 6), false);
assert.equal(L.fits(P('cc-buk'), 6), null);
assert.equal(L.costFor(P('fr-sealife'), 24), 30000);
assert.equal(L.costFor(P('fr-sealife'), 36), 55000);

const travel = () => 10, opt = { base: 'b', start: 600, iso: '2026-12-29', month: null, travel };
let r = L.schedule([{ p: P('kc-gupo'), stay: 90 }], opt);
assert.deepEqual([r.rows[0].at, r.rows[0].end, r.home, r.drive], [610, 700, 710, 20]);
r = L.schedule([{ p: P('mu-sea'), stay: 60 }], { ...opt, start: 1015 });
assert.match(r.rows[0].warn[0], /입장 마감/);
r = L.bestOrder([{ p: P('eat-matna'), stay: 60 }, { p: P('mu-sea'), stay: 90 }], opt);
assert.equal(r[0].p.id, 'mu-sea'); // 놀고 나서 점심

// 코스 링크: 모든 장소가 그대로 오가고, 잘못된 값은 걸러진다
const names = M.bases.map(b => b[0]), usable = id => !!P(id)?.ll, open = h => L.unpackCourse(h, names, ['6', '30'], usable);
for (const id of M.ids) {
  const c = { date: '2027-01-02', start: '09:30', base: '정관신도시', month: 30, stops: [{ id, stay: 90 }] }, h = L.packCourse(c, names);
  assert.match(h, /^[a-z0-9-]+$/);
  assert.deepEqual(open('#' + h), { ...c, lost: 0 });
}
assert.equal(open('#c--20270102--0930--0--x--kc-ami-60').month, null);
for (const h of ['', '#places', '#c', '#c--20270231--0930--0--x--kc-ami-60', '#c--20270102--2530--0--x--kc-ami-60', '#c--20270102--0930--99--x--kc-ami-60', '#c--20270102--0930--0--7--kc-ami-60', '#c--20270102--0930--0--x--nope-60', '#c--20270102--0930--0--x--kc-ami-999', '#c--20270102--0930--0--x--care-eunbi-60', '#c--20270102--0930--0--x']) assert.equal(open(h), null, h);
assert.equal(open('#c--20270102--0930--0--x--kc-ami-60--kc-ami-60--constructor-60').lost, 2);
assert.equal(open('#c--20270102--0930--0--x' + M.ids.slice(0, 9).map(i => `--${i}-60`).join('')).stops.length, 7);

// 데이터: id 중복 없음, 좌표가 부산 안, 이동 시간 표와 장소가 일치
assert.equal(new Set(places.map(p => p.id)).size, places.length);
assert.deepEqual(M.ids, places.filter(p => p.ll).map(p => p.id));
assert.deepEqual(window.PLACES, places, 'places.json 을 고친 뒤 build_map.py 를 다시 실행하세요');
for (const p of places) {
  if (p.ll) assert(p.ll[0] > 35 && p.ll[0] < 35.4 && p.ll[1] > 128.8 && p.ll[1] < 129.32, p.id);
  assert(!p.src || /^https?:\/\//.test(p.src), p.id);
  for (const h of p.hrs || []) assert(!h[1] || L.toMin(h[1]) < L.toMin(h[2]), p.id);
}
console.log('통과:', places.length + '곳');
