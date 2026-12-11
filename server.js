// ridgesmp.net
// pings landon's minecraft servers, reads their stats files and serves the site.
// no npm packages, just node

const http = require('node:http');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');

const PORT = +process.env.PORT || 8080;
const DATA = process.env.DATA || path.join(__dirname, 'data');
const PUB = path.join(__dirname, 'public');
const CONF = process.env.CONF || path.join(__dirname, 'servers.json');
fs.mkdirSync(DATA, { recursive: true });

const servers = () => JSON.parse(fs.readFileSync(CONF, 'utf8'));

// ---------------- server list ping ----------------
function varint(n) {
  const b = [];
  n >>>= 0;
  do {
    let x = n & 0x7f;
    n >>>= 7;
    if (n) x |= 0x80;
    b.push(x);
  } while (n);
  return Buffer.from(b);
}
function readVarint(buf, off) {
  let n = 0, shift = 0, b;
  do {
    if (off >= buf.length) return null;
    b = buf[off++];
    n |= (b & 0x7f) << shift;
    shift += 7;
    if (shift > 35) throw new Error('bad varint');
  } while (b & 0x80);
  return [n >>> 0, off];
}
function packet(id, ...parts) {
  const body = Buffer.concat([varint(id), ...parts]);
  return Buffer.concat([varint(body.length), body]);
}
function str(s) {
  const b = Buffer.from(s, 'utf8');
  return Buffer.concat([varint(b.length), b]);
}

function ping(host, port, timeout = 3000) {
  return new Promise(resolve => {
    const t0 = Date.now();
    let buf = Buffer.alloc(0), done = false, status = null, sentPing = 0;
    const sock = net.connect({ host, port });
    const end = r => {
      if (done) return;
      done = true;
      sock.destroy();
      resolve(r);
    };
    sock.setTimeout(timeout, () => end(status ? { ...status, latency: null } : { online: false, error: 'timeout' }));
    sock.on('error', e => end(status || { online: false, error: e.code || e.message }));
    sock.on('connect', () => {
      const p = Buffer.alloc(2);
      p.writeUInt16BE(port);
      sock.write(packet(0, varint(-1), str(host), p, varint(1)));
      sock.write(packet(0));
    });
    sock.on('data', d => {
      buf = Buffer.concat([buf, d]);
      try {
        for (;;) {
          const l = readVarint(buf, 0);
          if (!l || buf.length < l[1] + l[0]) return;
          const pkt = buf.subarray(l[1], l[1] + l[0]);
          buf = buf.subarray(l[1] + l[0]);
          const [id, o] = readVarint(pkt, 0);
          if (id === 0 && !status) {
            const [len, o2] = readVarint(pkt, o);
            const j = JSON.parse(pkt.subarray(o2, o2 + len).toString('utf8'));
            status = { online: true, raw: j };
            const pb = Buffer.alloc(8);
            sentPing = Date.now();
            pb.writeBigInt64BE(BigInt(sentPing));
            sock.write(packet(1, pb));
          } else if (id === 1) {
            end({ ...status, latency: Date.now() - sentPing });
          }
        }
      } catch (e) {
        end(status || { online: false, error: 'bad reply' });
      }
    });
  });
}

// motd can be a string with § codes or a chat component
function flatten(c) {
  if (c == null) return '';
  if (typeof c === 'string') return c;
  if (Array.isArray(c)) return c.map(flatten).join('');
  const codes = { black: '0', dark_blue: '1', dark_green: '2', dark_aqua: '3', dark_red: '4', dark_purple: '5', gold: '6', gray: '7', dark_gray: '8', blue: '9', green: 'a', aqua: 'b', red: 'c', light_purple: 'd', yellow: 'e', white: 'f' };
  let s = '';
  if (c.color && codes[c.color]) s += '§' + codes[c.color];
  if (c.bold) s += '§l';
  if (c.italic) s += '§o';
  s += c.text || '';
  if (c.extra) s += c.extra.map(flatten).join('');
  return s;
}

