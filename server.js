// ridgesmp.net
// on the outside a dead minecraft server site. inside, its own game site built
// on bob unblockings games and tools (hosted right here, not mirrored) with stuff
// neither bob nor landon.cool has: cloud saves, live player counts, likes and
// trending, game of the day, requests. no npm packages

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');

const PORT = +process.env.PORT || 8080;
const DATA = process.env.DATA || path.join(__dirname, 'data');
const CONTENT = process.env.CONTENT || path.join(__dirname, 'content');
const PUB = path.join(__dirname, 'public');
const BOB = path.join(CONTENT, 'bob');
const BOB_REPO = 'https://github.com/nodnalnodnal/bobunblocking.online.git';
for (const d of [DATA, CONTENT, path.join(DATA, 'cloud')]) fs.mkdirSync(d, { recursive: true });

const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return d; } };
const writeJson = (f, v) => { fs.writeFileSync(f + '.tmp', JSON.stringify(v)); fs.renameSync(f + '.tmp', f); };
const today = () => new Date().toLocaleDateString('en-CA');

// ---------------- bobs files, kept up to date with git ----------------
function sync() {
  const done = (err, out) => { if (err) console.error('sync', err.message); else console.log('sync ok', (out || '').trim().split('\n').pop()); loadGames(); };
  if (!fs.existsSync(path.join(BOB, '.git'))) execFile('git', ['clone', '--depth', '1', BOB_REPO, BOB], { timeout: 30 * 60e3 }, done);
  else execFile('git', ['-C', BOB, 'pull', '--ff-only', '-q'], { timeout: 10 * 60e3 }, done);
}
setInterval(sync, 36e5);
sync();

