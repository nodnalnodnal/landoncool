// makes landon.cool work with no wifi, like google docs does.
// on first visit it saves every page and tool on the site (not the big arcade games,
// those get saved when you play them). after that pages load from the network when
// you have it and from the saved copy when you dont.
// the file list comes from github so new pages get saved without touching this file.
// /v/ (old versions) is handled by sw-versions.js, this one stays out of it
const REPO = 'nodnalnodnal/landoncool';
const CACHE = 'lc-offline-1';
const META = 'lc-offline-meta';
const CHECK_EVERY = 6 * 3600e3; // look for site updates at most every 6 hours
const MAX = 2e6; // dont precache single files bigger than 2mb
const SKIP = [/^v\//, /^\.github\//, /^arcade\/[^/]+\//, /^pygame/, /^wrapped\/music\//,/^404-old\.html$/, /^README\.md$/, /^CNAME$/, /^JOE\.gif$/, /\.(flac|unityweb|po|coffee|md)$/i];
const TIMEOUT = 3500;

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(sync(true).catch(() => {}));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('lc-offline-') && k !== CACHE && k !== META) await caches.delete(k);
  await self.clients.claim();
})()));

// ---------- saving the whole site ----------
function toUrl(p) {
  if (p === 'index.html') return '/';
  if (p.endsWith('/index.html')) p = p.slice(0, -10);
  return '/' + p.split('/').map(encodeURIComponent).join('/');
}

async function getMeta() {
  const r = await (await caches.open(META)).match('/__meta');
  return r ? r.json() : { sha: '', checked: 0 };
}
async function setMeta(m) {
  await (await caches.open(META)).put('/__meta', new Response(JSON.stringify(m), { headers: { 'content-type': 'application/json' } }));
}

let syncing = null;
function sync(force) {
  if (!syncing) syncing = doSync(force).finally(() => { syncing = null; });
  return syncing;
}
async function doSync(force) {
  const meta = await getMeta();
  if (!force && Date.now() - meta.checked < CHECK_EVERY) return;
  const c = await fetch(`https://api.github.com/repos/${REPO}/commits/main`, { headers: { accept: 'application/vnd.github+json' } });
  if (!c.ok) return;
  const sha = (await c.json()).sha;
  if (sha === meta.sha && meta.full) { await setMeta({ ...meta, checked: Date.now() }); return; }
  const t = await fetch(`https://api.github.com/repos/${REPO}/git/trees/${sha}?recursive=1`);
  if (!t.ok) return;
  const files = (await t.json()).tree.filter(f => f.type === 'blob' && f.size <= MAX && !SKIP.some(r => r.test(f.path)));
  const urls = [...new Set(files.map(f => toUrl(f.path)))];
  const cache = await caches.open(CACHE);
  let failed = 0;
  // a few at a time so it doesnt hog the connection
  for (let i = 0; i < urls.length; i += 6) {
    await Promise.all(urls.slice(i, i + 6).map(async u => {
      try {
        const r = await fetch(u, { cache: 'no-cache' });
        if (r.ok) await cache.put(u, r); else failed++;
      } catch (e) { failed++; }
    }));
  }
  // drop files that got deleted from the site
  const keep = new Set(urls.map(u => new URL(u, location.origin).href));
  for (const req of await cache.keys()) {
    const p = new URL(req.url).pathname;
    if (!keep.has(req.url) && !p.startsWith('/arcade/')) await cache.delete(req);
  }
  await setMeta({ sha, checked: Date.now(), full: failed < 10, count: urls.length });
  const all = await self.clients.matchAll();
  all.forEach(cl => cl.postMessage({ type: 'lc-offline', saved: urls.length - failed }));
}

// ---------- serving ----------
self.addEventListener('message', e => {
  if (e.data === 'lc-offline-status') e.waitUntil((async () => {
    const m = await getMeta();
    e.source && e.source.postMessage({ type: 'lc-offline-status', ...m });
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || req.headers.has('range')) return;
  if (url.origin === location.origin) {
    if (url.pathname.startsWith('/v/') || url.pathname === '/sw.js' || url.pathname === '/sw-versions.js') return;
    e.respondWith(local(e, req, url));
    if (req.mode === 'navigate') e.waitUntil(sync(false).catch(() => {}));
  } else if (/^(fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net)$/.test(url.hostname)) {
    e.respondWith(cacheFirst(req));
  }
});

function key(url) {
  let p = url.pathname;
  if (p.endsWith('/index.html')) p = p.slice(0, -10);
  return p;
}

async function local(e, req, url) {
  const cache = await caches.open(CACHE);
  const k = key(url);
  const net = fetch(req).then(r => {
    if (r.ok && r.type === 'basic' && !r.redirected) { const p = cache.put(k, r.clone()).catch(() => {}); try { e.waitUntil(p); } catch (x) {} }
    return r;
  });
  // try the network first so you always get the newest version when online
  const timeout = new Promise(res => setTimeout(res, req.mode === 'navigate' ? TIMEOUT : 8000));
  try {
    const r = await Promise.race([net, timeout]);
    if (r) return r;
  } catch (err) {}
  const hit = await cache.match(k) || await cache.match(k.endsWith('/') ? k : k + '/') || await caches.match(req, { ignoreSearch: true });
  if (hit) return hit;
  try { return await net; } catch (err) {}
  if (req.mode === 'navigate') return offlinePage(url);
  return new Response('', { status: 504, statusText: 'offline' });
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok || r.type === 'opaque') cache.put(req, r.clone()).catch(() => {});
  return r;
}

function offlinePage(url) {
  const html = `<!doctype html><html lang="en" data-theme="auto"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>offline - landon.cool</title><link rel="icon" href="/favicon.ico"><script src="/assets/site.js"></script><link rel="stylesheet" href="/assets/site.css"></head>
<body><header><a class="title" href="/"><img src="/assets/cow.png" alt="" width="40" height="40"><span>landon.cool</span></a></header>
<main><h2 style="margin-top:0">youre offline</h2><p>${url.pathname.replace(/[<>&"]/g, '')} isnt saved on this device yet. everything you already opened and all the tools still work</p>
<p><a href="/">home</a> <a href="/projects/">projects</a> <a href="/commandporter/">command porter</a> <a href="/gradient/">gradient forge</a> <a href="/nbtconvert/">nbt converter</a></p></main></body></html>`;
  return new Response(html, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
}
