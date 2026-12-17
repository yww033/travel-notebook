// 讓手帳在沒網路時也打得開：把網頁本身和需要的元件存在手機裡。
// 資料（行程、吃買…）由 Firebase 自己存在手機，不經過這裡。
const CACHE = 'trip-notebook-v50';
const CORE = ['./', './index.html', './firebase-config.js', './manifest.webmanifest',
  './icon.svg', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon.ico'];
const CDN = ['www.gstatic.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

// 外部元件（Firebase、拖曳）另外存一份，換版本也不刪，出國沒網路才打得開
const LIB = 'trip-notebook-lib';
const LIBS = ['app', 'auth', 'firestore'].map(n => `https://www.gstatic.com/firebasejs/10.12.2/firebase-${n}-compat.js`)
  .concat(['https://cdnjs.cloudflare.com/ajax/libs/Sortable/1.15.2/Sortable.min.js']);
self.addEventListener('install', e => {
  e.waitUntil(Promise.all([
    caches.open(CACHE).then(c => c.addAll(CORE)),
    caches.open(LIB).then(c => Promise.all(LIBS.map(u => c.match(u).then(hit => hit || c.add(u).catch(() => {})))))
  ]).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== LIB).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  // 網頁和設定檔：有網路就拿最新的，沒網路才用存下來的
  if (same && (req.mode === 'navigate' || /\.(html|js|webmanifest)$/.test(url.pathname) || url.pathname.endsWith('/'))) {
    e.respondWith(fetch(req).then(r => {
      const copy = r.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return r;
    }).catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
    return;
  }
  // 圖片、字型、外部元件：先用存下來的，同時在背景更新
  if (same || CDN.includes(url.hostname)) {
    const box = LIBS.includes(req.url) ? LIB : CACHE;
    e.respondWith(caches.match(req).then(hit => {
      const net = fetch(req).then(r => {
        if (r && (r.ok || r.type === 'opaque')) { const copy = r.clone(); caches.open(box).then(c => c.put(req, copy)); }
        return r;
      }).catch(() => hit);
      return hit || net;
    }));
  }
  // 其他（Firebase 資料、天氣、匯率）不經過這裡
});
