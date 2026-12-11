// keeps ridge working offline. games you pin get their own cache, the app shell
// is network first so updates show up right away
const SHELL = 'ridge-shell-1';
const FILES = ['/', '/r/app.js', '/r/app.css', '/r/silk.woff2', '/r/icon.png', '/assets/saves.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || e.request.method !== 'GET' || u.pathname.startsWith('/api/')) return;
  // pinned games and thumbnails: cache first
  if (u.pathname.startsWith('/g/') || u.pathname.startsWith('/assets/thumbs/')) {
    e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
    return;
  }
  // app pages: any route falls back to the cached shell
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() => caches.match('/')));
    return;
  }
  if (FILES.includes(u.pathname)) {
    e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(SHELL).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
  }
});