let statusCache = { t: 0, data: null };
async function getStatus() {
  if (statusCache.data && Date.now() - statusCache.t < 15000) return statusCache.data;
  const list = servers();
  const out = await Promise.all(list.map(async s => {
    const r = await ping(s.host, s.port || 25565);
    const base = { id: s.id, name: s.name, join: s.join, note: s.note || '', color: s.color || '#5b5', online: r.online };
    if (!r.online) return { ...base, error: r.error };
    const j = r.raw;
    return {
      ...base,
      latency: r.latency,
      version: j.version && j.version.name,
      motd: flatten(j.description),
      players: { online: j.players ? j.players.online : 0, max: j.players ? j.players.max : 0, sample: ((j.players && j.players.sample) || []).filter(p => p.id && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(p.id)).map(p => ({ name: p.name, id: p.id })) },
      favicon: j.favicon || null,
    };
  }));
  statusCache = { t: Date.now(), data: out };
  return out;
}

// ---------------- history ----------------
const HIST = path.join(DATA, 'history.ndjson');
const KEEP = 30 * 864e5;
let history = [];
try {
  history = fs.readFileSync(HIST, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(h => Date.now() - h.t < KEEP);
} catch (e) {}

// ---------------- sessions and events ----------------
// built from the player list each ping returns. servers only list up to 12 people
// so on a packed server some joins get missed, fine for us
const EVENTS = path.join(DATA, 'events.ndjson');
const SESS = path.join(DATA, 'sessions.ndjson');
const LIVE = path.join(DATA, 'live.json');
const readNd = f => { try { return fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(x => Date.now() - (x.t || x.end) < KEEP); } catch (e) { return []; } };
let events = readNd(EVENTS);
let sessions = readNd(SESS);
let live = {};
try { live = JSON.parse(fs.readFileSync(LIVE, 'utf8')); } catch (e) {}

function event(e) {
  e.t = e.t || Date.now();
  events.push(e);
  fs.appendFileSync(EVENTS, JSON.stringify(e) + '\n');
}

function track(st) {
  const now = Date.now();
  for (const s of st) {
    const prev = live[s.id] || { up: null, players: {} };
    const up = !!s.online;
    // one missed ping is usually just lag, so wait for two before calling it down
    if (!up && prev.up !== false && (prev.fails || 0) < 1) {
      live[s.id] = { ...prev, fails: (prev.fails || 0) + 1 };
      continue;
    }
    if (prev.up !== null && prev.up !== up) event({ type: up ? 'up' : 'down', server: s.id });
    const cur = {};
    if (up) for (const p of s.players.sample) cur[p.id] = { name: p.name, since: (prev.players[p.id] && prev.players[p.id].since) || now };
    for (const [id, p] of Object.entries(cur)) if (!prev.players[id]) event({ type: 'join', server: s.id, uuid: id, name: p.name });
    for (const [id, p] of Object.entries(prev.players)) {
      if (cur[id]) continue;
      event({ type: 'leave', server: s.id, uuid: id, name: p.name, mins: Math.round((now - p.since) / 60e3) });
      const se = { server: s.id, uuid: id, name: p.name, start: p.since, end: now };
      sessions.push(se);
      fs.appendFileSync(SESS, JSON.stringify(se) + '\n');
      names[id] = names[id] || p.name;
    }
    live[s.id] = { up, players: cur, fails: 0 };
  }
  fs.writeFileSync(LIVE, JSON.stringify(live));
}

function playerSessions(uuid) {
  const out = sessions.filter(x => x.uuid === uuid).map(x => ({ ...x }));
  for (const [sid, l] of Object.entries(live)) if (l.players[uuid]) out.push({ server: sid, uuid, name: l.players[uuid].name, start: l.players[uuid].since, end: null });
  out.sort((a, b) => (b.end || Date.now()) - (a.end || Date.now()));
  // hour of week heatmap, minutes online per hour slot
  const heat = Array(168).fill(0);
  for (const x of out) {
    for (let t = x.start; t < (x.end || Date.now()); t += 60e3) {
      const d = new Date(t);
      heat[d.getDay() * 24 + d.getHours()]++;
    }
  }
  return { recent: out.slice(0, 25), heat, tracked: Math.round(out.reduce((a, x) => a + ((x.end || Date.now()) - x.start), 0) / 60e3) };
}

async function sample() {
  statusCache.t = 0;
  const st = await getStatus();
  try { track(st); } catch (e) { console.error('track', e); }
  const h = { t: Date.now(), s: {} };
  for (const s of st) h.s[s.id] = s.online ? s.players.online : -1;
  history.push(h);
  fs.appendFileSync(HIST, JSON.stringify(h) + '\n');
  // rewrite the file once a day so it doesnt grow forever
  if (history.length && Date.now() - history[0].t > KEEP) {
    history = history.filter(x => Date.now() - x.t < KEEP);
    fs.writeFileSync(HIST, history.map(x => JSON.stringify(x)).join('\n') + '\n');
    events = events.filter(x => Date.now() - x.t < KEEP);
    fs.writeFileSync(EVENTS, events.map(x => JSON.stringify(x)).join('\n') + '\n');
    sessions = sessions.filter(x => Date.now() - x.end < KEEP);
    fs.writeFileSync(SESS, sessions.map(x => JSON.stringify(x)).join('\n') + '\n');
  }
}
setInterval(() => sample().catch(() => {}), +process.env.SAMPLE_MS || 60e3);
setTimeout(() => sample().catch(() => {}), 2000);

function summary(id, hours) {
  const since = Date.now() - hours * 36e5;
  const pts = history.filter(h => h.t >= since && h.s[id] !== undefined);
  if (!pts.length) return { uptime: null, peak: null, avg: null };
  const up = pts.filter(h => h.s[id] >= 0);
  return {
    uptime: Math.round((up.length / pts.length) * 1000) / 10,
    peak: up.reduce((m, h) => Math.max(m, h.s[id]), 0),
    avg: up.length ? Math.round((up.reduce((a, h) => a + h.s[id], 0) / up.length) * 10) / 10 : 0,
  };
}

function series(id, hours) {
  const since = Date.now() - hours * 36e5;
  const bucket = hours <= 24 ? 10 * 60e3 : hours <= 168 ? 60 * 60e3 : 4 * 36e5;
  const m = new Map();
  for (const h of history) {
    if (h.t < since || h.s[id] === undefined) continue;
    const k = Math.floor(h.t / bucket) * bucket;
    const v = h.s[id];
    const cur = m.get(k) || { t: k, max: -1, n: 0, up: 0 };
    cur.max = Math.max(cur.max, v);
    cur.n++;
    if (v >= 0) cur.up++;
    m.set(k, cur);
  }
  return { bucket, points: [...m.values()].map(p => ({ t: p.t, players: p.max, up: p.up / p.n })) };
}

// ---------------- names ----------------
const NAMES = path.join(DATA, 'names.json');
let names = {};
try { names = JSON.parse(fs.readFileSync(NAMES, 'utf8')); } catch (e) {}
const lookingUp = new Set();
function loadUsercache() {
  for (const s of servers()) {
    for (const f of [s.usercache, s.world && path.join(s.world, '..', 'usercache.json')].filter(Boolean)) {
      try {
        for (const u of JSON.parse(fs.readFileSync(f, 'utf8'))) names[u.uuid] = u.name;
      } catch (e) {}
    }
  }
}
async function lookupName(uuid) {
  if (names[uuid] || lookingUp.has(uuid)) return;
  // offline mode uuids are version 3, mojang wont know them
  if (uuid[14] !== '4') return;
  lookingUp.add(uuid);
  try {
    const r = await fetch('https://sessionserver.mojang.com/session/minecraft/profile/' + uuid.replace(/-/g, ''), { signal: AbortSignal.timeout(5000) });
    if (r.ok) {
      const j = await r.json();
      if (j.name) {
        names[uuid] = j.name;
        fs.writeFileSync(NAMES, JSON.stringify(names));
      }
    }
  } catch (e) {}
}
const nameOf = u => names[u] || null;

// ---------------- stats ----------------
const CATS = [
  { key: 'playtime', label: 'play time', unit: 'h' },
  { key: 'deaths', label: 'deaths' },
  { key: 'mobKills', label: 'mob kills' },
  { key: 'playerKills', label: 'player kills' },
  { key: 'mined', label: 'blocks mined' },
  { key: 'placed', label: 'blocks placed' },
  { key: 'distance', label: 'distance', unit: 'km' },
  { key: 'flown', label: 'elytra', unit: 'km' },
  { key: 'jumps', label: 'jumps' },
  { key: 'damage', label: 'damage dealt' },
  { key: 'fish', label: 'fish caught' },
  { key: 'trades', label: 'villager trades' },
  { key: 'advancements', label: 'advancements' },
  { key: 'chests', label: 'chests opened' },
];

function sum(o) { return o ? Object.values(o).reduce((a, b) => a + b, 0) : 0; }
function top(o, n) {
  return Object.entries(o || {}).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k.replace('minecraft:', ''), v]);
}

