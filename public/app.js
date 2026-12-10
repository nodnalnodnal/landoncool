const $ = s => document.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const get = u => fetch(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
const regions = typeof Intl.DisplayNames === 'function' ? new Intl.DisplayNames(['en'], { type: 'region' }) : null;
const country = c => { if (!c || c === '??') return 'unknown'; try { return regions ? regions.of(c).toLowerCase() : c; } catch (e) { return c; } };
const dur = ms => { const s = Math.round(ms / 1000); return s < 60 ? s + 's' : s < 3600 ? Math.floor(s / 60) + 'm ' + (s % 60) + 's' : Math.floor(s / 3600) + 'h ' + Math.floor(s / 60) % 60 + 'm'; };
const ago = t => dur(Date.now() - t) + ' ago';
const when = t => new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const kb = n => n > 1e6 ? (n / 1e6).toFixed(1) + 'mb' : Math.round(n / 1e3) + 'kb';
let config = { site: '' };
let timer = 0;

const day = d => d.toISOString().slice(0, 10);
function setPreset(n) {
  const to = new Date(), from = new Date();
  from.setDate(from.getDate() - (n - 1));
  $('#from').value = day(from); $('#to').value = day(to);
}
function range() {
  const f = new Date($('#from').value + 'T00:00'), t = new Date($('#to').value + 'T23:59:59');
  return `from=${f.getTime()}&to=${t.getTime()}`;
}
$('#preset').onchange = e => { if (e.target.value !== 'custom') setPreset(+e.target.value); route(); };
$('#from').onchange = $('#to').onchange = () => { $('#preset').value = 'custom'; route(); };
setPreset(7);

function list(title, rows, fmt = k => k) {
  const max = Math.max(1, ...rows.map(r => r.n));
  return `<div class="box"><h2>${title}</h2>${rows.length ? `<table class="list">${rows.map(r => `<tr><td title="${esc(fmt(r.k))}"><span class="bar" style="width:${(r.n / max) * 100}%"></span>${esc(fmt(r.k))}</td><td>${r.n}</td></tr>`).join('')}</table>` : '<div class="dim">nothing yet</div>'}</div>`;
}

async function overview() {
  const s = await get('/api/stats?' + range());
  const max = Math.max(1, ...s.days.map(d => d.views));
  view.innerHTML = `
    <div class="nums">
      <div><b>${s.views}</b><span>page views</span></div>
      <div><b>${s.sessions}</b><span>sessions</span></div>
      <div><b>${s.sessions ? (s.views / s.sessions).toFixed(1) : 0}</b><span>pages per session</span></div>
      <div><b>${dur(s.avg)}</b><span>avg time on site</span></div>
      <div><b>${Math.round(s.bounce * 100)}%</b><span>bounce</span></div>
    </div>
    <div class="chart">${s.days.map(d => `<div style="height:${(d.views / max) * 100}%"><i>${d.d} ${d.views} views ${d.sessions} sessions</i></div>`).join('') || '<span class="dim">no views in this range</span>'}</div>
    <div class="grid">
      ${list('pages', s.pages)}
      ${list('referrers', s.referrers)}
      ${list('countries', s.countries, country)}
      ${list('entry pages', s.entries)}
      ${list('utm', s.utm)}
      ${list('devices', s.devices)}
      ${list('browsers', s.browsers)}
      ${list('os', s.os)}
      ${list('screens', s.screens)}
    </div>`;
}

async function live() {
  const rows = await get('/api/live');
  $('#liveCount').textContent = rows.length || '';
  if (location.hash !== '#live') return;
  view.innerHTML = `<h2><span class="dot"></span>${rows.length} on the site right now</h2>` + (rows.length ? `
    <table class="rows"><tr><th>page</th><th>came from</th><th>country</th><th>device</th><th>pages</th><th>on site</th><th>seen</th></tr>
    ${rows.map(r => `<tr class="click" data-id="${esc(r.id)}"><td>${esc(r.page)}</td><td>${esc(r.utm_source || r.referrer || 'direct')}</td><td>${esc(country(r.country))}</td>
      <td>${esc(r.device)} ${esc(r.browser)} ${esc(r.os)}</td><td>${r.pages}</td><td>${dur(r.last - r.started)}</td><td class="dim">${ago(r.last)}</td></tr>`).join('')}</table>` : '<div class="empty">nobody right now</div>');
  bindRows();
}

let page = 0;
async function sessions() {
  const lim = 50;
  const d = await get(`/api/sessions?${range()}&limit=${lim}&offset=${page * lim}`);
  view.innerHTML = `<h2>${d.total} sessions</h2>` + (d.rows.length ? `
    <table class="rows"><tr><th>started</th><th>entry</th><th>came from</th><th>country</th><th>device</th><th>pages</th><th>clicks</th><th>length</th><th>replay</th></tr>
    ${d.rows.map(r => `<tr class="click" data-id="${esc(r.id)}"><td>${when(r.started)}</td><td>${esc(r.entry)}</td><td>${esc(r.utm_source || r.referrer || 'direct')}</td>
      <td>${esc(country(r.country))}</td><td>${esc(r.device)} ${esc(r.browser)}</td><td>${r.pages}</td><td>${r.clicks}</td><td>${dur(r.last - r.started)}</td>
      <td class="dim">${r.replay_bytes ? kb(r.replay_bytes) : 'none'}</td></tr>`).join('')}</table>
    <div class="pager"><button id="prev" ${page ? '' : 'disabled'}>prev</button><span class="dim">page ${page + 1} of ${Math.max(1, Math.ceil(d.total / lim))}</span><button id="next" ${(page + 1) * lim < d.total ? '' : 'disabled'}>next</button></div>` : '<div class="empty">no sessions in this range</div>');
  if ($('#prev')) { $('#prev').onclick = () => { page--; sessions(); }; $('#next').onclick = () => { page++; sessions(); }; }
  bindRows();
}

function bindRows() {
  view.querySelectorAll('tr.click').forEach(tr => tr.onclick = () => { location.hash = '#session/' + tr.dataset.id; });
}

let playerAssets;
function loadPlayer() {
  if (playerAssets) return playerAssets;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '/vendor/player.css'; document.head.appendChild(l);
  return playerAssets = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = '/vendor/player.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s);
  });
}

