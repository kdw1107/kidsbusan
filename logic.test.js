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

// 휴무 규칙
const s = (n, d) => L.openOn(D(n), d).s;
assert.equal(s('정관도서관', '2027-01-11'), 'closed'); // 둘째 월요일
assert.equal(s('정관도서관', '2027-01-04'), 'open');
assert.equal(s('바다Dream', '2027-01-26'), 'closed'); // 넷째 화요일
assert.equal(s('부산119', '2027-03-02'), 'closed'); // 삼일절 다음날
assert.equal(s('부산근현대', '2027-02-10'), 'closed'); // 월요일이 낀 설 연휴 다음날
assert.equal(s('부산근현대', '2027-05-06'), 'open'); // 어린이날(수) 다음날은 해당 없음
assert.equal(s('솔벗작은도서관', '2027-05-01'), 'closed'); // 노동절
r = L.schedule([{ p: P('fr-sealife'), stay: 60 }], { ...opt, start: 18 * 60 });
assert.match(r.rows[0].warn[0], /입장 마감\(18:00\)/);
assert.deepEqual(L.courseCost([{ p: P('fr-sealife'), stay: 60 }, { p: P('eat-matna'), stay: 60 }], 24), { won: 30000, unknown: 1 });

// 검색
for (const q of ['시민 공원', '시민공원', '키즈까페 시민공원', '부산시민공원 키즈카페']) assert.ok(L.matches(P('kc-citizen').n, q), q);
assert.ok(!L.matches(P('kc-citizen').n, '해운대'));

// 추천 코스: 닫힌 곳이 없고, 다시 고르면 다른 코스가 나온다
const mins = (a, b) => { const k = x => { const i = M.bases.findIndex(y => y[0] === x); return i < 0 ? M.bases.length + M.ids.indexOf(x) : i; }; return M.min[k(a)][k(b)]; };
const stayOf = { dl: 60, public: 90, private: 120, museum: 90, eat: 60, paid: 120, park: 60 };
for (const [base] of M.bases) for (const iso of ['2027-01-04', '2027-01-09', '2027-02-08']) {
  const o = { base, start: 570, iso, month: 30, travel: mins }, a = L.suggest(places, o, stayOf), b = L.suggest(places, o, stayOf, 1);
  assert.ok(a.length, base + iso);
  assert.ok(a.every(x => L.openOn(x.p, iso).s !== 'closed'));
  assert.notDeepEqual(a.map(x => x.p.id), b.map(x => x.p.id));
}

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
