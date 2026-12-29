// 화면과 무관한 계산. 브라우저와 node 테스트가 함께 쓴다.
const DAYS = '일월화수목금토';
// shortcut: 2027년까지의 공휴일만 들어 있음, 2028년 일정이 필요해지면 추가
const HOLIDAYS = new Set(['2026-12-25', '2027-01-01', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-05', '2027-05-13', '2027-06-06', '2027-08-15', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-03', '2027-10-04', '2027-10-09', '2027-10-11', '2027-12-25', '2027-12-27']);
const toMin = s => +s.slice(0, 2) * 60 + +s.slice(3);
const toHM = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

// iso(YYYY-MM-DD)에 여는지. s: open | closed | unknown
function openOn(p, iso) {
  if (!p.hrs) return { s: 'unknown', txt: '시간 확인 필요' };
  const day = DAYS[new Date(iso + 'T00:00').getDay()];
  if (HOLIDAYS.has(iso)) return p.hol ? { s: 'closed', txt: '공휴일 휴무' } : { s: 'unknown', txt: '공휴일이라 확인 필요' };
  const h = p.hrs.find(x => x[0].includes(day));
  if (!h) return { s: 'closed', txt: day + '요일 휴무' };
  if (!h[1]) return { s: 'open', txt: '문 여는 날, 시간 확인 필요' };
  const to = toMin(h[2]);
  return { s: 'open', txt: h[1] + '~' + h[2], from: toMin(h[1]), to, last: p.last ? toMin(p.last) : to };
}

// 나이가 맞는지. 정보가 없으면 null
const fits = (p, m) => m == null || (p.age && !p.soft ? m >= p.age[0] && m <= p.age[1] : null);
const costFor = (p, m) => m != null && m < 36 && p.u36 != null ? p.u36 : p.cost;

// 정해진 순서대로 도착과 출발 시각을 계산한다. stops: [{p, stay}], travel(a, b): 분
function schedule(stops, { base, start, iso, month, travel }) {
  let t = start, prev = base, drive = 0, bad = 0;
  const rows = stops.map(({ p, stay }) => {
    const go = travel(prev, p.id), o = openOn(p, iso), warn = [];
    drive += go; t += go; prev = p.id;
    let wait = 0;
    if (o.from != null && t < o.from) { wait = o.from - t; t = o.from; }
    const at = t;
    if (o.s === 'closed') { warn.push(o.txt); bad += 1000; }
    else if (o.last != null && at >= o.last) { warn.push('입장 마감(' + toHM(o.last) + ') 뒤에 도착'); bad += 500; }
    else if (o.to != null && at + stay > o.to) { warn.push(toHM(o.to) + '에 문을 닫아 머무는 시간이 줄어듦'); bad += at + stay - o.to; }
    if (o.s === 'unknown' || o.s === 'open' && o.from == null) warn.push(o.txt);
    if (fits(p, month) === false) warn.push('아이 나이와 맞지 않음');
    if (wait) warn.push('문 열 때까지 ' + wait + '분 대기');
    bad += wait;
    // 점심(11:00~14:00)을 벗어난 식당은 뒤로 민다
    if (p.k === 'eat') bad += Math.max(0, 660 - at, at - 840);
    t += stay;
    return { p, stay, go, at, end: t, warn };
  });
  const back = stops.length ? travel(prev, base) : 0;
  return { rows, back, home: t + back, drive: drive + back, score: drive + back + bad };
}

// 모든 순서를 비교해 가장 나은 순서를 고른다(최대 7곳, 5040가지)
function bestOrder(stops, opt) {
  let best = stops, score = schedule(stops, opt).score;
  const walk = (done, rest) => {
    if (!rest.length) { const s = schedule(done, opt).score; if (s < score) { score = s; best = done; } return; }
    rest.forEach((x, i) => walk([...done, x], rest.filter((_, j) => j !== i)));
  };
  walk([], stops);
  return best;
}
// 코스를 주소의 # 뒤에 담는다. 이 자리는 영문, 숫자, 하이픈만 안전하다.
// 기준지는 번호로 담으므로 build_map.py 의 BASES 순서를 바꾸면 예전 링크의 기준지가 달라진다.
const packCourse = (c, bases) => ['c', c.date.replace(/-/g, ''), c.start.replace(':', ''), bases.indexOf(c.base), c.month ?? 'x', ...c.stops.map(x => x.id + '-' + x.stay)].join('--');

// 링크는 누구나 고칠 수 있으므로 모든 값을 검사한다. 쓸 수 없으면 null, 빠진 장소 수는 lost
function unpackCourse(hash, bases, months, usable) {
  const [tag, d = '', t = '', b = '', m, ...rest] = hash.replace(/^#/, '').split('--');
  const date = d.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3'), time = new Date(date + 'T00:00Z');
  if (tag !== 'c' || !/^\d{4}-\d\d-\d\d$/.test(date) || isNaN(time) || time.toISOString().slice(0, 10) !== date) return null;
  if (!/^([01]\d|2[0-3])[0-5]\d$/.test(t) || !/^\d+$/.test(b) || !bases[b] || m !== 'x' && !months.includes(m)) return null;
  const stops = [];
  for (const r of rest) {
    const [, id, stay] = r.match(/^(.+)-(30|60|90|120|150|180)$/) || [];
    if (id && usable(id) && stops.length < 7 && !stops.some(x => x.id === id)) stops.push({ id, stay: +stay });
  }
  return stops.length ? { date, start: t.slice(0, 2) + ':' + t.slice(2), base: bases[b], month: m === 'x' ? null : +m, stops, lost: rest.length - stops.length } : null;
}
if (typeof module !== 'undefined') module.exports = { openOn, fits, costFor, schedule, bestOrder, packCourse, unpackCourse, toMin, toHM };
