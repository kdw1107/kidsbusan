// 로그인과 저장한 코스. 비밀번호는 Firebase 가 암호화해 보관하며 이 코드와 관리자는 볼 수 없다.
// cfg: Firebase 웹 설정. 화면에 드러나도 되는 값이며 자료는 firestore.rules 가 지킨다
// app.current(): { name, c } 지금 짠 코스 또는 null, app.open(c): 코스 열기
function startAccount(cfg, app) {
  const $ = id => document.getElementById(id), dlg = $('account'), body = $('acc-body'), btn = $('open-account');
  const LOGGED = 'kidsbusan-login';
  const clean = s => s.trim().toLowerCase();
  let auth = null, user = null, admin = false, mode = 'login';
  btn.hidden = false;

  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.append(s); });
  // 처음 열 때나 전에 로그인한 기기에서만 내려받는다
  let loading = null;
  const load = () => loading ||= (async () => {
    await script('vendor/firebase-app-compat.js'); await script('vendor/firebase-auth-compat.js');
    auth = firebase.initializeApp(cfg).auth(); auth.languageCode = 'ko';
    await new Promise(ok => auth.onAuthStateChanged(async u => {
      user = u; admin = false;
      btn.textContent = u ? '내 코스' : '로그인';
      try { u ? localStorage.setItem(LOGGED, '1') : localStorage.removeItem(LOGGED); } catch {}
      if (u) admin = await db('GET', 'admins/' + u.uid).then(() => true, () => false);
      if (user === u && dlg.open) draw(null, true);
      ok();
    }));
  })().catch(e => { loading = null; throw e; });

  async function db(method, path, data) {
    const r = await fetch(`https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/${path}`, {
      method, headers: user ? { Authorization: 'Bearer ' + await user.getIdToken() } : {},
      body: data && JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, { stringValue: v }])) }) });
    if (!r.ok) throw Object.assign(new Error('db'), { code: r.status });
    return r.json();
  }
  // shortcut: 한 번에 100개까지만 읽음, 한 사람이 코스를 100개 넘게 저장하게 되면 다음 쪽 읽기를 추가
  const list = async path => ((await db('GET', path + '?pageSize=100')).documents || []).map(d => ({ id: d.name.split('/').pop(), at: d.createTime, ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, v.stringValue])) })).sort((a, b) => a.at < b.at ? 1 : -1);

  const WHY = {
    'auth/email-already-in-use': '이미 가입한 이메일입니다. 로그인하거나 비밀번호 초기화를 요청해 주세요.',
    'auth/invalid-email': '이메일 주소를 확인해 주세요.', 'auth/missing-email': '이메일 주소를 확인해 주세요.',
    'auth/weak-password': '더 긴 비밀번호를 써 주세요.', 'auth/password-does-not-meet-requirements': '비밀번호 조건에 맞지 않습니다. 8자 이상, 영문과 숫자를 함께 써 주세요.',
    'auth/too-many-requests': '시도가 너무 많아 잠시 막혔습니다. 몇 분 뒤에 다시 해 주세요.',
    'auth/network-request-failed': '인터넷 연결을 확인해 주세요.', 'auth/user-disabled': '사용이 중지된 계정입니다. 관리자에게 문의해 주세요.' };
  for (const c of ['wrong-password', 'user-not-found', 'invalid-credential', 'invalid-login-credentials']) WHY['auth/' + c] = '이메일이나 비밀번호가 맞지 않습니다.';
  const tell = (t, bad) => { $('acc-msg').textContent = t; $('acc-msg').className = bad ? 'warn' : 'note'; };
  // 처리하는 동안 버튼을 잠가 두 번 눌리지 않게 한다
  async function run(el, fn) {
    if (el.disabled) return;
    el.disabled = true; tell('처리하고 있습니다.');
    try { tell(await fn() || ''); } catch (e) { console.warn(e.code || e); tell(WHY[e.code] || (e.code === 403 ? '권한이 없거나 저장 형식이 맞지 않습니다.' : '처리하지 못했습니다. 인터넷 연결을 확인하고 다시 해 주세요.'), true); }
    el.disabled = false;
  }
  const pw = (id, label, kind) => `<label>${label}<input id="${id}" type="password" autocomplete="${kind}" required${kind === 'new-password' ? ' minlength="8" maxlength="100"' : ''}></label>`;
  const email = '<label>이메일<input id="acc-email" type="email" autocomplete="username" maxlength="100" required></label>';
  const strong = p => p.length >= 8 && /[a-z]/i.test(p) && /\d/.test(p);
  const confirmPw = p => user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, p));
  // 새 비밀번호 두 칸을 검사한다
  const newPw = () => { const p = $('acc-new').value; if (!strong(p)) throw { code: 'auth/password-does-not-meet-requirements' }; if (p !== $('acc-new2').value) throw { code: 'mismatch' }; return p; };
  WHY.mismatch = '두 비밀번호가 서로 다릅니다.';

  const VIEWS = {
    login: { title: '로그인', html: () => `<form>${email}${pw('acc-pw', '비밀번호', 'current-password')}<button class="go">로그인</button></form><div class="acts"><button data-go="join">회원가입</button><button data-go="forgot">비밀번호를 잊었어요</button></div><p class="note">로그인하지 않아도 지도와 코스 짜기는 그대로 쓸 수 있습니다. 로그인하면 코스를 저장해 다른 기기에서도 볼 수 있습니다.</p>`,
      send: async () => { await auth.signInWithEmailAndPassword(clean($('acc-email').value), $('acc-pw').value); } },
    join: { title: '회원가입', html: () => `<form>${email}${pw('acc-new', '비밀번호 (8자 이상, 영문과 숫자)', 'new-password')}${pw('acc-new2', '비밀번호 한 번 더', 'new-password')}
      <div class="note terms"><b>개인정보 수집과 이용</b><br>항목: 이메일, 암호화한 비밀번호, 저장한 코스(이름, 날짜, 아이 나이대, 장소)<br>목적: 로그인과 코스 저장<br>보관: 탈퇴할 때까지. 탈퇴하면 바로 지웁니다<br>처리 위탁과 국외 처리: Google Firebase(로그인 정보는 미국 서버에서 처리)<br>동의하지 않아도 로그인 없이 쓸 수 있습니다.</div>
      <label class="check"><input id="acc-ok" type="checkbox" required>만 14세 이상이며 위 내용에 동의합니다</label><button class="go">가입하기</button></form><div class="acts"><button data-go="login">로그인으로</button></div>`,
      send: async () => { const c = await auth.createUserWithEmailAndPassword(clean($('acc-email').value), newPw()); await c.user.sendEmailVerification().catch(e => console.warn(e)); return '가입했습니다. 이메일 주소가 맞는지 확인하는 메일을 보냈습니다.'; } },
    forgot: { title: '비밀번호 초기화 요청', html: () => `<p class="note">관리자가 본인인지 확인한 뒤 승인하면, 가입한 이메일로 새 비밀번호를 정하는 링크가 갑니다. 관리자는 비밀번호를 볼 수 없습니다.</p><form>${email}<button class="go">초기화 요청하기</button></form><div class="acts"><button data-go="login">로그인으로</button></div>`,
      send: async () => { const m = clean($('acc-email').value); try { await db('POST', 'resetRequests?documentId=' + encodeURIComponent(m), { email: m }); } catch (e) { if (e.code !== 409) throw e; } return '요청을 남겼습니다. 관리자에게 직접 연락해 본인임을 알려 주세요.'; } },
    mine: { title: '내 코스', html: () => `<p class="note" id="acc-who"></p><form><label>지금 코스 이름<input id="acc-name" maxlength="40" required></label><button class="go">지금 코스 저장</button></form><p class="note" id="acc-none" hidden>코스 짜기에서 장소를 담으면 여기에 저장할 수 있습니다.</p><ul id="acc-list"></ul>
      <div class="acts">${admin ? '<button data-go="admin">관리자</button>' : ''}<button data-go="change">비밀번호 변경</button><button data-go="leave">탈퇴</button><button id="acc-out">로그아웃</button></div>`,
      ready: async () => {
        const now = app.current(); $('acc-who').textContent = user.email; body.querySelector('form').hidden = !now; $('acc-none').hidden = !!now; $('acc-name').value = now?.name || '';
        await rows(`users/${user.uid}/courses`, '저장한 코스가 없습니다.', x => x.name, [['열기', x => { dlg.close(); app.open(x.c); }], ['삭제', async x => { await db('DELETE', `users/${user.uid}/courses/${x.id}`); await VIEWS.mine.ready(); return `'${x.name}' 코스를 지웠습니다.`; }]]);
      },
      send: async () => { const name = $('acc-name').value.trim(); if (!name) return '코스 이름을 적어 주세요.'; await db('POST', `users/${user.uid}/courses`, { name, c: app.current().c }); await VIEWS.mine.ready(); return '저장했습니다.'; } },
    change: { title: '비밀번호 변경', html: () => `<form>${pw('acc-pw', '지금 비밀번호', 'current-password')}${pw('acc-new', '새 비밀번호 (8자 이상, 영문과 숫자)', 'new-password')}${pw('acc-new2', '새 비밀번호 한 번 더', 'new-password')}<button class="go">바꾸기</button></form><div class="acts"><button data-go="mine">돌아가기</button></div>`,
      send: async () => { const p = newPw(); await confirmPw($('acc-pw').value); await user.updatePassword(p); draw('mine'); return '비밀번호를 바꿨습니다.'; } },
    leave: { title: '탈퇴', html: () => `<p class="note">계정과 저장한 코스를 모두 지웁니다. 되돌릴 수 없습니다.</p><form>${pw('acc-pw', '비밀번호', 'current-password')}<button class="go">탈퇴하기</button></form><div class="acts"><button data-go="mine">돌아가기</button></div>`,
      send: async () => {
        await confirmPw($('acc-pw').value); const path = `users/${user.uid}/courses`;
        for (let l; (l = await list(path)).length;) await Promise.all(l.map(x => db('DELETE', `${path}/${x.id}`)));
        await user.delete(); return '탈퇴했습니다. 저장한 코스도 모두 지웠습니다.';
      } },
    admin: { title: '관리자 인증', html: () => `<p class="note">초기화 요청을 보려면 관리자 비밀번호를 다시 입력하세요. 10분 동안 유지됩니다.</p><form>${pw('acc-pw', '관리자 비밀번호', 'current-password')}<button class="go">인증하기</button></form><div class="acts"><button data-go="mine">돌아가기</button></div>`,
      send: async () => { await confirmPw($('acc-pw').value); await user.getIdToken(true); draw('requests'); } },
    requests: { title: '비밀번호 초기화 요청', html: () => '<p class="note">요청한 사람에게 직접 연락해 본인이 맞는지 확인한 뒤 승인하세요. 승인하면 그 이메일로 링크가 가고, 새 비밀번호는 본인만 압니다.</p><ul id="acc-list"></ul><div class="acts"><button data-go="mine">돌아가기</button></div>',
      ready: () => rows('resetRequests', '남은 요청이 없습니다.', x => `${x.email} (${new Date(x.at).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })})`, [
        ['본인 확인함, 승인', async x => { await auth.sendPasswordResetEmail(x.email); await db('DELETE', 'resetRequests/' + encodeURIComponent(x.id)); await VIEWS.requests.ready(); return `${x.email} 주소로 링크를 보냈습니다. 가입한 이메일이 아니면 메일이 가지 않습니다.`; }],
        ['거절', async x => { await db('DELETE', 'resetRequests/' + encodeURIComponent(x.id)); await VIEWS.requests.ready(); return '요청을 지웠습니다.'; }]]) } };

  // 남이 쓴 글자가 들어오므로 textContent 로만 넣는다
  async function rows(path, none, label, acts) {
    const l = await list(path), ul = $('acc-list'); if (!ul) return;
    ul.replaceChildren(...l.map(x => {
      const li = document.createElement('li'), b = document.createElement('b'), box = document.createElement('div');
      b.textContent = label(x); box.className = 'acts';
      for (const [t, fn] of acts) { const e = document.createElement('button'); e.textContent = t; e.setAttribute('aria-label', `${label(x)} ${t}`); e.onclick = () => run(e, () => fn(x)); box.append(e); }
      li.append(b, box); return li;
    }));
    if (!l.length) { const p = document.createElement('li'); p.className = 'note'; p.textContent = none; ul.append(p); }
  }
  // keep: 방금 띄운 안내를 지우지 않는다
  function draw(m, keep) {
    mode = m || mode;
    if (!user && !['login', 'join', 'forgot'].includes(mode)) mode = 'login';
    if (user && ['login', 'join', 'forgot'].includes(mode)) mode = 'mine';
    const v = VIEWS[mode]; $('acc-title').textContent = v.title; body.innerHTML = v.html(); if (!keep) tell('');
    v.ready?.().catch(e => { console.warn(e); tell(e.code === 403 && mode === 'requests' ? '인증 시간이 지났습니다. 돌아가서 다시 인증해 주세요.' : '목록을 불러오지 못했습니다.', true); });
    body.querySelector('input')?.focus();
  }
  body.addEventListener('submit', ev => { ev.preventDefault(); run(ev.target.querySelector('.go'), VIEWS[mode].send); });
  body.addEventListener('click', ev => { if (ev.target.dataset.go) draw(ev.target.dataset.go); if (ev.target.id === 'acc-out') run(ev.target, () => auth.signOut()); });
  $('acc-close').onclick = () => dlg.close();
  btn.onclick = async () => { dlg.showModal(); $('acc-title').textContent = '로그인'; body.replaceChildren(); tell('불러오는 중입니다.'); try { await load(); draw(user ? 'mine' : 'login'); } catch (e) { console.warn(e); tell('로그인 기능을 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.', true); } };
  let was = null; try { was = localStorage.getItem(LOGGED); } catch {}
  if (was) load().catch(e => console.warn(e));
}