async function session(id) {
  view.innerHTML = '<div class="empty">loading</div>';
  const [s, events] = await Promise.all([get('/api/sessions/' + encodeURIComponent(id)), get(`/api/sessions/${encodeURIComponent(id)}/replay`), loadPlayer()]);
  view.innerHTML = `<div class="replay"><div id="player"></div><div class="meta">
    <div><a href="#sessions">back to sessions</a></div>
    <div class="dim">${when(s.started)}</div>
    <div>${esc(country(s.country))}</div>
    <div>${esc(s.device)} ${esc(s.browser)} ${esc(s.os)} ${esc(s.screen || '')}</div>
    <div>from ${esc(s.utm_source || s.referrer || 'direct')}</div>
    <div>${dur(s.last - s.started)} on site, ${s.clicks} clicks</div>
    <h2 style="margin-top:14px">pages</h2><ol>${s.views.map(v => `<li>${esc(v.path)} <span class="dim">${new Date(v.ts).toLocaleTimeString()}</span></li>`).join('')}</ol>
  </div></div>`;
  if (events.length < 2) { $('#player').innerHTML = '<div class="empty">no recording for this session</div>'; return; }
  const P = window.rrwebPlayer;
  const Player = (P && (P.Player || P.default)) || P;
  const w = Math.min(1100, $('#player').clientWidth || 900);
  new Player({ target: $('#player'), props: { events, width: w, height: Math.round(w * 0.56), autoPlay: true, skipInactive: true, speedOption: [1, 2, 4, 8, 16], showController: true, mouseTail: { strokeStyle: '#f5c542' } } });
}

