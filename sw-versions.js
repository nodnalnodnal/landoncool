// serves old versions of landon.cool. /v/<commit>/anything gets pulled from
// github at that commit, so every past version works like it did back then.
// old pages use paths like /assets/style.css, so any request a page under /v/
// makes gets mapped back to the same commit too
const RAW = 'https://raw.githubusercontent.com/nodnalnodnal/landoncool/';
const V = /^\/v\/([0-9a-f]{7,40})(\/.*)?$/;
const CACHE = 'lcv-1';
const TYPES = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8',
  txt: 'text/plain; charset=utf-8', xml: 'application/xml', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg',
  jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', ico: 'image/x-icon', apng: 'image/apng',
  bmp: 'image/bmp', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4',
  webm: 'video/webm', woff: 'font/woff', woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', wasm: 'application/wasm',
  webmanifest: 'application/manifest+json', pdf: 'application/pdf', zip: 'application/zip', md: 'text/plain; charset=utf-8',
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return;
  e.respondWith(handle(e, url));
});

async function handle(e, url) {
  const m = url.pathname.match(V);
  let sha, path;
  if (m) {
    sha = m[1]; path = m[2];
    if (!path) return Response.redirect(`${url.origin}/v/${sha}/${url.search}`, 301);
  } else {
    // an old page asked for /something. figure out which version it belongs to
    const id = e.clientId || e.resultingClientId;
    const client = id && await self.clients.get(id);
    const cm = client && new URL(client.url).pathname.match(V);
    if (!cm) return fetch(e.request);
    sha = cm[1]; path = url.pathname;
  }
  try { return await serve(sha, path, url); }
  catch (err) { return new Response('could not load this from github: ' + err.message, { status: 502, headers: { 'content-type': 'text/plain' } }); }
}

async function raw(sha, path) {
  const u = RAW + sha + path.split('/').map(s => encodeURIComponent(decodeURIComponent(s))).join('/');
  const cache = await caches.open(CACHE);
  const hit = await cache.match(u);
  if (hit) return hit;
  const r = await fetch(u);
  // commits never change, so anything that loaded is good forever
  if (r.ok) await cache.put(u, r.clone());
  return r;
}

async function serve(sha, path, url) {
  let p = path.endsWith('/') ? path + 'index.html' : path;
  let r = await raw(sha, p);
  if (r.status === 404 && !path.endsWith('/')) {
    // a folder without the slash, like github pages does it
    const dir = await raw(sha, path + '/index.html');
    if (dir.ok) return Response.redirect(`${url.origin}/v/${sha}${path}/${url.search}`, 301);
  }
  let status = 200;
  if (r.status === 404) {
    status = 404;
    r = await raw(sha, '/404.html');
    p = '/404.html';
    if (!r.ok) return new Response('not in this version', { status: 404, headers: { 'content-type': 'text/plain' } });
  } else if (!r.ok) {
    return new Response('github said ' + r.status, { status: 502, headers: { 'content-type': 'text/plain' } });
  }
  const ext = (p.split('/').pop().split('.').pop() || '').toLowerCase();
  const type = TYPES[ext] || 'application/octet-stream';
  if (!type.startsWith('text/html')) return new Response(r.body, { status, headers: { 'content-type': type } });
  return new Response(rewrite(await r.text(), sha), { status, headers: { 'content-type': type } });
}

// point root-relative links at this version, so iframes and links stay inside it
function rewrite(html, sha) {
  html = html.replace(/(\s(?:href|src|action|poster|data-src)\s*=\s*)(["'])\/(?!\/|v\/[0-9a-f]{7})/gi, `$1$2/v/${sha}/`);
  const inject = '<script>' + BAR.replace('__SHA__', sha) + '</script>';
  if (/<head[^>]*>/i.test(html)) return html.replace(/<head[^>]*>/i, h => h + inject);
  return inject + html;
}

// runs inside every old page: keeps js-made links in this version and shows a little bar
const BAR = `(function(){
var sha='__SHA__';
document.addEventListener('click',function(e){
  var a=e.target&&e.target.closest&&e.target.closest('a[href]');if(!a)return;
  var h=a.getAttribute('href');
  if(h&&h.charAt(0)==='/'&&h.charAt(1)!=='/'&&!/^\\/v\\/[0-9a-f]{7}/.test(h))a.setAttribute('href','/v/'+sha+h);
},true);
try{if(window.top!==window)return;}catch(e){return;}
function bar(){
  if(document.getElementById('lcv-bar'))return;
  var when=sha.slice(0,7);
  try{var l=JSON.parse(localStorage.getItem('lcVersions2')).list;for(var i=0;i<l.length;i++)if(l[i].sha===sha){when=new Date(l[i].date).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}).toLowerCase();break;}}catch(e){}
  var now=location.pathname.replace(/^\\/v\\/[0-9a-f]+/,'')||'/';
  var d=document.createElement('div');d.id='lcv-bar';var s=d.attachShadow({mode:'open'});
  s.innerHTML='<style>.b{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483647;display:flex;gap:12px;align-items:center;font:13px/1.4 Helvetica,Arial,sans-serif;color:#fff;background:#141211ee;border:1px solid #f5c54255;border-radius:8px;padding:6px 12px;box-shadow:0 4px 20px #0008;white-space:nowrap}a{color:#f5c542;text-decoration:none}a:hover{text-decoration:underline}button{all:unset;cursor:pointer;color:#ffffff80;padding:0 2px}button:hover{color:#fff}</style><div class="b"><span>landon.cool from <b>'+when+'</b></span><a href="/versions/">all versions</a><a href="'+now+'">back to now</a><button title="hide">x</button></div>';
  s.querySelector('button').onclick=function(){d.remove();};
  document.documentElement.appendChild(d);
}
if(document.body)bar();else document.addEventListener('DOMContentLoaded',bar);
})();`;