let GAMES = [];
const TOOLS = [
  ['calc', 'calculator'], ['graph', 'graphing calculator'], ['convert', 'unit converter'], ['grades', 'grade calculator'],
  ['cite', 'citation maker'], ['flashcards', 'flashcards'], ['notes', 'notes'], ['text', 'text tools'], ['timer', 'timer'],
  ['typing', 'typing test'], ['draw', 'draw'], ['piano', 'piano'], ['noise', 'noise machine'], ['qr', 'qr code maker'], ['random', 'random'],
].map(([id, name]) => ({ id, name }));
function loadGames() {
  try {
    const js = fs.readFileSync(path.join(BOB, 'assets', 'bob.js'), 'utf8');
    const start = js.indexOf('const GAMES = [');
    const block = js.slice(start, js.indexOf('];', start));
    const re = /\[\s*'([^']+)',\s*'([^']*)',\s*'((?:[^'\\]|\\.)*)',\s*'([^']*)'\s*\]/g;
    const out = [];
    let m;
    while ((m = re.exec(block))) if (fs.existsSync(path.join(BOB, 'g', m[1]))) out.push({ id: m[1], name: m[2], desc: m[3].replace(/\\'/g, "'"), cat: m[4] });
    if (out.length) GAMES = out;
  } catch (e) {}
}
loadGames();

// ---------------- stats: plays, time, likes ----------------
const STATS = path.join(DATA, 'stats.json');
const stats = readJson(STATS, { games: {}, days: {}, total: { secs: 0, plays: 0 } });
let dirty = false;
const g = id => (stats.games[id] = stats.games[id] || { plays: 0, secs: 0, likes: 0, likers: {} });
setInterval(() => {
  if (!dirty) return;
  dirty = false;
  // only keep 60 days of daily numbers
  for (const d of Object.keys(stats.days).sort().slice(0, -60)) delete stats.days[d];
  writeJson(STATS, stats);
}, 30e3);

// who is here right now. client ids are random and only live in their browser
const live = new Map(); // cid -> { t, game }
const clientId = s => (typeof s === 'string' && /^[a-z0-9]{8,40}$/i.test(s) ? s : null);
const hashId = s => crypto.createHash('sha256').update('ridge:' + s).digest('hex').slice(0, 16);
function presence() {
  const now = Date.now(), playing = {};
  let online = 0;
  for (const [cid, v] of live) {
    if (now - v.t > 50e3) { live.delete(cid); continue; }
    online++;
    if (v.game) playing[v.game] = (playing[v.game] || 0) + 1;
  }
  return { online, playing };
}

function trending(days) {
  const out = {};
  const keys = Object.keys(stats.days).sort().slice(-days);
  for (const d of keys) for (const [id, s] of Object.entries(stats.days[d])) out[id] = (out[id] || 0) + s;
  return out;
}

function gameOfTheDay(d = today()) {
  if (!GAMES.length) return null;
  const h = crypto.createHash('md5').update('gotd:' + d).digest().readUInt32BE(0);
  return GAMES[h % GAMES.length].id;
}

// ---------------- rate limits ----------------
const hits = new Map();
function limited(req, key, max, windowMs) {
  const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const k = key + ':' + ip, now = Date.now();
  const arr = (hits.get(k) || []).filter(t => now - t < windowMs);
  arr.push(now);
  hits.set(k, arr);
  return arr.length > max;
}
setInterval(() => { const now = Date.now(); for (const [k, a] of hits) if (!a.some(t => now - t < 36e5)) hits.delete(k); }, 10 * 60e3);

// ---------------- cloud saves ----------------
// your whole save (every game) goes up under a code. anyone with the code can load
// it, only whoever has the key can overwrite it
const CLOUD = path.join(DATA, 'cloud');
const WORDS = 'moo cow ridge creeper pickaxe diamond emerald redstone nether ender piston lava torch anvil cobble spruce oak birch slime blaze ghast golem pig sheep llama axolotl bee fox wolf cat frog'.split(' ');
function newCode() {
  for (;;) {
    const b = crypto.randomBytes(4);
    const code = `${WORDS[b[0] % WORDS.length]}-${WORDS[b[1] % WORDS.length]}-${(b.readUInt16BE(2) % 900) + 100}`;
    if (!fs.existsSync(path.join(CLOUD, code + '.json'))) return code;
  }
}
function cloudCleanup() {
  // drop saves nobody touched in 120 days
  for (const f of fs.readdirSync(CLOUD)) {
    const p = path.join(CLOUD, f);
    try { if (Date.now() - fs.statSync(p).mtimeMs > 120 * 864e5) fs.unlinkSync(p); } catch (e) {}
  }
}
setInterval(cloudCleanup, 6 * 36e5);
const cloudSize = () => fs.readdirSync(CLOUD).reduce((a, f) => { try { return a + fs.statSync(path.join(CLOUD, f)).size; } catch (e) { return a; } }, 0);

// ---------------- game requests ----------------
const REQS = path.join(DATA, 'requests.json');
const requests = readJson(REQS, []);

// ---------------- parties ----------------
// a room code friends share. everyone in it sees what the others are playing
const parties = new Map(); // code -> { made, members: Map(cid -> {name, game, t, since}) }
const cleanName = s => String(s || '').replace(/[^a-zA-Z0-9_ -]/g, '').trim().slice(0, 16);
function partyCode() {
  const A = 'BCDFGHJKLMNPQRSTVWXZ';
  for (;;) {
    const b = crypto.randomBytes(4);
    const c = Array.from(b, x => A[x % A.length]).join('');
    if (!parties.has(c)) return c;
  }
}
function partyView(code) {
  const p = parties.get(code);
  if (!p) return null;
  const now = Date.now();
  for (const [cid, m] of p.members) if (now - m.t > 90e3) p.members.delete(cid);
  return { code, members: [...p.members.entries()].map(([cid, m]) => ({ id: hashId(cid).slice(0, 8), name: m.name, game: m.game, since: m.since })) };
}
setInterval(() => {
  for (const [code, p] of parties) { partyView(code); if (!p.members.size && Date.now() - p.made > 10 * 60e3) parties.delete(code); }
}, 60e3);

// ---------------- speedrun times (honor system) ----------------
const RUNS = path.join(DATA, 'runs.json');
const runs = readJson(RUNS, {}); // game -> [{name, ms, at, by}]

// ---------------- admin ----------------
const KEYF = path.join(DATA, 'admin-key.txt');
if (!fs.existsSync(KEYF)) fs.writeFileSync(KEYF, crypto.randomBytes(16).toString('hex') + '\n', { mode: 0o600 });
const ADMIN = fs.readFileSync(KEYF, 'utf8').trim();
const isAdmin = req => {
  const k = String(req.headers['x-admin-key'] || '');
  return k.length === ADMIN.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(ADMIN));
};
// peak online per day for the admin page
const PEAKS = path.join(DATA, 'peaks.json');
const peaks = readJson(PEAKS, {});
setInterval(() => {
  const n = presence().online, d = today();
  if (n > (peaks[d] || 0)) { peaks[d] = n; writeJson(PEAKS, peaks); }
}, 60e3);

// ---------------- ridgle: daily minecraft word ----------------
const WORDLE = 'block,stone,glass,torch,sword,arrow,blaze,ghast,golem,witch,slime,steve,anvil,chest,armor,boots,crops,flint,grass,lever,magma,ocean,sheep,skull,snowy,spawn,trade,vines,wheat,beach,birch,bread,brick,coral,craft,frost,horse,lapis,llama,melon,mossy,paper,shard,smelt,spore,squid,stick,sugar,swamp,water,plank,rails,boats,cocoa,haste,raids,ender,allay,camel,trial,vault,skulk,biome,cliff,apple,honey,tulip,daisy,ingot,blast,smoke,fence,gates,stair,slabs,walls,doors,plate,spear,totem,roots'
  .split(',');
const WORDLE_ALL = new Set(WORDLE.concat('about,above,actor,after,again,agree,alarm,alive,allow,among,angle,angry,apple,award,awful,bacon,badge,baker,basic,beast,begin,being,below,bench,black,blade,blame,blank,blind,bloom,board,bonus,brain,brave,break,brown,build,bunch,burst,cabin,cable,candy,carry,catch,cause,chain,chair,chalk,charm,chase,cheap,check,chief,child,chill,claim,class,clean,clear,climb,clock,close,cloud,coach,coast,count,cover,crash,crazy,cream,crowd,crown,curve,cycle,daily,dance,death,delay,depth,doubt,dough,draft,drain,drama,dream,dress,drink,drive,eagle,early,earth,eight,empty,enemy,enjoy,enter,equal,error,event,every,exact,exist,extra,faith,false,fancy,fault,feast,fence,field,fight,final,first,flame,flash,fleet,float,floor,fluid,focus,force,forge,frame,fresh,front,fruit,funny,ghost,giant,given,glove,grade,grain,grand,grape,graph,great,green,greet,group,guard,guess,guest,guide,happy,heart,heavy,hello,honey,house,human,humor,hurry,ideal,image,index,inner,input,issue,jelly,jewel,joint,judge,juice,knife,knock,label,large,laser,later,laugh,layer,learn,least,leave,level,light,limit,local,logic,loose,lucky,lunch,major,maker,march,match,maybe,metal,might,minor,model,money,month,moral,motor,mount,mouse,mouth,movie,music,never,night,noise,north,novel,nurse,offer,often,order,other,outer,owner,paint,panel,party,peace,pearl,phase,phone,photo,piano,piece,pilot,pitch,place,plain,plane,plant,plate,point,pound,power,press,price,pride,prime,print,prize,proof,proud,queen,quick,quiet,radio,raise,range,rapid,ratio,reach,ready,realm,rider,ridge,right,river,roast,robot,rough,round,route,royal,rural,salad,scale,scare,scene,scope,score,scout,sense,serve,seven,shade,shake,shape,share,sharp,sheet,shelf,shell,shift,shine,shirt,shock,shoot,short,shout,sight,skill,sleep,slice,slide,small,smart,smile,smoke,snake,solid,solve,sound,south,space,spare,speak,speed,spend,spice,spike,split,sport,staff,stage,stair,stake,stand,start,state,steam,steel,steep,still,store,storm,story,strip,study,stuff,style,sunny,super,sweet,swift,table,taste,teach,thank,theme,thick,thing,think,third,three,throw,tiger,tight,timer,title,toast,today,tooth,topic,total,touch,tough,tower,track,trail,train,treat,trend,trial,tribe,trick,truck,truly,trust,truth,twice,uncle,under,union,unity,until,upper,upset,urban,usual,valid,value,video,visit,vital,voice,waste,watch,wheel,where,which,while,white,whole,woman,world,worry,worth,would,wound,write,wrong,yield,young,youth'.split(',')));
function wordOfDay(d = today()) {
  const h = crypto.createHash('md5').update('ridgle:' + d).digest().readUInt32BE(0);
  return WORDLE[h % WORDLE.length];
}
const WRES = path.join(DATA, 'ridgle.json');
const wres = readJson(WRES, {}); // day -> {dist: [1..6, fail], by: {hash: 1}}

// ---------------- live updates (server sent events) ----------------
const streams = new Map(); // res -> party code or null
setInterval(() => {
  if (!streams.size) return;
  const base = presence();
  for (const [res, code] of streams) res.write(`data: ${JSON.stringify(code ? { ...base, party: partyView(code) } : base)}\n\n`);
}, 5000);

// ---------------- http helpers ----------------
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webp': 'image/webp',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.wasm': 'application/wasm', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg',
  '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.mp4': 'video/mp4', '.webm': 'video/webm', '.txt': 'text/plain', '.xml': 'application/xml', '.data': 'application/octet-stream',
  '.unityweb': 'application/octet-stream', '.swf': 'application/x-shockwave-flash', '.webmanifest': 'application/manifest+json', '.map': 'application/json',
};
function send(res, code, body, type = 'application/json', extra = {}) {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...extra });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function body(req, max) {
  return new Promise((ok, no) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > max) { no(new Error('too big')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => { try { ok(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (e) { no(new Error('bad json')); } });
    req.on('error', no);
  });
}
function file(req, res, f, cache) {
  fs.stat(f, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'not found', 'text/plain');
    const type = TYPES[path.extname(f).toLowerCase()] || 'application/octet-stream';
    const headers = { 'content-type': type, 'content-length': st.size, 'cache-control': cache, 'x-content-type-options': 'nosniff', 'accept-ranges': 'bytes', 'last-modified': st.mtime.toUTCString() };
    if (req.headers['if-modified-since'] && new Date(req.headers['if-modified-since']) >= new Date(st.mtime.toUTCString())) { res.writeHead(304, headers); return res.end(); }
    const range = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    if (range) {
      const start = range[1] ? +range[1] : 0, end = range[2] ? Math.min(+range[2], st.size - 1) : st.size - 1;
      if (start > end) { res.writeHead(416, { 'content-range': `bytes */${st.size}` }); return res.end(); }
      res.writeHead(206, { ...headers, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${st.size}` });
      return req.method === 'HEAD' ? res.end() : fs.createReadStream(f, { start, end }).pipe(res);
    }
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(f).pipe(res);
  });
}
const inside = (root, p) => { const f = path.normalize(path.join(root, p)); return f.startsWith(root + path.sep) || f === root ? f : null; };

// ---------------- routes ----------------
http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, 'http://x');
    const p = decodeURIComponent(u.pathname);
    let m;

    // api
    if (p === '/api/games') {
      const pr = presence(), week = trending(7);
      return send(res, 200, {
        gotd: gameOfTheDay(),
        online: pr.online,
        games: GAMES.map(x => ({ ...x, plays: (stats.games[x.id] || {}).plays || 0, likes: (stats.games[x.id] || {}).likes || 0, hours: Math.round(((stats.games[x.id] || {}).secs || 0) / 360) / 10, week: Math.round((week[x.id] || 0) / 60), now: pr.playing[x.id] || 0 })),
        tools: TOOLS,
        total: { hours: Math.round(stats.total.secs / 3600), plays: stats.total.plays },
      });
    }
    if (p === '/api/live') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive', 'x-accel-buffering': 'no' });
      const pc = String(u.searchParams.get('party') || '').toUpperCase();
      const code = parties.has(pc) ? pc : null;
      res.write(`retry: 5000\ndata: ${JSON.stringify(code ? { ...presence(), party: partyView(code) } : presence())}\n\n`);
      streams.set(res, code);
      req.on('close', () => streams.delete(res));
      return;
    }
    if (p === '/api/hb' && req.method === 'POST') {
      // heartbeat every 20s. counts you as online and adds play time to the game
      const b = await body(req, 2000);
      const cid = clientId(b.cid);
      if (!cid || limited(req, 'hb', 40, 60e3)) return send(res, 429, { error: 'slow down' });
      const game = GAMES.some(x => x.id === b.game) ? b.game : null;
      const prev = live.get(cid);
      if (game && prev && prev.game === game && Date.now() - prev.t < 40e3) {
        const s = Math.round(Math.min(Date.now() - prev.t, 30e3) / 1000);
        g(game).secs += s;
        stats.total.secs += s;
        const d = (stats.days[today()] = stats.days[today()] || {});
        d[game] = (d[game] || 0) + s;
        dirty = true;
      }
      live.set(cid, { t: Date.now(), game });
      const pc = String(b.party || '').toUpperCase(), party = parties.get(pc);
      if (party) {
        const mem = party.members.get(cid);
        const name = cleanName(b.name) || (mem && mem.name) || 'someone';
        party.members.set(cid, { name, game, t: Date.now(), since: mem && mem.game === game ? mem.since : Date.now() });
        return send(res, 200, { ...presence(), party: partyView(pc) });
      }
      return send(res, 200, { ...presence(), party: pc ? null : undefined });
    }
    if ((m = p.match(/^\/api\/play\/([a-z0-9_-]+)$/)) && req.method === 'POST') {
      if (!GAMES.some(x => x.id === m[1]) || limited(req, 'play', 30, 60e3)) return send(res, 429, { error: 'nope' });
      g(m[1]).plays++;
      stats.total.plays++;
      dirty = true;
      return send(res, 200, { plays: g(m[1]).plays });
    }
    if ((m = p.match(/^\/api\/like\/([a-z0-9_-]+)$/)) && req.method === 'POST') {
      const b = await body(req, 2000);
      const cid = clientId(b.cid);
      if (!cid || !GAMES.some(x => x.id === m[1]) || limited(req, 'like', 30, 60e3)) return send(res, 429, { error: 'nope' });
      const s = g(m[1]), h = hashId(cid);
      if (b.on && !s.likers[h]) { s.likers[h] = 1; s.likes++; }
      if (!b.on && s.likers[h]) { delete s.likers[h]; s.likes--; }
      dirty = true;
      return send(res, 200, { likes: s.likes, on: !!s.likers[h] });
    }
    if (p === '/api/cloud' && req.method === 'POST') {
      if (limited(req, 'cloud', 12, 36e5)) return send(res, 429, { error: 'too many saves, wait a bit' });
      let b;
      try { b = await body(req, 8e6); } catch (e) { return send(res, 413, { error: e.message === 'too big' ? 'save is over 8mb' : 'bad save' }); }
      if (!b.data || b.data.bob !== 1) return send(res, 400, { error: 'bad save' });
      if (cloudSize() > 3e9) return send(res, 507, { error: 'cloud is full, tell landon' });
      let code = typeof b.code === 'string' ? b.code.toLowerCase() : null, key = b.key;
      if (code) {
        if (!/^[a-z]+-[a-z]+-\d{3}$/.test(code)) return send(res, 400, { error: 'bad code' });
        const old = readJson(path.join(CLOUD, code + '.json'), null);
        if (!old || old.keyHash !== hashId(String(key))) return send(res, 403, { error: 'thats not your save' });
      } else {
        code = newCode();
        key = crypto.randomBytes(12).toString('hex');
      }
      writeJson(path.join(CLOUD, code + '.json'), { keyHash: hashId(key), at: Date.now(), data: b.data });
      return send(res, 200, { code, key, at: Date.now() });
    }
    if ((m = p.match(/^\/api\/cloud\/([a-z]+-[a-z]+-\d{3})$/))) {
      if (limited(req, 'cloudget', 30, 36e5)) return send(res, 429, { error: 'slow down' });
      const f = path.join(CLOUD, m[1] + '.json');
      const s = readJson(f, null);
      if (!s) return send(res, 404, { error: 'no save with that code' });
      fs.utimesSync(f, new Date(), new Date());
      return send(res, 200, { at: s.at, data: s.data });
    }
    if (p === '/api/requests' && req.method === 'GET') {
      return send(res, 200, requests.filter(r => !r.hidden).map(r => ({ id: r.id, name: r.name, votes: r.votes, at: r.at, done: !!r.done })).sort((a, b) => b.votes - a.votes || b.at - a.at));
    }
    if (p === '/api/requests' && req.method === 'POST') {
      const b = await body(req, 2000);
      const cid = clientId(b.cid);
      const name = String(b.name || '').replace(/[^\w .:'!&+-]/g, '').trim().slice(0, 48);
      if (!cid || name.length < 2) return send(res, 400, { error: 'type a game name' });
      if (limited(req, 'req', 5, 36e5)) return send(res, 429, { error: 'thats enough requests for now' });
      const dup = requests.find(r => r.name.toLowerCase() === name.toLowerCase());
      if (dup) { if (!dup.voters.includes(hashId(cid))) { dup.voters.push(hashId(cid)); dup.votes++; } }
      else requests.push({ id: crypto.randomBytes(4).toString('hex'), name, votes: 1, voters: [hashId(cid)], at: Date.now() });
      writeJson(REQS, requests);
      return send(res, 200, { ok: true });
    }
    if ((m = p.match(/^\/api\/requests\/([a-f0-9]{8})\/vote$/)) && req.method === 'POST') {
      const b = await body(req, 2000);
      const cid = clientId(b.cid);
      const r = requests.find(x => x.id === m[1]);
      if (!cid || !r || limited(req, 'vote', 30, 36e5)) return send(res, 400, { error: 'nope' });
      const h = hashId(cid);
      if (!r.voters.includes(h)) { r.voters.push(h); r.votes++; writeJson(REQS, requests); }
      return send(res, 200, { votes: r.votes });
    }

    // parties
    if (p === '/api/party' && req.method === 'POST') {
      const b = await body(req, 2000);
      const cid = clientId(b.cid), name = cleanName(b.name);
      if (!cid || name.length < 2) return send(res, 400, { error: 'pick a name first, 2 to 16 letters' });
      if (limited(req, 'party', 10, 36e5)) return send(res, 429, { error: 'slow down' });
      const code = partyCode();
      parties.set(code, { made: Date.now(), members: new Map([[cid, { name, game: null, t: Date.now(), since: Date.now() }]]) });
      return send(res, 200, partyView(code));
    }
    if ((m = p.match(/^\/api\/party\/([A-Za-z]{4})\/join$/)) && req.method === 'POST') {
      const b = await body(req, 2000);
      const cid = clientId(b.cid), name = cleanName(b.name), code = m[1].toUpperCase();
      const party = parties.get(code);
      if (!cid || name.length < 2) return send(res, 400, { error: 'pick a name first, 2 to 16 letters' });
      if (!party) return send(res, 404, { error: 'no party with that code' });
      if (party.members.size >= 20 && !party.members.has(cid)) return send(res, 409, { error: 'that party is full' });
      party.members.set(cid, { name, game: null, t: Date.now(), since: Date.now() });
      return send(res, 200, partyView(code));
    }
    if ((m = p.match(/^\/api\/party\/([A-Za-z]{4})\/leave$/)) && req.method === 'POST') {
      const b = await body(req, 2000);
      const party = parties.get(m[1].toUpperCase());
      if (party) party.members.delete(clientId(b.cid));
      return send(res, 200, { ok: true });
    }

    // speedrun times
    if ((m = p.match(/^\/api\/runs\/([a-z0-9_-]+)$/))) {
      if (!GAMES.some(x => x.id === m[1])) return send(res, 404, { error: 'no game' });
      if (req.method === 'POST') {
        const b = await body(req, 2000);
        const cid = clientId(b.cid), name = cleanName(b.name), ms = Math.round(+b.ms);
        if (!cid || name.length < 2) return send(res, 400, { error: 'pick a name, 2 to 16 letters' });
        if (!(ms >= 1000 && ms < 864e5)) return send(res, 400, { error: 'that time doesnt look right' });
        if (limited(req, 'run', 10, 36e5)) return send(res, 429, { error: 'slow down' });
        const list = (runs[m[1]] = runs[m[1]] || []), by = hashId(cid);
        const old = list.find(r => r.by === by);
        if (old) { if (ms < old.ms) Object.assign(old, { name, ms, at: Date.now() }); }
        else list.push({ name, ms, at: Date.now(), by });
        list.sort((a, b) => a.ms - b.ms);
        list.splice(100);
        writeJson(RUNS, runs);
      }
      return send(res, 200, (runs[m[1]] || []).slice(0, 15).map(r => ({ name: r.name, ms: r.ms, at: r.at })));
    }

    // ridgle
    if (p === '/api/ridgle' && req.method === 'GET') {
      const d = today(), r = wres[d] || { dist: [0, 0, 0, 0, 0, 0, 0] };
      return send(res, 200, { day: d, n: Object.keys(wres).sort().indexOf(d) + 1 || Object.keys(wres).length + 1, dist: r.dist, words: [...WORDLE_ALL] });
    }
    if (p === '/api/ridgle/guess' && req.method === 'POST') {
      // the answer never leaves the server, you only get colors back
      const b = await body(req, 2000);
      const guess = String(b.guess || '').toLowerCase();
      if (limited(req, 'guess', 60, 60e3)) return send(res, 429, { error: 'slow down' });
      if (!/^[a-z]{5}$/.test(guess) || !WORDLE_ALL.has(guess)) return send(res, 400, { error: 'not in the word list' });
      const ans = wordOfDay().split(''), out = Array(5).fill('x'), left = {};
      guess.split('').forEach((c, i) => { if (c === ans[i]) out[i] = 'g'; else left[ans[i]] = (left[ans[i]] || 0) + 1; });
      guess.split('').forEach((c, i) => { if (out[i] !== 'g' && left[c]) { out[i] = 'y'; left[c]--; } });
      return send(res, 200, { colors: out.join(''), win: out.every(c => c === 'g') });
    }
    if (p === '/api/ridgle/done' && req.method === 'POST') {
      const b = await body(req, 2000);
      const cid = clientId(b.cid), tries = +b.tries;
      const d = today(), r = (wres[d] = wres[d] || { dist: [0, 0, 0, 0, 0, 0, 0], by: {} });
      if (cid && !r.by[hashId(cid)] && tries >= 1 && tries <= 7) { r.by[hashId(cid)] = 1; r.dist[tries - 1]++; writeJson(WRES, wres); }
      return send(res, 200, { dist: r.dist, answer: tries === 7 ? wordOfDay() : undefined });
    }

    // admin
    if (p.startsWith('/api/admin/')) {
      if (!isAdmin(req)) return send(res, 401, { error: 'wrong key' });
      if (p === '/api/admin/stats') {
        const days = Object.keys(stats.days).sort().slice(-14).map(d => ({ day: d, mins: Math.round(Object.values(stats.days[d]).reduce((a, x) => a + x, 0) / 60), games: Object.keys(stats.days[d]).length, peak: peaks[d] || 0 }));
        return send(res, 200, { days, total: stats.total, online: presence().online, parties: parties.size, cloud: { saves: fs.readdirSync(CLOUD).length, mb: Math.round(cloudSize() / 1e6) }, requests, runs: Object.fromEntries(Object.entries(runs).map(([k, v]) => [k, v.length])) });
      }
      if ((m = p.match(/^\/api\/admin\/requests\/([a-f0-9]{8})$/)) && req.method === 'POST') {
        const b = await body(req, 2000);
        const r = requests.find(x => x.id === m[1]);
        if (!r) return send(res, 404, { error: 'no request' });
        if ('done' in b) r.done = !!b.done;
        if ('hidden' in b) r.hidden = !!b.hidden;
        writeJson(REQS, requests);
        return send(res, 200, { ok: true });
      }
      if ((m = p.match(/^\/api\/admin\/runs\/([a-z0-9_-]+)$/)) && req.method === 'POST') {
        const b = await body(req, 2000);
        runs[m[1]] = (runs[m[1]] || []).filter(r => !(r.name === b.name && r.ms === b.ms));
        writeJson(RUNS, runs);
        return send(res, 200, { ok: true });
      }
      return send(res, 404, { error: 'no' });
    }
    if (p === '/health') return send(res, 200, 'ok', 'text/plain');
    if (p === '/robots.txt') return send(res, 200, 'User-agent: *\nDisallow: /\n', 'text/plain');

    // old bob links
    if (p === '/games/' || p === '/games') {
      const id = u.searchParams.get('g');
      res.writeHead(302, { location: id ? '/play/' + encodeURIComponent(id) : '/' });
      return res.end();
    }

    // bobs game files, tools and the assets they need, straight from the clone
    if (/^\/(g|tools|assets)\//.test(p)) {
      let f = inside(BOB, p);
      if (!f) return send(res, 403, 'no', 'text/plain');
      if (p.endsWith('/')) f = path.join(f, 'index.html');
      return file(req, res, f, p.startsWith('/g/') ? 'public, max-age=86400' : 'no-cache');
    }

    // ridges own stuff
    if (p.startsWith('/r/')) {
      const f = inside(PUB, p);
      return f ? file(req, res, f, /\.(png|woff2)$/.test(f) ? 'public, max-age=86400' : 'no-cache') : send(res, 403, 'no', 'text/plain');
    }
    if (p === '/sw.js') { res.setHeader('service-worker-allowed', '/'); return file(req, res, path.join(PUB, 'r', 'sw.js'), 'no-cache'); }
    if (p === '/favicon.ico') return file(req, res, path.join(PUB, 'r', 'icon.png'), 'public, max-age=86400');

    // everything else is the app (or the dead server page, until you know the code)
    const known = p === '/' || /^\/(play\/[a-z0-9_-]+|use\/[a-z]+|stuff|me|cloud|requests|top|party|ridgle|oracle|admin|cow)\/?$/.test(p);
    return send(res, known ? 200 : 404, fs.readFileSync(path.join(PUB, 'index.html'), 'utf8'), TYPES['.html']);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, { error: 'broke' });
  }
}).listen(PORT, () => console.log('ridgesmp.net on', PORT));
