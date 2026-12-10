const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => (n == null ? '-' : Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 }));
const head = (uuid, s = 16) => `https://mc-heads.net/avatar/${uuid}/${s}`;
const pname = p => p.name || p.uuid.slice(0, 8);
const ago = t => {
  const s = (Date.now() - t) / 1000;
  if (s < 3600) return Math.max(1, Math.round(s / 60)) + 'm ago';
  if (s < 86400) return Math.round(s / 3600) + 'h ago';
  if (s < 86400 * 60) return Math.round(s / 86400) + 'd ago';
  return new Date(t).toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
};
const get = u => fetch(u).then(r => (r.ok ? r.json() : Promise.reject(r.status)));

// § color codes to html
function motd(s) {
  let out = '', cls = [], col = '';
  const parts = String(s || '').split('§');
  out += esc(parts[0]);
  for (const p of parts.slice(1)) {
    const c = p[0] ? p[0].toLowerCase() : '';
    if (/[0-9a-f]/.test(c)) { col = 'c' + c; cls = []; }
    else if (c === 'l') cls.push('bold');
    else if (c === 'o') cls.push('ital');
    else if (c === 'r') { col = ''; cls = []; }
    const t = p.slice(1);
    if (t) out += `<span class="${[col, ...cls].join(' ')}">${esc(t)}</span>`;
  }
  return out;
}

function spark(h, hours = 24, W = 300, H = 40) {
  const pts = h.points;
  if (pts.length < 2) return '<span class="dim">no history yet, give it a bit</span>';
  const max = Math.max(1, ...pts.map(p => p.players));
  const span = hours * 36e5, t0 = Date.now() - span, bw = W / (span / h.bucket);
  let bars = '';
  for (const p of pts) {
    const x = ((p.t - t0) / span) * W;
    const w = Math.max(1, bw - (bw > 3 ? 1 : 0)).toFixed(1);
    if (p.up < 0.5) { bars += `<rect x="${x.toFixed(1)}" y="${H - 3}" width="${w}" height="3" fill="#e04545"><title>down</title></rect>`; continue; }
    const bh = Math.max(1, (p.players / max) * (H - 4));
    bars += `<rect x="${x.toFixed(1)}" y="${(H - bh).toFixed(1)}" width="${w}" height="${bh.toFixed(1)}" fill="#5d9b2f"><title>${new Date(p.t).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit' })}: ${p.players}</title></rect>`;
  }
  const lbl = hours <= 24 ? '24h ago' : hours <= 168 ? '7 days ago' : '30 days ago';
  return `<svg class="spark" width="100%" style="max-width:${W}px" viewBox="0 0 ${W} ${H + 12}" preserveAspectRatio="none"><rect width="${W}" height="${H}" fill="#111"/>${bars}<text x="0" y="${H + 10}">${lbl}</text><text x="${W}" y="${H + 10}" text-anchor="end">now  peak ${max}</text></svg>`;
}

const sname = id => ({ ridge: 'RidgeSMP', creative: 'Creative', chaos: 'ChaosCraft' }[id] || id);
function feed(list) {
  if (!list.length) return '<p class="dim">nothing yet. this fills up as people join and leave</p>';
  return `<ul class="feed">${list.map(e => {
    const who = e.uuid ? `<a class="who" href="/p/${esc(e.name)}"><img src="${head(e.uuid)}" alt="" loading="lazy">${esc(e.name)}</a>` : '';
    const sv = `<a href="/s/${e.server}">${esc(sname(e.server))}</a>`;
    const txt = e.type === 'join' ? `${who} joined ${sv}` : e.type === 'leave' ? `${who} left ${sv}${e.mins ? ` after ${e.mins < 60 ? e.mins + 'm' : (e.mins / 60).toFixed(1) + 'h'}` : ''}` : e.type === 'up' ? `${sv} <span class="ca">came back up</span>` : `${sv} <span class="cc">went down</span>`;
    return `<li><span class="dim">${ago(e.t)}</span> ${txt}</li>`;
  }).join('')}</ul>`;
}

