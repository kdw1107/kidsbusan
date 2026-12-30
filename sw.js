// 인터넷이 끊겨도 앱이 열리게 한다. 늘 새 파일을 먼저 받고, 받지 못할 때만 저장해 둔 것을 쓴다.
// 네이버 지도와 로그인 서버 요청은 건드리지 않는다
const CACHE = 'kidsbusan-1';
const FILES = ['./', 'data/map.js', 'logic.js', 'maps.js', 'account.js', 'vendor/leaflet.js', 'vendor/leaflet.css', 'icon.svg', 'manifest.webmanifest', 'icons/192.png'];
self.addEventListener('install', ev => { self.skipWaiting(); ev.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', ev => ev.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('kidsbusan-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', ev => {
  const r = ev.request;
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  const key = r.mode === 'navigate' ? self.registration.scope : r;
  ev.respondWith(fetch(r).then(res => {
    if (res.ok) { const copy = res.clone(); ev.waitUntil(caches.open(CACHE).then(c => c.put(key, copy))); }
    return res;
  }).catch(async e => { const hit = await caches.match(key, { ignoreSearch: true }); if (hit) return hit; throw e; }));
});