const statsCache = new Map();
function readStats(server) {
  const c = statsCache.get(server.id);
  if (c && Date.now() - c.t < 120e3) return c.data;
  const dir = server.world;
  const players = [];
  if (dir) {
    let files = [];
    try { files = fs.readdirSync(path.join(dir, 'stats')).filter(f => f.endsWith('.json')); } catch (e) {}
    for (const f of files) {
      const uuid = f.slice(0, -5);
      try {
        const fp = path.join(dir, 'stats', f);
        const st = JSON.parse(fs.readFileSync(fp, 'utf8')).stats || {};
        const cu = st['minecraft:custom'] || {};
        const g = k => cu['minecraft:' + k] || 0;
        let adv = 0;
        try {
          const a = JSON.parse(fs.readFileSync(path.join(dir, 'advancements', f), 'utf8'));
          adv = Object.entries(a).filter(([k, v]) => v && v.done && !k.includes('recipes/') && !k.endsWith('/root')).length;
        } catch (e) {}
        const cm = Object.entries(cu).filter(([k]) => k.endsWith('_one_cm') && !k.includes('fall') && !k.includes('aviate')).reduce((a, [, v]) => a + v, 0);
        const blocksUsed = Object.entries(st['minecraft:used'] || {}).filter(([k]) => !/(sword|axe|pickaxe|shovel|hoe|bow|crossbow|trident|potion|bucket|pearl|rocket|egg|snowball|bottle|flint|shears|fishing|totem|_on_a_stick|mace|map|book|apple|bread|beef|pork|chicken|mutton|cod|salmon|carrot|potato|stew|cookie|melon_slice|berries|kelp|_soup|pie|spawn_egg)/.test(k)).reduce((a, [, v]) => a + v, 0);
        players.push({
          uuid,
          name: nameOf(uuid),
          lastSeen: fs.statSync(fp).mtimeMs,
          playtime: Math.round(g('play_time') / 20 / 36) / 100,
          deaths: g('deaths'),
          mobKills: g('mob_kills'),
          playerKills: g('player_kills'),
          mined: sum(st['minecraft:mined']),
          placed: blocksUsed,
          distance: Math.round(cm / 1000) / 100,
          flown: Math.round(g('aviate_one_cm') / 1000) / 100,
          jumps: g('jump'),
          damage: Math.round(g('damage_dealt') / 10),
          fish: g('fish_caught'),
          trades: g('traded_with_villager'),
          chests: g('open_chest') + g('open_barrel') + g('open_shulker_box'),
          advancements: adv,
          topMined: top(st['minecraft:mined'], 5),
          topKilled: top(st['minecraft:killed'], 5),
          killedBy: top(st['minecraft:killed_by'], 5),
          topCrafted: top(st['minecraft:crafted'], 5),
        });
        if (!nameOf(uuid)) lookupName(uuid);
      } catch (e) {}
    }
  }
  const data = { players, totals: Object.fromEntries(CATS.map(c => [c.key, Math.round(players.reduce((a, p) => a + p[c.key], 0) * 100) / 100])) };
  statsCache.set(server.id, { t: Date.now(), data });
  return data;
}