// ---------------- pages ----------------
async function servers() {
  document.title = 'ridgesmp.net';
  const list = await get('/api/servers');
  const total = list.reduce((a, s) => a + (s.online ? s.players.online : 0), 0);
  app.innerHTML = `<h1>${total ? total + ' online right now' : 'nobody on right now'}</h1>
<p class="dim">landons minecraft servers. ridgesmp shut down but the domain stuck around, so now it keeps track of all of them</p>
${list.map(s => `<div class="srv" id="s-${s.id}">
  <img class="fav" src="${s.favicon || '/assets/icon.png'}" alt="">
  <div>
    <div class="name"><span class="dot${s.online ? ' on' : ''}"></span><a href="/s/${s.id}" style="color:inherit">${esc(s.name)}</a>${s.version ? `<span class="dim" style="font-size:11px">${esc(s.version)}</span>` : ''}</div>
    <div class="motd">${s.online ? motd(s.motd) : '<span class="cc">offline</span>'}</div>
  </div>
  <div class="right">${s.online ? `<div class="count">${s.players.online}/${s.players.max}</div>players` : ''}</div>
  <div class="info">
    <span>${esc(s.note)}</span>
    ${s.online && s.latency != null ? `<span>ping <b>${s.latency}ms</b></span>` : ''}
    ${s.day.uptime != null ? `<span>up <b>${s.day.uptime}%</b> today</span><span>peak <b>${s.day.peak}</b></span>` : ''}
  </div>
  <div class="extra">
    <div>
      <div class="join"><code>${esc(s.join)}</code><button data-copy="${esc(s.join)}">copy ip</button></div>
      ${s.online && s.players.sample.length ? `<div class="heads" style="margin-top:8px">${s.players.sample.map(p => `<a href="/p/${esc(p.name)}"><img src="${head(p.id)}" alt="" loading="lazy">${esc(p.name)}</a>`).join('')}</div>` : ''}
    </div>
    <div data-hist="${s.id}"></div>
  </div>
</div>`).join('')}
<h2>whats been happening</h2><div id="feed"><p class="dim">loading</p></div>`;
  get('/api/events?n=15').then(ev => { $('#feed').innerHTML = feed(ev); }).catch(() => {});
  for (const el of app.querySelectorAll('[data-hist]')) get('/api/history/' + el.dataset.hist + '?h=24').then(h => { el.innerHTML = spark(h); }).catch(() => {});
  $('#upd').textContent = 'checked ' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

async function serverPage(id, hours) {
  hours = +hours || 24;
  const d = await get('/api/server/' + id).catch(() => null);
  if (!d) { app.innerHTML = '<h1>404</h1><p class="dim">no server called that</p>'; return; }
  document.title = d.name + ' - ridgesmp.net';
  app.innerHTML = `<div class="prof"><img class="fav" src="${d.favicon || '/assets/icon.png'}" width="64" height="64" style="image-rendering:pixelated;background:#000" alt="">
<div><h1><span class="dot${d.online ? ' on' : ''}"></span> ${esc(d.name)}</h1><div class="motd">${d.online ? motd(d.motd) : '<span class="cc">offline</span>'}</div>
<p class="dim">${esc(d.note)}</p>
<div class="join"><code>${esc(d.join)}</code><button data-copy="${esc(d.join)}">copy ip</button></div></div></div>
<div class="grid" style="margin-top:16px">
<div class="stat"><span>online now</span><b>${d.online ? d.players.online + '/' + d.players.max : 'down'}</b></div>
<div class="stat"><span>version</span><b style="font-size:12px">${esc(d.version || '-')}</b></div>
<div class="stat"><span>uptime 24h / 7d</span><b>${d.day.uptime ?? '-'}% / ${d.week.uptime ?? '-'}%</b></div>
<div class="stat"><span>peak 24h / 7d / 30d</span><b>${d.day.peak ?? '-'} / ${d.week.peak ?? '-'} / ${d.month.peak ?? '-'}</b></div>
<div class="stat"><span>players ever</span><b>${d.playerCount}</b></div>
<div class="stat"><span>hours played total</span><b>${fmt(d.totals.playtime)}</b></div>
</div>
<h2>players online</h2>
<div class="tabs">${[24, 168, 720].map(h => `<a class="btn${h === hours ? ' on' : ''}" href="/s/${id}/${h}">${h === 24 ? '24 hours' : h === 168 ? '7 days' : '30 days'}</a>`).join('')}</div>
<div id="chart"></div>
${d.now.length ? `<h2>on right now</h2><div class="heads">${d.now.map(p => `<a href="/p/${esc(p.name)}"><img src="${head(p.uuid)}" alt="">${esc(p.name)} <span class="dim">${ago(p.since).replace(' ago', '')}</span></a>`).join('')}</div>` : ''}
${d.playerCount ? `<h2>top players</h2><div class="lists">${d.cats.filter(c => d.tops[c.key].length).map(c => `<div><h3><a href="/top/${id}/${c.key}" style="color:inherit">${c.label}</a></h3><ol>${d.tops[c.key].map(p => `<li><a href="/p/${esc(p.name || p.uuid)}">${esc(p.name || p.uuid.slice(0, 8))}</a> <span class="dim">${fmt(p.v)}${c.unit ? ' ' + c.unit : ''}</span></li>`).join('')}</ol></div>`).join('')}</div>` : ''}
<h2>recent sessions</h2>${d.recent.length ? `<table>${d.recent.map(x => `<tr><td><a class="who" href="/p/${esc(x.name)}"><img src="${head(x.uuid)}" alt="" loading="lazy">${esc(x.name)}</a></td><td class="n dim">${new Date(x.start).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td><td class="n">${dur(x.end - x.start)}</td></tr>`).join('')}</table>` : '<p class="dim">none tracked yet</p>'}`;
  get(`/api/history/${id}?h=${hours}`).then(h => { $('#chart').innerHTML = spark(h, hours, 900, 120); }).catch(() => {});
}
const dur = ms => { const m = Math.round(ms / 60e3); return m < 60 ? m + 'm' : (m / 60).toFixed(1) + 'h'; };

function heatmap(heat) {
  const max = Math.max(1, ...heat);
  const days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  let h = '<div class="heat">';
  for (let d = 0; d < 7; d++) {
    h += `<span class="dim">${days[d]}</span>`;
    for (let hr = 0; hr < 24; hr++) {
      const v = heat[d * 24 + hr];
      h += `<i title="${days[d]} ${hr}:00, ${v} min" style="background:${v ? `rgba(121,192,67,${0.15 + 0.85 * v / max})` : '#1d1d1d'}"></i>`;
    }
  }
  return h + '</div><p class="dim" style="font-size:11px">when they play, by hour of the week (new york time)</p>';
}

const statsP = {};
const stats = (days = 0) => (statsP[days] = statsP[days] || get('/api/stats' + (days ? '?days=' + days : '')));

async function board(sid, cat) {
  const days = +new URLSearchParams(location.search).get('days') || 0;
  const d = await stats(days);
  const q = days ? '?days=' + days : '';
  const srv = d.servers.find(s => s.id === sid) || d.servers.find(s => s.players.length) || d.servers[0];
  const c = d.cats.find(x => x.key === cat) || d.cats[0];
  document.title = c.label + ' - ridgesmp.net';
  const rows = srv.players.filter(p => p[c.key] > 0).sort((a, b) => b[c.key] - a[c.key]);
  const max = rows.length ? rows[0][c.key] : 1;
  app.innerHTML = `<h1>leaderboards</h1>
<div class="tabs">${[[0, 'all time'], [7, 'this week'], [30, 'this month']].map(([n, l]) => `<a class="btn${n === days ? ' on' : ''}" href="/top/${srv.id}/${c.key}${n ? '?days=' + n : ''}">${l}</a>`).join('')}</div>
${days && d.since ? `<p class="dim">counting since ${d.since}. this only goes back as far as the site has been running</p>` : ''}
<div class="tabs">${d.servers.map(s => `<a class="btn${s.id === srv.id ? ' on' : ''}" href="/top/${s.id}/${c.key}${q}">${esc(s.name)} (${s.players.length})</a>`).join('')}</div>
<div class="tabs">${d.cats.map(x => `<a class="btn${x.key === c.key ? ' on' : ''}" href="/top/${srv.id}/${x.key}${q}">${x.label}</a>`).join('')}</div>
${rows.length ? `<table><tr><th>#</th><th>player</th><th style="text-align:right">${c.label}${c.unit ? ' (' + c.unit + ')' : ''}</th></tr>
${rows.map((p, i) => `<tr class="g${i + 1}"><td class="rk">${i + 1}</td><td><a class="who" href="/p/${esc(p.name || p.uuid)}"><img src="${head(p.uuid)}" alt="" loading="lazy">${esc(pname(p))}</a><span class="bar" style="width:${Math.max(1, (p[c.key] / max) * 100)}%"></span></td><td class="n">${fmt(p[c.key])}</td></tr>`).join('')}
</table>
<p class="dim">everyone together: ${fmt(srv.totals[c.key])}${c.unit ? ' ' + c.unit : ''}. stats come straight from the world files and update every couple minutes</p>` : '<p class="dim">nobody has any of this yet</p>'}`;
}

async function players() {
  document.title = 'players - ridgesmp.net';
  const d = await stats();
  const all = new Map();
  for (const s of d.servers) for (const p of s.players) {
    const k = p.uuid;
    const cur = all.get(k) || { ...p, playtime: 0, servers: [], lastSeen: 0 };
    cur.playtime += p.playtime;
    cur.servers.push(s.name);
    cur.lastSeen = Math.max(cur.lastSeen, p.lastSeen);
    cur.name = cur.name || p.name;
    all.set(k, cur);
  }
  const list = [...all.values()].sort((a, b) => b.lastSeen - a.lastSeen);
  app.innerHTML = `<h1>players</h1>
<p class="dim">everyone who has ever joined. ${list.length} people</p>
<input type="search" id="q" placeholder="find someone" autocomplete="off">
<table id="pl" style="margin-top:10px"><tr><th>player</th><th>servers</th><th style="text-align:right">hours</th><th style="text-align:right">last seen</th></tr>
${list.map(p => `<tr data-n="${esc((p.name || p.uuid).toLowerCase())}"><td><a class="who" href="/p/${esc(p.name || p.uuid)}"><img src="${head(p.uuid)}" alt="" loading="lazy">${esc(pname(p))}</a></td><td class="dim">${esc(p.servers.join(', '))}</td><td class="n">${fmt(p.playtime)}</td><td class="n dim">${ago(p.lastSeen)}</td></tr>`).join('')}</table>`;
  $('#q').oninput = e => {
    const q = e.target.value.toLowerCase();
    for (const tr of app.querySelectorAll('#pl tr[data-n]')) tr.style.display = tr.dataset.n.includes(q) ? '' : 'none';
  };
}

const LISTS = [['topMined', 'mined the most'], ['topKilled', 'killed the most'], ['killedBy', 'killed by'], ['topCrafted', 'crafted the most']];
async function player(name) {
  let d;
  try { d = await get('/api/player/' + encodeURIComponent(name)); }
  catch (e) { app.innerHTML = `<h1>${esc(name)}</h1><p class="dim">never played on any of these servers</p><p><a href="/players">see everyone who has</a></p>`; return; }
  const n = d.name || d.uuid.slice(0, 8);
  document.title = n + ' - ridgesmp.net';
  const s = await stats();
  app.innerHTML = `<div class="prof">
  <img class="body" src="https://mc-heads.net/body/${d.uuid}/100" width="100" alt="">
  <div style="flex:1;min-width:260px">
    <h1>${esc(n)}</h1>
    <p class="dim">${d.servers.length ? `plays on ${d.servers.map(x => esc(x.serverName)).join(', ')}. last seen ${ago(Math.max(...d.servers.map(x => x.lastSeen)))}` : 'new here, stats show up after they log off once'}</p>
    ${d.activity && d.activity.recent.length ? `<h2>activity</h2><p class="dim">${dur(d.activity.tracked * 60e3)} online since tracking started</p>${heatmap(d.activity.heat)}
    <table style="margin-top:10px">${d.activity.recent.slice(0, 10).map(x => `<tr><td><a href="/s/${x.server}">${esc(sname(x.server))}</a></td><td class="n dim">${new Date(x.start).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</td><td class="n">${x.end ? dur(x.end - x.start) : '<span class="ca">online now</span>'}</td></tr>`).join('')}</table>` : ''}
    ${d.servers.map(x => `<h2>${esc(x.serverName)}</h2>
    <div class="grid">${s.cats.map(c => `<a class="stat" href="/top/${x.server}/${c.key}" style="color:inherit"><span>${c.label}</span><b>${fmt(x[c.key])}${c.unit ? ' ' + c.unit : ''}</b></a>`).join('')}</div>
    <div class="lists">${LISTS.filter(([k]) => x[k] && x[k].length).map(([k, label]) => `<div><h3>${label}</h3><ol>${x[k].map(([what, v]) => `<li>${esc(what.replace(/_/g, ' '))} <span class="dim">${fmt(v)}</span></li>`).join('')}</ol></div>`).join('')}</div>`).join('')}
  </div>
</div>`;
}

function ridgesmp() {
  document.title = 'ridgesmp - ridgesmp.net';
  app.innerHTML = `<div class="prose">
<h1>what was ridgesmp</h1>
<p>a survival pvp server landon ran for his friends in 2026. stealing and griefing were allowed, hacking was not. it shut down but the world is still around and it is the test server now, so its stats are still on the <a href="/top/ridge/playtime">leaderboards</a></p>
<h2>how it went</h2>
<div class="timeline">
<p><b>may 2026</b>set up from scratch with docker on a debian box. java and bedrock both worked through geyser</p>
<p><b>summer</b>plugins piled up. crates, kits, graves, chest shops, voice chat, random teleport</p>
<p><b>one bad morning</b>a docker auto update broke level.dat. the world came back from the 3am backup and nobody lost much</p>
<p><b>fall</b>a creative server for building got added next to it. there was also a plan to rebuild it as a factions server, that never launched</p>
<p><b>later</b>ridgesmp shut down. the world became the test server and this domain turned into the page you are on</p>
</div>
<h2>the rules</h2>
<ul>
<li>stealing and griefing are fine, just dont do the same thing to someone over and over</li>
<li>pvp is on. no spawn killing</li>
<li>no hacks, no dupes</li>
<li>no racism, hate speech, harassment or doxxing</li>
<li>no spam, no advertising other servers</li>
<li>respect the staff</li>
</ul>
<h2>the plugins</h2>
<p class="dim">paper with essentialsx, luckperms, geyser and floodgate, simple voice chat, gravesx, quickshop, crazycrates, betterrtp, vault, votifier and a couple of landons own command plugins</p>
<h2>staff</h2>
<p><a class="who" href="/p/mrcowlord" style="display:inline-flex;gap:6px;align-items:center"><img src="${head('ae495aee-f30b-4c07-8f5a-c92db452b4dd')}" class="head" width="16" alt="">mrcowlord</a> runs it, cec helps</p>
</div>`;
}

async function buttons() {
  document.title = 'buttons - ridgesmp.net';
  const list = await get('/api/servers');
  const code = (s, big) => `<a href="https://ridgesmp.net/"><img src="https://ridgesmp.net/badge/${s.id}${big ? '' : '-80x15'}.svg" width="${big ? 88 : 80}" height="${big ? 31 : 15}" alt="${s.name}"></a>`;
  app.innerHTML = `<h1>live buttons</h1>
<p class="dim">88x31 and 80x15 buttons that show if a server is up and how many people are on. they update every minute. put them on your site</p>
${list.map(s => `<h2>${esc(s.name)}</h2><div class="badges">
<div><img src="/badge/${s.id}.svg" width="88" height="31" alt=""><textarea readonly>${esc(code(s, 1))}</textarea></div>
<div><img src="/badge/${s.id}-80x15.svg" width="80" height="15" alt=""><textarea readonly>${esc(code(s, 0))}</textarea></div>
</div>`).join('')}
<h2>api</h2>
<p class="dim">same data the site uses, cors is on</p>
<ul><li><a href="/api/servers">/api/servers</a></li><li><a href="/api/stats">/api/stats</a></li><li><a href="/api/history/ridge?h=24">/api/history/ridge?h=24</a></li><li><a href="/api/player/mrcowlord">/api/player/mrcowlord</a></li></ul>`;
  for (const t of app.querySelectorAll('textarea')) t.onclick = () => t.select();
}

// ---------------- router ----------------
async function route() {
  const p = decodeURIComponent(location.pathname).replace(/\/+$/, '') || '/';
  for (const a of document.querySelectorAll('nav a')) {
    const h = a.getAttribute('href');
    a.classList.toggle('on', h === '/' ? p === '/' : p.startsWith(h) || (h === '/players' && p.startsWith('/p/')));
  }
  let m;
  try {
    if (p === '/') await servers();
    else if ((m = p.match(/^\/top(?:\/([a-z0-9-]+))?(?:\/([a-zA-Z]+))?$/))) await board(m[1], m[2]);
    else if (p === '/players') await players();
    else if ((m = p.match(/^\/s\/([a-z0-9-]+)(?:\/(\d+))?$/))) await serverPage(m[1], m[2]);
    else if ((m = p.match(/^\/p\/(.+)$/))) await player(m[1]);
    else if (p === '/ridgesmp') ridgesmp();
    else if (p === '/buttons') await buttons();
    else app.innerHTML = '<h1>404</h1><p class="dim">theres nothing here. <a href="/">go back</a></p>';
  } catch (e) {
    app.innerHTML = '<h1>something broke</h1><p class="dim">the server might be restarting. try again in a sec</p>';
  }
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-copy]');
  if (b) {
    navigator.clipboard.writeText(b.dataset.copy).then(() => {
      b.textContent = 'copied';
      setTimeout(() => (b.textContent = 'copy ip'), 1200);
    });
    return;
  }
  const a = e.target.closest('a');
  if (!a || a.target || e.ctrlKey || e.metaKey || e.shiftKey || a.origin !== location.origin || a.pathname.startsWith('/api/') || a.pathname.startsWith('/badge/')) return;
  e.preventDefault();
  if (a.pathname + a.search !== location.pathname + location.search) history.pushState(null, '', a.pathname + a.search);
  scrollTo(0, 0);
  route();
});
addEventListener('popstate', route);
route();
setInterval(() => { if (location.pathname === '/' && !document.hidden) servers().catch(() => {}); }, 60e3);
