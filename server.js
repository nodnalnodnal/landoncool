import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import geoip from 'geoip-country';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const env = process.env;
const PORT = +(env.PORT || 3300);
const DATA = env.DATA_DIR || '/data';
const PUBLIC_URL = (env.PUBLIC_URL || '').replace(/\/+$/, '');
const SITE_URL = (env.SITE_URL || 'https://landon.cool').replace(/\/+$/, '');
const ORIGINS = new Set((env.ALLOWED_ORIGINS || 'https://landon.cool').split(',').map(s => s.trim().replace(/\/+$/, '')).filter(Boolean));
const RETENTION = +(env.RETENTION_DAYS || 30) * 864e5;
const RATE = +(env.RATE_LIMIT || 120);
const USER = env.DASH_USER || '';
const PASS = env.DASH_PASS || '';
const MAX_REPLAY = 25e6;

if (!USER || !PASS) {
  console.error('set DASH_USER and DASH_PASS in .env');
  process.exit(1);
}

fs.mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'analytics.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY, started INTEGER, last INTEGER, country TEXT, device TEXT, browser TEXT, os TEXT,
  screen TEXT, referrer TEXT, utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, entry TEXT, page TEXT,
  pages INTEGER DEFAULT 0, clicks INTEGER DEFAULT 0, replay_bytes INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS views (
  id INTEGER PRIMARY KEY, session TEXT, ts INTEGER, path TEXT, title TEXT, referrer TEXT,
  utm_source TEXT, utm_medium TEXT, utm_campaign TEXT, country TEXT, device TEXT, browser TEXT, os TEXT, screen TEXT
);
CREATE TABLE IF NOT EXISTS clicks (id INTEGER PRIMARY KEY, session TEXT, ts INTEGER, path TEXT, x INTEGER, y INTEGER, vw INTEGER, dh INTEGER);
CREATE TABLE IF NOT EXISTS replay (id INTEGER PRIMARY KEY, session TEXT, ts INTEGER, data BLOB);
CREATE INDEX IF NOT EXISTS sessions_last ON sessions(last);
CREATE INDEX IF NOT EXISTS sessions_started ON sessions(started);
CREATE INDEX IF NOT EXISTS views_ts ON views(ts);
CREATE INDEX IF NOT EXISTS views_session ON views(session);
CREATE INDEX IF NOT EXISTS clicks_path ON clicks(path, ts);
CREATE INDEX IF NOT EXISTS replay_session ON replay(session, ts);
`);

const q = {
  getSession: db.prepare('SELECT id, replay_bytes FROM sessions WHERE id = ?'),
  newSession: db.prepare(`INSERT INTO sessions (id, started, last, country, device, browser, os, screen, referrer, utm_source, utm_medium, utm_campaign, entry, page)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
  touch: db.prepare('UPDATE sessions SET last = MAX(last, ?) WHERE id = ?'),
  view: db.prepare(`INSERT INTO views (session, ts, path, title, referrer, utm_source, utm_medium, utm_campaign, country, device, browser, os, screen)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`),
  viewSession: db.prepare(`UPDATE sessions SET pages = pages + 1, page = ?, screen = COALESCE(screen, ?),
    referrer = COALESCE(referrer, ?), utm_source = COALESCE(utm_source, ?), utm_medium = COALESCE(utm_medium, ?),
    utm_campaign = COALESCE(utm_campaign, ?), entry = COALESCE(entry, ?) WHERE id = ?`),
  click: db.prepare('INSERT INTO clicks (session, ts, path, x, y, vw, dh) VALUES (?, ?, ?, ?, ?, ?, ?)'),
  clickSession: db.prepare('UPDATE sessions SET clicks = clicks + 1 WHERE id = ?'),
  replay: db.prepare('INSERT INTO replay (session, ts, data) VALUES (?, ?, ?)'),
  replayBytes: db.prepare('UPDATE sessions SET replay_bytes = replay_bytes + ? WHERE id = ?'),
};

function clean() {
  const cut = Date.now() - RETENTION;
  db.prepare('DELETE FROM sessions WHERE last < ?').run(cut);
  db.prepare('DELETE FROM views WHERE ts < ? OR session NOT IN (SELECT id FROM sessions)').run(cut);
  db.prepare('DELETE FROM clicks WHERE ts < ? OR session NOT IN (SELECT id FROM sessions)').run(cut);
  db.prepare('DELETE FROM replay WHERE ts < ? OR session NOT IN (SELECT id FROM sessions)').run(cut);
}
clean();
setInterval(clean, 3600e3).unref();