// ---------------- daily snapshots for "this week" boards ----------------
const SNAP = path.join(DATA, 'snaps');
fs.mkdirSync(SNAP, { recursive: true });
const today = () => new Date().toLocaleDateString('en-CA');
function snapshot() {
  const f = path.join(SNAP, today() + '.json');
  if (fs.existsSync(f)) return;
  const out = {};
  for (const s of servers().filter(s => s.world)) {
    out[s.id] = {};
    for (const p of readStats(s).players) out[s.id][p.uuid] = Object.fromEntries(CATS.map(c => [c.key, p[c.key]]));
  }
  fs.writeFileSync(f, JSON.stringify(out));
  // keep 60 days
  for (const x of fs.readdirSync(SNAP).sort().slice(0, -60)) fs.unlinkSync(path.join(SNAP, x));
}
setInterval(() => { try { snapshot(); } catch (e) {} }, 10 * 60e3);
setTimeout(() => { try { loadUsercache(); snapshot(); } catch (e) {} }, 5000);

// the snapshot closest to n days ago (or the oldest one we have)
function baseline(days) {
  const want = new Date(Date.now() - days * 864e5).toLocaleDateString('en-CA');
  const files = fs.readdirSync(SNAP).filter(f => f.endsWith('.json')).sort();
  const pick = files.filter(f => f.slice(0, 10) <= want).pop() || files[0];
  if (!pick) return null;
  try { return { date: pick.slice(0, 10), data: JSON.parse(fs.readFileSync(path.join(SNAP, pick), 'utf8')) }; } catch (e) { return null; }
}

