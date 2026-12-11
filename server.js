// ridgesmp.net
// looks like a dead minecraft server site. the real thing is a launcher for
// bob unblocking and landon.cool that finds a mirror your network doesnt block.
// no npm packages

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = +process.env.PORT || 8080;
const DATA = process.env.DATA || path.join(__dirname, 'data');
const PUB = path.join(__dirname, 'public');
fs.mkdirSync(DATA, { recursive: true });

const MIRRORS = JSON.parse(fs.readFileSync(path.join(__dirname, 'mirrors.json'), 'utf8'));

// ---------------- index of both sites ----------------
// pulled from github every hour so new games and pages show up by themselves
const RAW = 'https://raw.githubusercontent.com/nodnalnodnal/';
const BOB_TOOLS = [
  ['calc', 'calculator'], ['graph', 'graphing calculator'], ['convert', 'unit converter'], ['grades', 'grade calculator'],
  ['cite', 'citation maker'], ['flashcards', 'flashcards'], ['notes', 'notes'], ['text', 'text tools'], ['timer', 'timer'],
  ['typing', 'typing test'], ['draw', 'draw'], ['piano', 'piano'], ['noise', 'noise machine'], ['qr', 'qr code maker'], ['random', 'random'],
];
const IDX = path.join(DATA, 'index.json');
let index = null;
try { index = JSON.parse(fs.readFileSync(IDX, 'utf8')); } catch (e) {}

async function refreshIndex() {
  const get = async u => {
    const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(u + ' ' + r.status);
    return r.text();
  };
  const [bobjs, pages] = await Promise.all([
    get(RAW + 'bobunblocking.online/main/assets/bob.js'),
    get(RAW + 'landoncool/main/assets/pages.json'),
  ]);
  const block = bobjs.slice(bobjs.indexOf('const GAMES = ['), bobjs.indexOf('];', bobjs.indexOf('const GAMES = [')));
  const games = [];
  const re = /\[\s*'([^']+)',\s*'([^']*)',\s*'((?:[^'\\]|\\.)*)',\s*'([^']*)'\s*\]/g;
  let m;
  while ((m = re.exec(block))) games.push({ id: m[1], name: m[2], desc: m[3].replace(/\\'/g, "'"), cat: m[4] });
  const cool = JSON.parse(pages).filter(p => p.p && p.t).map(p => ({ path: p.p, name: p.t }));
  if (!games.length || !cool.length) throw new Error('parse came back empty');
  index = { t: Date.now(), games, tools: BOB_TOOLS.map(([id, name]) => ({ path: '/tools/' + id + '/', name })), cool };
  fs.writeFileSync(IDX, JSON.stringify(index));
}
setInterval(() => refreshIndex().catch(e => console.error('index', e.message)), 36e5);
refreshIndex().catch(e => console.error('index', e.message));

// ---------------- mirror checks from home ----------------
// tells "down for everyone" apart from "blocked at your school"
let homeCheck = { t: 0, results: {} };
async function checkMirrors() {
  const results = {};
  await Promise.all(MIRRORS.flatMap(site => site.mirrors.map(async mi => {
    const t0 = Date.now();
    try {
      const r = await fetch(mi.url.replace(/\/$/, '') + site.probe + '?r=' + Date.now(), { signal: AbortSignal.timeout(8000), redirect: 'follow' });
      const type = r.headers.get('content-type') || '';
      results[mi.url] = { ok: r.ok && type.startsWith('image/'), ms: Date.now() - t0, code: r.status };
    } catch (e) {
      results[mi.url] = { ok: false, ms: null, code: e.name === 'TimeoutError' ? 'timeout' : 'error' };
    }
  })));
  homeCheck = { t: Date.now(), results };
}
setInterval(() => checkMirrors().catch(() => {}), 5 * 60e3);
checkMirrors().catch(() => {});

// ---------------- http ----------------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
function send(res, code, body, type = 'application/json', extra = {}) {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...extra });
  res.end(typeof body === 'string' ? body : JSON.stringify(body));
}

http.createServer((req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    const p = u.pathname;
    if (p === '/api/index') return index ? send(res, 200, index) : send(res, 503, { error: 'still loading' });
    if (p === '/api/mirrors') return send(res, 200, { sites: MIRRORS, home: homeCheck });
    if (p === '/health') return send(res, 200, 'ok', 'text/plain');
    // the dead server site has a robots.txt like any other
    if (p === '/robots.txt') return send(res, 200, 'User-agent: *\nDisallow: /api/\n', 'text/plain');
    let f = path.normalize(path.join(PUB, decodeURIComponent(p)));
    if (!f.startsWith(PUB)) return send(res, 403, 'no', 'text/plain');
    if (p.endsWith('/')) f = path.join(f, 'index.html');
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return send(res, 404, fs.readFileSync(path.join(PUB, '404.html'), 'utf8'), TYPES['.html']);
    const ext = path.extname(f);
    res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': /\.(png|woff2|ico)$/.test(f) ? 'public, max-age=86400' : 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(f).pipe(res);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'broke' });
  }
}).listen(PORT, () => console.log('ridgesmp.net on', PORT));