async function heatmap() {
  const paths = await get('/api/paths?' + range());
  const saved = sessionStorage.getItem('heatPath');
  const cur = paths.find(p => p.k === saved) ? saved : paths[0] && paths[0].k;
  const mode = sessionStorage.getItem('heatMode') || 'desktop';
  view.innerHTML = `<div class="heat-bar">
      <select id="hpath">${paths.map(p => `<option value="${esc(p.k)}" ${p.k === cur ? 'selected' : ''}>${esc(p.k)} (${p.n})</option>`).join('')}</select>
      <button data-m="desktop" class="${mode === 'desktop' ? 'on' : ''}">desktop</button><button data-m="mobile" class="${mode === 'mobile' ? 'on' : ''}">mobile</button>
      <span class="dim" id="hcount"></span>
    </div><div class="heat-wrap" id="hwrap">${paths.length ? '' : '<div class="empty" style="background:var(--bg)">no clicks in this range</div>'}</div>`;
  $('#hpath').onchange = e => { sessionStorage.setItem('heatPath', e.target.value); heatmap(); };
  view.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { sessionStorage.setItem('heatMode', b.dataset.m); heatmap(); });
  if (!cur) return;
  const pts = await get(`/api/heatmap?${range()}&path=${encodeURIComponent(cur)}&view=${mode}`);
  $('#hcount').textContent = pts.length + ' clicks';
  const W = mode === 'mobile' ? 390 : 1280;
  const H = Math.max(900, ...pts.map(p => p.dh || 0));
  const scale = Math.min(1, ($('#hwrap').clientWidth - 2) / W);
  const inner = document.createElement('div');
  inner.className = 'heat-inner';
  inner.style.cssText = `width:${W}px;height:${H}px;transform:scale(${scale})`;
  const frame = document.createElement('iframe');
  frame.src = config.site + cur; frame.width = W; frame.height = H; frame.setAttribute('scrolling', 'no');
  frame.setAttribute('sandbox', 'allow-same-origin allow-scripts');
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  inner.append(frame, cv);
  $('#hwrap').append(inner);
  $('#hwrap').style.height = Math.min(H * scale + 2, innerHeight - 160) + 'px';
  draw(cv, pts.map(p => ({ x: mode === 'mobile' ? p.x * (W / (p.vw || W)) : p.x - (p.vw || W) / 2 + W / 2, y: p.y })));
}

function draw(cv, pts) {
  const g = cv.getContext('2d'), r = 26;
  const dot = document.createElement('canvas'); dot.width = dot.height = r * 2;
  const dg = dot.getContext('2d'), grad = dg.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
  dg.fillStyle = grad; dg.fillRect(0, 0, r * 2, r * 2);
  g.globalAlpha = Math.max(0.08, Math.min(0.6, 12 / Math.sqrt(pts.length + 1)));
  for (const p of pts) g.drawImage(dot, p.x - r, p.y - r);
  const img = g.getImageData(0, 0, cv.width, cv.height), d = img.data;
  const pal = document.createElement('canvas'); pal.width = 256; pal.height = 1;
  const pg = pal.getContext('2d'), lg = pg.createLinearGradient(0, 0, 256, 0);
  [[0, '#2b5cff'], [0.35, '#00d0ff'], [0.55, '#4cff6a'], [0.75, '#ffe23d'], [1, '#ff3b2f']].forEach(([o, c]) => lg.addColorStop(o, c));
  pg.fillStyle = lg; pg.fillRect(0, 0, 256, 1);
  const pd = pg.getImageData(0, 0, 256, 1).data;
  for (let i = 3; i < d.length; i += 4) {
    const a = d[i];
    if (!a) continue;
    const j = a * 4;
    d[i - 3] = pd[j]; d[i - 2] = pd[j + 1]; d[i - 1] = pd[j + 2]; d[i] = Math.min(220, a * 1.4);
  }
  g.putImageData(img, 0, 0);
}

async function route() {
  clearInterval(timer);
  const h = location.hash || '#overview';
  document.querySelectorAll('nav a').forEach(a => a.classList.toggle('on', h.startsWith(a.getAttribute('href'))));
  try {
    if (h.startsWith('#session/')) await session(decodeURIComponent(h.slice(9)));
    else if (h === '#live') { await live(); timer = setInterval(live, 5000); }
    else if (h === '#sessions') await sessions();
    else if (h === '#heatmap') await heatmap();
    else await overview();
  } catch (e) {
    view.innerHTML = `<div class="empty">couldnt load that (${esc(e.message)})</div>`;
  }
}
addEventListener('hashchange', () => { page = 0; route(); });
get('/api/config').then(c => { config = c; }).finally(route);
setInterval(() => { if (location.hash !== '#live') get('/api/live').then(r => { $('#liveCount').textContent = r.length || ''; }).catch(() => {}); }, 15000);