// ---------------- badges ----------------
// 3x5 pixel font so the badges stay crisp
const F3 = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100',
  G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111',
  M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101',
  S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101',
  Y: '101101010010010', Z: '111001010100111', '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
  '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111', '9': '111101111001110',
  '.': '000000000000010', '/': '001001010100100', ':': '000010000010000', '-': '000000111000000', ' ': '000000000000000', '!': '010010010000010',
};
function pxText(s, x, y, fill) {
  let d = '';
  for (const ch of s.toUpperCase()) {
    const g = F3[ch] || F3[' '];
    for (let i = 0; i < 15; i++) if (g[i] === '1') d += `M${x + (i % 3)} ${y + ((i / 3) | 0)}h1v1h-1z`;
    x += 4;
  }
  return `<path d="${d}" fill="${fill}"/>`;
}
const pxW = s => s.length * 4 - 1;

function badge88(s) {
  const on = s.online;
  const c = on ? '#3c3' : '#c33';
  const name = s.name.toUpperCase().slice(0, 13);
  const line2 = on ? `${s.players.online}/${s.players.max} ONLINE` : 'OFFLINE';
  const line3 = 'LANDON.COOL';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="88" height="31" viewBox="0 0 88 31" shape-rendering="crispEdges">
<rect width="88" height="31" fill="#000"/><rect x="1" y="1" width="86" height="29" fill="#222"/>
<rect x="1" y="1" width="86" height="1" fill="#555"/><rect x="1" y="1" width="1" height="29" fill="#555"/>
<rect x="2" y="2" width="20" height="27" fill="#5d3b22"/><rect x="2" y="2" width="20" height="6" fill="#4a8a2a"/>
<rect x="2" y="8" width="2" height="2" fill="#4a8a2a"/><rect x="8" y="8" width="2" height="1" fill="#4a8a2a"/><rect x="14" y="8" width="3" height="2" fill="#4a8a2a"/><rect x="6" y="14" width="2" height="2" fill="#6e4a2c"/><rect x="15" y="19" width="2" height="2" fill="#6e4a2c"/><rect x="9" y="23" width="2" height="2" fill="#4a3020"/>
<rect x="22" y="2" width="1" height="27" fill="#000"/>
<rect x="9" y="15" width="6" height="6" fill="#000"/><rect x="10" y="16" width="4" height="4" fill="${c}"/>
${pxText(name, 26, 5, '#fff')}${pxText(line2, 26, 13, c)}${pxText(line3, 26, 21, '#888')}
</svg>`;
}
function badge80(s) {
  const on = s.online;
  const left = s.name.toUpperCase().slice(0, 10);
  const right = on ? `${s.players.online} ON` : 'DOWN';
  const sp = pxW(left) + 6;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="15" viewBox="0 0 80 15" shape-rendering="crispEdges">
<rect width="80" height="15" fill="#000"/><rect x="1" y="1" width="78" height="13" fill="#fff"/>
<rect x="2" y="2" width="${sp - 1}" height="11" fill="#5d3b22"/><rect x="${sp + 2}" y="2" width="${76 - sp}" height="11" fill="${on ? '#3c3' : '#c33'}"/>
${pxText(left, 4, 5, '#fff')}${pxText(right, sp + 4, 5, on ? '#000' : '#fff')}
</svg>`;
}