function ua(s = '') {
  const device = /iPad|Tablet|PlayBook|Silk|(Android(?!.*Mobile))/i.test(s) ? 'tablet' : /Mobi|iPhone|iPod|Android/i.test(s) ? 'mobile' : 'desktop';
  const browser = /Edg\//.test(s) ? 'Edge' : /OPR\/|Opera/.test(s) ? 'Opera' : /SamsungBrowser/.test(s) ? 'Samsung' : /Firefox|FxiOS/.test(s) ? 'Firefox'
    : /Chrome|CriOS|Chromium/.test(s) ? 'Chrome' : /Safari/.test(s) ? 'Safari' : 'Other';
  const os = /Windows/.test(s) ? 'Windows' : /iPhone|iPad|iPod/.test(s) ? 'iOS' : /Android/.test(s) ? 'Android' : /CrOS/.test(s) ? 'ChromeOS'
    : /Mac OS X|Macintosh/.test(s) ? 'macOS' : /Linux/.test(s) ? 'Linux' : 'Other';
  return { device, browser, os };
}
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|curl|wget|python|httpclient/i;

function clientIp(req) {
  if (env.TRUST_PROXY === 'true') {
    const h = req.headers['cf-connecting-ip'] || (req.headers['x-forwarded-for'] || '').split(',')[0];
    if (h) return h.trim();
  }
  return (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}

const str = (v, n = 300) => (typeof v === 'string' && v ? v.slice(0, n) : null);
const int = v => (Number.isFinite(+v) ? Math.round(+v) : null);

const hits = new Map();
setInterval(() => hits.clear(), 60e3).unref();
function limited(ip) {
  const n = (hits.get(ip) || 0) + 1;
  hits.set(ip, n);
  return n > RATE;
}

const app = express();
app.disable('x-powered-by');
if (env.TRUST_PROXY === 'true') app.set('trust proxy', true);

function cors(req, res) {
  const o = req.headers.origin;
  if (!o || !ORIGINS.has(o)) return false;
  res.set({ 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'content-type', Vary: 'Origin' });
  return true;
}

app.options('/i', (req, res) => res.sendStatus(cors(req, res) ? 204 : 403));
app.post('/i', express.text({ type: () => true, limit: '3mb' }), (req, res) => {
  if (!cors(req, res)) return res.sendStatus(403);
  const ip = clientIp(req);
  if (limited(ip)) return res.sendStatus(429);
  const agent = req.headers['user-agent'] || '';
  if (BOT.test(agent)) return res.sendStatus(204);
  let body;
  try { body = JSON.parse(req.body); } catch { return res.sendStatus(400); }
  const sid = body && body.s;
  if (typeof sid !== 'string' || !/^[a-z0-9]{8,32}$/.test(sid) || !Array.isArray(body.e)) return res.sendStatus(400);
  const now = Date.now();
  let s = q.getSession.get(sid);
  if (!s) {
    const first = body.e.find(e => e && e.k === 'pv') || {};
    const u = ua(agent);
    const country = (geoip.lookup(ip) || {}).country || null;
    q.newSession.run(sid, now, now, country, u.device, u.browser, u.os, str(first.sc, 20), str(first.ref, 200), str(first.us, 100), str(first.um, 100), str(first.uc, 100), str(first.p), str(first.p));
    s = { id: sid, replay_bytes: 0, country, ...u };
  } else {
    const r = db.prepare('SELECT country, device, browser, os FROM sessions WHERE id = ?').get(sid);
    Object.assign(s, r);
  }
  const rr = [];
  db.exec('BEGIN');
  try {
    for (const e of body.e.slice(0, 2000)) {
      if (!e || typeof e !== 'object') continue;
      if (e.k === 'pv') {
        const p = str(e.p) || '/';
        q.view.run(sid, now, p, str(e.t, 200), str(e.ref, 200), str(e.us, 100), str(e.um, 100), str(e.uc, 100), s.country, s.device, s.browser, s.os, str(e.sc, 20));
        q.viewSession.run(p, str(e.sc, 20), str(e.ref, 200), str(e.us, 100), str(e.um, 100), str(e.uc, 100), p, sid);
      } else if (e.k === 'c') {
        q.click.run(sid, now, str(e.p) || '/', int(e.x), int(e.y), int(e.vw), int(e.dh));
        q.clickSession.run(sid);
      } else if (e.k === 'r' && e.v && typeof e.v === 'object') {
        rr.push(e.v);
      }
    }
    if (rr.length && s.replay_bytes < MAX_REPLAY) {
      const data = zlib.gzipSync(JSON.stringify(rr));
      q.replay.run(sid, int(rr[0].timestamp) || now, data);
      q.replayBytes.run(data.length, sid);
    }
    q.touch.run(now, sid);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    return res.sendStatus(500);
  }
  res.sendStatus(204);
});

const tracker = fs.readFileSync(new URL('./public/t.js', import.meta.url), 'utf8');
app.get('/t.js', (req, res) => {
  const base = PUBLIC_URL || `${req.protocol}://${req.get('host')}`;
  res.type('js').set('Cache-Control', 'public, max-age=3600').send(tracker.replace('__API__', base));
});
const mod = p => new URL('./node_modules/' + p, import.meta.url).pathname;
const recordPath = mod('@rrweb/record/dist/record.umd.min.cjs');
app.get('/r.js', (req, res) => res.type('js').set('Cache-Control', 'public, max-age=604800').sendFile(recordPath));
app.get('/health', (req, res) => res.send('ok'));

const pcache = new Map();
app.get('/p', (req, res) => {
  const o = req.headers.origin;
  if (!o || !ORIGINS.has(o)) return res.sendStatus(403);
  res.set({ 'Access-Control-Allow-Origin': o, Vary: 'Origin', 'Cache-Control': 'no-store' });
  const p = String(req.query.path || '/').slice(0, 300);
  const hit = pcache.get(p);
  if (hit && Date.now() - hit.at < 15e3) return res.json(hit.v);
  const online = db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE last > ?').get(Date.now() - 45e3).n;
  const views = db.prepare('SELECT COUNT(*) AS n FROM views WHERE path = ? AND ts > ?').get(p, Date.now() - 30 * 864e5).n;
  const v = { online, views };
  if (pcache.size > 500) pcache.clear();
  pcache.set(p, { at: Date.now(), v });
  res.json(v);
});

function auth(req, res, next) {
  const [type, val] = (req.headers.authorization || '').split(' ');
  if (type === 'Basic' && val) {
    const [u, ...rest] = Buffer.from(val, 'base64').toString().split(':');
    const p = rest.join(':');
    const eq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
    if (eq(u, USER) & eq(p, PASS)) return next();
  }
  res.set('WWW-Authenticate', 'Basic realm="analytics"').sendStatus(401);
}
app.use(auth);

const playerDir = mod('rrweb-player/dist');
app.get('/vendor/player.js', (req, res) => res.type('js').sendFile(path.join(playerDir, 'rrweb-player.umd.min.cjs')));
app.get('/vendor/player.css', (req, res) => res.type('css').sendFile(path.join(playerDir, 'style.min.css')));
app.use(express.static(new URL('./public', import.meta.url).pathname, { index: 'index.html' }));

function range(req) {
  const to = req.query.to ? int(req.query.to) : Date.now();
  const from = req.query.from ? int(req.query.from) : to - 7 * 864e5;
  return [from, to];
}
const top = (sql, a, n = 20) => db.prepare(sql + ` ORDER BY n DESC LIMIT ${n}`).all(...a);

app.get('/api/config', (req, res) => res.json({ site: SITE_URL, retention: RETENTION / 864e5 }));

app.get('/api/live', (req, res) => {
  const rows = db.prepare(`SELECT id, started, last, country, device, browser, os, referrer, utm_source, page, pages
    FROM sessions WHERE last > ? ORDER BY last DESC LIMIT 200`).all(Date.now() - 45e3);
  res.json(rows);
});

app.get('/api/stats', (req, res) => {
  const r = range(req);
  const t = db.prepare(`SELECT COUNT(*) AS sessions, AVG(last - started) AS dur,
    SUM(CASE WHEN pages <= 1 THEN 1 ELSE 0 END) AS bounces FROM sessions WHERE started BETWEEN ? AND ?`).get(...r);
  const views = db.prepare('SELECT COUNT(*) AS n FROM views WHERE ts BETWEEN ? AND ?').get(...r).n;
  const days = db.prepare(`SELECT date(ts / 1000, 'unixepoch', 'localtime') AS d, COUNT(*) AS views, COUNT(DISTINCT session) AS sessions
    FROM views WHERE ts BETWEEN ? AND ? GROUP BY d ORDER BY d`).all(...r);
  const S = 'FROM sessions WHERE started BETWEEN ? AND ?';
  res.json({
    views, sessions: t.sessions, avg: Math.round(t.dur || 0), bounce: t.sessions ? t.bounces / t.sessions : 0, days,
    pages: top('SELECT path AS k, COUNT(*) AS n FROM views WHERE ts BETWEEN ? AND ? GROUP BY path', r),
    entries: top(`SELECT entry AS k, COUNT(*) AS n ${S} GROUP BY entry`, r, 10),
    referrers: top(`SELECT COALESCE(referrer, 'direct') AS k, COUNT(*) AS n ${S} GROUP BY k`, r),
    utm: top(`SELECT utm_source || COALESCE(' / ' || utm_medium, '') || COALESCE(' / ' || utm_campaign, '') AS k, COUNT(*) AS n ${S} AND utm_source IS NOT NULL GROUP BY k`, r, 10),
    countries: top(`SELECT COALESCE(country, '??') AS k, COUNT(*) AS n ${S} GROUP BY k`, r, 30),
    devices: top(`SELECT device AS k, COUNT(*) AS n ${S} GROUP BY k`, r, 5),
    browsers: top(`SELECT browser AS k, COUNT(*) AS n ${S} GROUP BY k`, r, 10),
    os: top(`SELECT os AS k, COUNT(*) AS n ${S} GROUP BY k`, r, 10),
    screens: top(`SELECT COALESCE(screen, '?') AS k, COUNT(*) AS n ${S} GROUP BY k`, r, 10),
  });
});

app.get('/api/sessions', (req, res) => {
  const r = range(req);
  const lim = Math.min(200, int(req.query.limit) || 50), off = int(req.query.offset) || 0;
  const rows = db.prepare(`SELECT id, started, last, country, device, browser, os, screen, referrer, utm_source, entry, pages, clicks, replay_bytes
    FROM sessions WHERE started BETWEEN ? AND ? ORDER BY started DESC LIMIT ? OFFSET ?`).all(...r, lim, off);
  const total = db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE started BETWEEN ? AND ?').get(...r).n;
  res.json({ total, rows });
});

app.get('/api/sessions/:id', (req, res) => {
  const s = db.prepare('SELECT * FROM sessions WHERE id = ?').get(req.params.id);
  if (!s) return res.sendStatus(404);
  s.views = db.prepare('SELECT ts, path, title FROM views WHERE session = ? ORDER BY ts').all(req.params.id);
  res.json(s);
});

app.get('/api/sessions/:id/replay', (req, res) => {
  const chunks = db.prepare('SELECT data FROM replay WHERE session = ? ORDER BY ts, id').all(req.params.id);
  const ev = [];
  for (const c of chunks) {
    try { ev.push(...JSON.parse(zlib.gunzipSync(c.data))); } catch {}
  }
  ev.sort((a, b) => a.timestamp - b.timestamp);
  res.json(ev);
});

app.get('/api/paths', (req, res) => {
  res.json(db.prepare('SELECT path AS k, COUNT(*) AS n FROM clicks WHERE ts BETWEEN ? AND ? GROUP BY path ORDER BY n DESC LIMIT 200').all(...range(req)));
});

app.get('/api/heatmap', (req, res) => {
  const [from, to] = range(req);
  const mobile = req.query.view === 'mobile';
  const rows = db.prepare(`SELECT x, y, vw, dh FROM clicks WHERE path = ? AND ts BETWEEN ? AND ? AND vw ${mobile ? '< 700' : '>= 700'} LIMIT 20000`)
    .all(String(req.query.path || '/'), from, to);
  res.json(rows);
});

app.listen(PORT, () => console.log(`analytics on :${PORT}`));
