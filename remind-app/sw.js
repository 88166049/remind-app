/* 리마인드 서비스 워커: 오프라인 캐시 + 알림 처리 */
const SHELL_PREFIX = 'remind-shell-';
const VERSION = SHELL_PREFIX + 'v1.1.0';
const DATA_CACHE = 'remind-data';
const SHELL = ['./', 'index.html', 'style.css', 'sync-config.js', 'sync.js', 'app.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/badge-96.png'];
const scoped = p => new URL(p, self.registration.scope).href;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

// github.io에서는 같은 계정의 다른 사이트와 캐시 저장소를 함께 쓰므로 이 앱의 이전 캐시만 지움
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith(SHELL_PREFIX) && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 캐시를 먼저 보여 주고, 뒤에서 최신 파일로 갱신 (stale-while-revalidate)
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const key = req.mode === 'navigate' ? scoped('index.html') : req;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const hit = await cache.match(key, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r && r.ok && r.type === 'basic') cache.put(key, r.clone()); return r; });
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  })());
});

async function readJSON(path, fallback) {
  const c = await caches.open(DATA_CACHE);
  const r = await c.match(scoped(path));
  if (!r) return fallback;
  try { return await r.json(); } catch (e) { return fallback; }
}
async function writeJSON(path, data) {
  const c = await caches.open(DATA_CACHE);
  await c.put(scoped(path), new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } }));
}
async function appWindows() {
  const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return all.filter(w => w.url.startsWith(self.registration.scope));
}

self.addEventListener('notificationclick', e => {
  const n = e.notification; n.close();
  const id = n.data && n.data.id;
  const action = e.action || 'open';
  e.waitUntil((async () => {
    const wins = await appWindows();
    if (action === 'open') {
      if (wins.length) {
        if (id) wins[0].postMessage({ type: 'notif-action', action, id });
        try { await wins[0].focus(); } catch (err) { /* 무시 */ }
        return;
      }
      return self.clients.openWindow(scoped(id ? './?open=' + encodeURIComponent(id) : './'));
    }
    // '완료' 버튼: 앱이 열려 있으면 바로 반영, 아니면 다음 실행 때 반영
    if (wins.length) wins[0].postMessage({ type: 'notif-action', action, id });
    else {
      const acts = await readJSON('__actions.json', []);
      acts.push({ action, id, at: Date.now() });
      await writeJSON('__actions.json', acts);
    }
  })());
});

// 설치된 앱에서 브라우저가 허용하는 경우에만 실행되는 주기적 확인 (실행 간격은 브라우저가 결정)
self.addEventListener('periodicsync', e => {
  if (e.tag === 'remind-check') e.waitUntil(checkDueFromSW());
});
async function checkDueFromSW() {
  const list = await readJSON('__due.json', []);
  const map = await readJSON('__notified.json', {});
  const now = Date.now(); let changed = false;
  for (const it of list) {
    if (it.ts <= now && map[it.id] !== it.key) {
      map[it.id] = it.key; changed = true;
      if (now - it.ts < 12 * 3600 * 1000) {
        await self.registration.showNotification(it.title || '미리 알림', {
          body: it.body, tag: 'r-' + it.id, data: { id: it.id }, lang: 'ko',
          icon: scoped('icons/icon-192.png'), badge: scoped('icons/badge-96.png'),
          actions: [{ action: 'done', title: '완료' }],
        });
      }
    }
  }
  if (changed) await writeJSON('__notified.json', map);
}