// ---------------- http ----------------
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json', '.txt': 'text/plain' };

function send(res, code, body, type = 'application/json', extra = {}) {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    const p = u.pathname;
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'nope' });

    if (p === '/api/servers') {
      const st = await getStatus();
      return send(res, 200, st.map(s => ({ ...s, day: summary(s.id, 24), week: summary(s.id, 168) })), 'application/json', { 'access-control-allow-origin': '*' });
    }
    let m;
    if ((m = p.match(/^\/api\/history\/([a-z0-9-]+)$/))) {
      const h = Math.min(Math.max(+u.searchParams.get('h') || 24, 1), 720);
      return send(res, 200, series(m[1], h), 'application/json', { 'access-control-allow-origin': '*' });
    }
    if (p === '/api/stats') {
      loadUsercache();
      const days = +u.searchParams.get('days') || 0;
      const base = days ? baseline(days) : null;
      const out = servers().filter(s => s.world).map(s => {
        const st = readStats(s);
        if (!base) return { id: s.id, name: s.name, ...st };
        // only whats been gained since the baseline day
        const b = base.data[s.id] || {};
        const players = st.players.map(p => {
          const o = { ...p };
          for (const c of CATS) o[c.key] = Math.round((p[c.key] - ((b[p.uuid] || {})[c.key] || 0)) * 100) / 100;
          return o;
        });
        return { id: s.id, name: s.name, players, totals: Object.fromEntries(CATS.map(c => [c.key, Math.round(players.reduce((a, p) => a + Math.max(0, p[c.key]), 0) * 100) / 100])) };
      });
      return send(res, 200, { cats: CATS, servers: out, since: base ? base.date : null }, 'application/json', { 'access-control-allow-origin': '*' });
    }
    if ((m = p.match(/^\/api\/player\/([A-Za-z0-9_-]{1,36})$/))) {
      loadUsercache();
      const q = m[1].toLowerCase();
      const out = [];
      for (const s of servers().filter(s => s.world)) {
        const pl = readStats(s).players.find(x => (x.name && x.name.toLowerCase() === q) || x.uuid === q || x.uuid.slice(0, 8) === q);
        if (pl) out.push({ server: s.id, serverName: s.name, ...pl });
      }
      if (!out.length) {
        // seen online but not in any stats file yet (stats save on leave)
        const se = sessions.concat(events).find(x => x.name && (x.name.toLowerCase() === q || x.uuid === q));
        if (!se) return send(res, 404, { error: 'never played here' });
        return send(res, 200, { name: se.name, uuid: se.uuid, servers: [], activity: playerSessions(se.uuid) });
      }
      return send(res, 200, { name: out[0].name, uuid: out[0].uuid, servers: out, activity: playerSessions(out[0].uuid) });
    }
    if (p === '/api/events') {
      const n = Math.min(+u.searchParams.get('n') || 30, 200);
      const sid = u.searchParams.get('server');
      return send(res, 200, events.filter(e => !sid || e.server === sid).slice(-n).reverse(), 'application/json', { 'access-control-allow-origin': '*' });
    }
    if ((m = p.match(/^\/api\/server\/([a-z0-9-]+)$/))) {
      const conf = servers().find(s => s.id === m[1]);
      if (!conf) return send(res, 404, { error: 'no server' });
      loadUsercache();
      const st = (await getStatus()).find(s => s.id === conf.id);
      const s = conf.world ? readStats(conf) : { players: [], totals: {} };
      const tops = Object.fromEntries(CATS.map(c => [c.key, s.players.filter(p => p[c.key] > 0).sort((a, b) => b[c.key] - a[c.key]).slice(0, 3).map(p => ({ uuid: p.uuid, name: p.name, v: p[c.key] }))]));
      const recent = sessions.filter(x => x.server === conf.id).slice(-15).reverse();
      const now = Object.entries((live[conf.id] || {}).players || {}).map(([uuid, x]) => ({ uuid, name: x.name, since: x.since }));
      return send(res, 200, {
        ...st, day: summary(conf.id, 24), week: summary(conf.id, 168), month: summary(conf.id, 720),
        cats: CATS, tops, totals: s.totals, playerCount: s.players.length, recent, now,
      }, 'application/json', { 'access-control-allow-origin': '*' });
    }
    if ((m = p.match(/^\/badge\/([a-z0-9-]+?)(-80x15)?\.svg$/))) {
      const st = (await getStatus()).find(s => s.id === m[1]);
      if (!st) return send(res, 404, 'no server', 'text/plain');
      return send(res, 200, m[2] ? badge80(st) : badge88(st), 'image/svg+xml', { 'cache-control': 'public, max-age=60', 'access-control-allow-origin': '*' });
    }
    if (p === '/health') return send(res, 200, 'ok', 'text/plain');

    // static files, everything else is the app
    let f = path.normalize(path.join(PUB, decodeURIComponent(p)));
    if (!f.startsWith(PUB)) return send(res, 403, 'no', 'text/plain');
    if (p.endsWith('/') || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(PUB, 'index.html');
    const ext = path.extname(f);
    if (f === path.join(PUB, 'index.html')) {
      // real titles and previews so links look right in discord
      let title = 'landons servers', desc = 'landons minecraft servers. whos on, leaderboards and player stats';
      const pm = p.match(/^\/p\/([A-Za-z0-9_]{1,16})$/), sm = p.match(/^\/s\/([a-z0-9-]+)/);
      if (pm) {
        loadUsercache();
        for (const s of servers().filter(s => s.world)) {
          const pl = readStats(s).players.find(x => x.name && x.name.toLowerCase() === pm[1].toLowerCase());
          if (pl) { title = pl.name + ' - landons servers'; desc = `${pl.playtime}h on ${s.name}, ${pl.deaths} deaths, ${pl.mobKills} mob kills, ${pl.mined} blocks mined`; break; }
        }
      } else if (sm) {
        const st = (await getStatus()).find(s => s.id === sm[1]);
        if (st) { title = st.name + ' - landons servers'; desc = st.online ? `${st.players.online}/${st.players.max} online. join at ${st.join}` : `offline right now. join at ${st.join}`; }
      } else if (p.startsWith('/top')) title = 'leaderboards - landons servers';
      const e = x => x.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const html = fs.readFileSync(f, 'utf8')
        .replace('<title>landons servers</title>', `<title>${e(title)}</title>`)
        .replace(/<meta property="og:title" content="[^"]*">/, `<meta property="og:title" content="${e(title)}">`)
        .replace(/<meta property="og:description" content="[^"]*">/, `<meta property="og:description" content="${e(desc)}">`);
      return send(res, p === '/' || /^\/(top|players|p|s|ridgesmp|buttons)(\/|$)/.test(p) ? 200 : 404, html, TYPES['.html']);
    }
    const cache = /\.(woff2|png)$/.test(p) ? 'public, max-age=86400' : 'no-cache';
    res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': cache, 'x-content-type-options': 'nosniff' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(f).pipe(res);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'broke' });
  }
});
server.listen(PORT, () => console.log('ridgesmp.net on', PORT));
