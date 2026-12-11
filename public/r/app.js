(() => {
  const $ = s => document.querySelector(s);
  const view = $('#view');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const store = {
    get(k, d) { try { const v = localStorage.getItem('rg_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { v == null ? localStorage.removeItem('rg_' + k) : localStorage.setItem('rg_' + k, JSON.stringify(v)); } catch (e) {} },
  };
  const fmt = n => Number(n || 0).toLocaleString('en-US');
  const pl = (n, w) => `${fmt(n)} ${w}${n === 1 ? '' : 's'}`;
  const dur = s => { s = Math.round(s || 0); if (s < 60) return s + 's'; if (s < 3600) return Math.round(s / 60) + 'm'; return (s / 3600).toFixed(1) + 'h'; };
  const thumb = id => `/assets/thumbs/${encodeURIComponent(id)}.jpg`;
  const today = () => new Date().toLocaleDateString('en-CA');
  const post = (u, b) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b || {}) }).then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'failed'); return j; });
  const get = u => fetch(u).then(r => (r.ok ? r.json() : Promise.reject(r.status)));

  // random id that only lives in this browser, used for likes and online counts
  let cid = store.get('cid');
  if (!cid) { cid = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(36).padStart(2, '0')).join('').slice(0, 20); store.set('cid', cid); }

  // ---------------- your stuff, kept in this browser ----------------
  const me = Object.assign({ games: {}, likes: {}, gotd: [], randoms: 0, ach: {}, panics: 0 }, store.get('me', {}));
  const saveMe = () => store.set('me', me);
  const mine = id => (me.games[id] = me.games[id] || { secs: 0, plays: 0, last: 0 });

  const ACH = [
    ['first', 'first one', 'play any game', () => Object.keys(me.games).length >= 1],
    ['ten', 'tourist', 'play 10 different games', () => Object.keys(me.games).length >= 10],
    ['forty', 'seen it all', 'play 40 different games', () => Object.keys(me.games).length >= 40],
    ['hour', 'one hour', 'play for an hour total', () => total() >= 3600],
    ['ten_hours', 'no life', 'play for 10 hours total', () => total() >= 36000],
    ['deep', 'locked in', 'play one game for an hour', () => Object.values(me.games).some(g => g.secs >= 3600)],
    ['gotd3', 'daily driver', 'play the game of the day on 3 different days', () => me.gotd.length >= 3],
    ['critic', 'critic', 'like 5 games', () => Object.keys(me.likes).length >= 5],
    ['lucky', 'feeling lucky', 'hit random 5 times', () => me.randoms >= 5],
    ['cloud', 'backed up', 'put your saves in the cloud', () => !!store.get('cloud')],
    ['asked', 'suggestion box', 'request a game', () => !!me.requested],
    ['night', '3am gamer', 'play something between 2 and 5am', () => !!me.night],
    ['panic', 'nothing to see here', 'hit the panic key', () => me.panics >= 1],
  ];
  const total = () => Object.values(me.games).reduce((a, g) => a + g.secs, 0);
  function checkAch() {
    for (const [id, name, desc, test] of ACH) {
      if (me.ach[id] || !test()) continue;
      me.ach[id] = Date.now();
      saveMe();
      toast(`<b>achievement</b>${esc(name)}: ${esc(desc)}`);
    }
  }
  let toastT;
  function toast(html) {
    const t = $('#toast');
    t.innerHTML = html;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('on'), 3500);
  }

  // ---------------- the fake page ----------------
  let open = false;
  function unlock() {
    if (open) return;
    open = true;
    try { sessionStorage.setItem('rg_open', '1'); } catch (e) {}
    $('#dead').hidden = true;
    $('#app').hidden = false;
    document.title = 'ridge';
    route();
    startLive();
  }
  function panic() {
    open = false;
    try { sessionStorage.removeItem('rg_open'); } catch (e) {}
    me.panics++;
    saveMe();
    view.innerHTML = '';
    playing = null;
    $('#app').hidden = true;
    $('#dead').hidden = false;
    document.title = 'RidgeSMP';
    history.replaceState(null, '', '/');
  }
  let typed = '', lastEsc = 0;
  addEventListener('keydown', e => {
    const inField = /INPUT|TEXTAREA|SELECT/.test((e.target || {}).tagName);
    if (open && (e.key === '`' || (e.key === 'Escape' && Date.now() - lastEsc < 600))) { e.preventDefault(); panic(); return; }
    if (e.key === 'Escape') { lastEsc = Date.now(); return; }
    if (!open && e.key.length === 1) { typed = (typed + e.key.toLowerCase()).slice(-3); if (typed === 'moo') unlock(); return; }
    if (open && !inField && e.key === '/') { const q = $('#q'); if (q) { e.preventDefault(); q.focus(); } }
  });
  let taps = [];
  $('#logo').addEventListener('click', () => { taps = taps.filter(t => Date.now() - t < 3000).concat(Date.now()); if (taps.length >= 5) { taps = []; unlock(); } });
  const stay = $('#stay');
  const drawStay = () => { stay.textContent = store.get('stay') ? 'skip the fake page on this device: on' : 'skip the fake page on this device: off'; };
  stay.onclick = e => { e.preventDefault(); store.set('stay', store.get('stay') ? null : 1); drawStay(); };
  drawStay();

  // ---------------- data ----------------
  let DATA = null, live = { online: 0, playing: {} };
  async function data(force) {
    if (!DATA || force) DATA = await get('/api/games');
    return DATA;
  }
  const byId = id => DATA.games.find(g => g.id === id);
  function startLive() {
    if (startLive.on) return;
    startLive.on = true;
    try {
      const es = new EventSource('/api/live');
      es.onmessage = e => { live = JSON.parse(e.data); drawLive(); };
    } catch (e) {}
    beat();
    setInterval(beat, 20e3);
  }
  function drawLive() {
    $('#here').innerHTML = `<span class="pulse"></span>${fmt(live.online)} here now`;
    for (const el of document.querySelectorAll('[data-live]')) {
      const n = live.playing[el.dataset.live] || 0;
      el.hidden = !n;
      el.innerHTML = `<i></i>${n} playing`;
    }
    const pn = $('#pnow');
    if (pn && playing) { const n = Math.max(1, live.playing[playing] || 1); pn.textContent = n === 1 ? 'just you playing right now' : `${n} people playing right now`; }
  }

  // heartbeat: tells the server youre here and adds time to whatever youre playing
  let playing = null, lastBeat = Date.now();
  function beat() {
    if (!open) return;
    const now = Date.now();
    if (playing && !document.hidden) {
      const g = mine(playing);
      g.secs += Math.min((now - lastBeat) / 1000, 30);
      g.last = now;
      const h = new Date().getHours();
      if (h >= 2 && h < 5) me.night = 1;
      saveMe();
      checkAch();
      const el = $('#ptime');
      if (el) el.textContent = 'you: ' + dur(g.secs) + ' on this';
    }
    lastBeat = now;
    post('/api/hb', { cid, game: document.hidden ? null : playing }).then(p => { live = p; drawLive(); }).catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) lastBeat = Date.now(); });

  // ---------------- pieces ----------------
  function card(g, opts = {}) {
    const n = live.playing[g.id] || 0;
    return `<a class="card" href="/play/${esc(g.id)}" title="${esc(g.desc)}">
<img src="${thumb(g.id)}" alt="" loading="lazy">
<span class="live" data-live="${esc(g.id)}"${n ? '' : ' hidden'}><i></i>${n} playing</span>
${opts.rank ? `<span class="rank">${opts.rank}</span>` : ''}
<div class="n">${esc(g.name)}</div>
<div class="m">${opts.meta || `<span>${pl(g.plays, 'play')}</span><span>${pl(g.likes, 'like')}</span>`}</div></a>`;
  }

  // ---------------- pages ----------------
  let cat = 'all', sort = store.get('sort', 'popular'), q = '';
  async function home() {
    const d = await data(true);
    const gotd = byId(d.gotd);
    const recent = Object.entries(me.games).filter(([id]) => byId(id)).sort((a, b) => b[1].last - a[1].last).slice(0, 10).map(([id]) => byId(id));
    const trend = [...d.games].filter(g => g.week > 0).sort((a, b) => b.week - a.week).slice(0, 10);
    view.innerHTML = `
${gotd ? `<a class="gotd" href="/play/${esc(gotd.id)}?gotd=1"><img src="${thumb(gotd.id)}" alt=""><div class="txt">
<span class="lbl">game of the day</span><h3>${esc(gotd.name)}</h3><p class="dim" style="margin:0">${esc(gotd.desc)}</p>
<div class="stats"><span><b>${fmt(gotd.plays)}</b> plays</span><span><b>${fmt(gotd.likes)}</b> likes</span><span>${esc(gotd.cat)}</span></div>
<span><span class="btn hot">play it</span></span></div></a>
<p class="dim" style="font-size:12px;margin:0 0 6px">new one every day at midnight. play it 3 days for an achievement</p>` : ''}
${recent.length ? `<h2>keep playing</h2><div class="strip">${recent.map(g => card(g, { meta: `<span>you: ${dur(me.games[g.id].secs)}</span>` })).join('')}</div>` : ''}
${trend.length ? `<h2>trending this week <span class="dim">by time people actually spent playing</span></h2><div class="strip">${trend.map((g, i) => card(g, { rank: '#' + (i + 1), meta: `<span>${fmt(g.week)} min this week</span>` })).join('')}</div>` : ''}
<h2>everything <span class="dim">${d.games.length} games, ${fmt(d.total.hours)} hours played here so far</span></h2>
<div class="filters">
  <input type="search" id="q" placeholder="search (press /)" value="${esc(q)}" autocomplete="off">
  <select id="sort">${[['popular', 'most played'], ['liked', 'most liked'], ['trending', 'trending'], ['now', 'playing now'], ['az', 'a to z'], ['new', 'never played by you']].map(([v, l]) => `<option value="${v}"${v === sort ? ' selected' : ''}>${l}</option>`).join('')}</select>
  <button class="btn sky" id="rand">random game</button>
</div>
<div class="chips" id="cats">${['all', ...new Set(d.games.map(g => g.cat))].map(c => `<button data-c="${esc(c)}"${c === cat ? ' class="on"' : ''}>${esc(c)}</button>`).join('')}</div>
<div class="grid" id="all"></div>`;
    const draw = () => {
      let list = d.games.filter(g => (cat === 'all' || g.cat === cat) && (!q || (g.name + ' ' + g.desc + ' ' + g.cat).toLowerCase().includes(q)));
      const by = {
        popular: (a, b) => b.plays - a.plays || a.name.localeCompare(b.name),
        liked: (a, b) => b.likes - a.likes || b.plays - a.plays,
        trending: (a, b) => b.week - a.week || b.plays - a.plays,
        now: (a, b) => (live.playing[b.id] || 0) - (live.playing[a.id] || 0) || b.plays - a.plays,
        az: (a, b) => a.name.localeCompare(b.name),
        new: (a, b) => (me.games[a.id] ? 1 : 0) - (me.games[b.id] ? 1 : 0) || b.plays - a.plays,
      }[sort];
      list = list.sort(by);
      $('#all').innerHTML = list.map(g => card(g)).join('') || '<p class="dim">nothing matches that</p>';
    };
    $('#q').oninput = e => { q = e.target.value.trim().toLowerCase(); draw(); };
    $('#sort').onchange = e => { sort = e.target.value; store.set('sort', sort); draw(); };
    $('#cats').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; cat = b.dataset.c; for (const x of $('#cats').children) x.classList.toggle('on', x === b); draw(); };
    $('#rand').onclick = () => {
      const pool = d.games.filter(g => cat === 'all' || g.cat === cat);
      const g = pool[Math.floor(Math.random() * pool.length)];
      me.randoms++;
      saveMe();
      checkAch();
      nav('/play/' + g.id);
    };
    draw();
  }

  async function play(id) {
    const d = await data();
    const g = byId(id);
    if (!g) { view.innerHTML = '<h1>no game called that</h1><p><a href="/" class="btn">back to games</a></p>'; return; }
    document.title = g.name + ' - ridge';
    playing = id;
    lastBeat = Date.now();
    const m = mine(id);
    m.plays++;
    m.last = Date.now();
    if (new URLSearchParams(location.search).get('gotd') || d.gotd === id) { if (!me.gotd.includes(today()) && d.gotd === id) me.gotd.push(today()); }
    saveMe();
    checkAch();
    post('/api/play/' + id).catch(() => {});
    const liked = !!me.likes[id];
    const related = d.games.filter(x => x.cat === g.cat && x.id !== id).sort((a, b) => b.plays - a.plays).slice(0, 8);
    view.innerHTML = `<div class="ptop">
  <h1>${esc(g.name)}</h1><span class="dim">${esc(g.cat)}</span>
  <div class="row">
    <button class="btn${liked ? ' liked' : ''}" id="like">${liked ? 'liked' : 'like'} <span id="lc">${fmt(g.likes)}</span></button>
    <button class="btn" id="fs">fullscreen</button>
    <button class="btn" id="blank">about:blank</button>
    <button class="btn" id="reload">restart</button>
    <a class="btn" href="/">back</a>
  </div>
</div>
<div class="frame"><iframe id="game" src="/g/${encodeURIComponent(id)}/" allow="fullscreen; autoplay; gamepad; pointer-lock" allowfullscreen></iframe></div>
<div class="pinfo"><span>${esc(g.desc)}</span><span><span id="pnow"></span> · <span id="ptime">you: ${dur(m.secs)} on this</span> · ${pl(g.plays + 1, 'play')} here</span></div>
${related.length ? `<h2>more ${esc(g.cat)}</h2><div class="strip">${related.map(x => card(x)).join('')}</div>` : ''}`;
    drawLive();
    $('#like').onclick = async () => {
      const on = !me.likes[id];
      try {
        const r = await post('/api/like/' + id, { cid, on });
        if (on) me.likes[id] = 1; else delete me.likes[id];
        saveMe();
        checkAch();
        $('#like').classList.toggle('liked', on);
        $('#like').innerHTML = `${on ? 'liked' : 'like'} <span id="lc">${fmt(r.likes)}</span>`;
        g.likes = r.likes;
      } catch (e) { toast(esc(e.message)); }
    };
    $('#fs').onclick = () => { const f = $('#game'); (f.requestFullscreen || f.webkitRequestFullscreen || (() => {})).call(f); };
    $('#reload').onclick = () => { $('#game').src = $('#game').src; };
    $('#blank').onclick = () => {
      const w = window.open('about:blank', '_blank');
      if (!w) return toast('your browser blocked the popup');
      const url = location.origin + '/g/' + encodeURIComponent(id) + '/';
      w.document.write('<!doctype html><title>about:blank</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}iframe{border:0;width:100%;height:100%}</style><iframe allow="fullscreen; autoplay; gamepad; pointer-lock" allowfullscreen></iframe>');
      w.document.close();
      w.document.querySelector('iframe').src = url;
      nav('/');
    };
  }

  async function top() {
    const d = await data(true);
    document.title = 'top - ridge';
    const table = (list, val, label) => `<table class="t"><tr><th>#</th><th>game</th><th style="text-align:right">${label}</th></tr>${list.map((g, i) => `<tr><td class="dim">${i + 1}</td><td><a href="/play/${esc(g.id)}"><img src="${thumb(g.id)}" alt="" loading="lazy">${esc(g.name)}</a></td><td class="n">${val(g)}</td></tr>`).join('')}</table>`;
    const pick = (k, n = 15) => [...d.games].filter(g => g[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, n);
    view.innerHTML = `<h1>top games</h1><p class="dim">everything here is from people playing on ridge, nothing is made up</p>
<div class="cols">
<div><h2>most played</h2>${pick('plays').length ? table(pick('plays'), g => fmt(g.plays), 'plays') : '<p class="dim">nobody has played anything yet</p>'}</div>
<div><h2>most time spent</h2>${pick('hours').length ? table(pick('hours'), g => g.hours + 'h', 'hours') : '<p class="dim">no time logged yet</p>'}</div>
<div><h2>most liked</h2>${pick('likes').length ? table(pick('likes'), g => fmt(g.likes), 'likes') : '<p class="dim">no likes yet</p>'}</div>
<div><h2>this week</h2>${pick('week').length ? table(pick('week'), g => fmt(g.week) + 'm', 'minutes') : '<p class="dim">nothing this week yet</p>'}</div>
</div>`;
  }

  const COOL = [
    ['/arcade/', 'arcade'], ['/world/', 'cow world'], ['/commandporter/', 'command porter'], ['/nbtconvert/', 'nbt converter'], ['/place/', 'cow/place'],
    ['/pet/', 'cowgotchi'], ['/cowdle/', 'cowdle'], ['/oracle/', 'the oracle'], ['/radio/', 'cow fm'], ['/draw/', 'draw together'], ['/chat/', 'cow chat'], ['/', 'landon.cool home'],
  ];
  async function stuff() {
    const d = await data();
    document.title = 'stuff - ridge';
    view.innerHTML = `<h1>stuff</h1><p class="dim">tools that open right here, from bob unblocking</p>
<div class="tiles">${d.tools.map(t => `<a class="tile" href="/use/${esc(t.id)}">${esc(t.name)}<span>bob tool</span></a>`).join('')}</div>
<h2>over on landon.cool</h2><p class="dim">these live on landons main site and open there</p>
<div class="tiles">${COOL.map(([p, n]) => `<a class="tile" href="https://landon.cool${p}" target="_blank" rel="noopener">${esc(n)}<span>landon.cool</span></a>`).join('')}</div>`;
  }
  async function use(id) {
    const d = await data();
    const t = d.tools.find(x => x.id === id);
    if (!t) { view.innerHTML = '<h1>no tool called that</h1>'; return; }
    document.title = t.name + ' - ridge';
    view.innerHTML = `<div class="ptop"><h1>${esc(t.name)}</h1><div class="row"><a class="btn" href="/stuff">back</a></div></div>
<div class="frame"><iframe src="/tools/${encodeURIComponent(id)}/" allow="clipboard-write; fullscreen"></iframe></div>`;
  }

  async function you() {
    await data();
    document.title = 'you - ridge';
    const list = Object.entries(me.games).filter(([id]) => byId(id)).sort((a, b) => b[1].secs - a[1].secs);
    const got = ACH.filter(a => me.ach[a[0]]).length;
    view.innerHTML = `<h1>you</h1><p class="dim">this is only saved in this browser. put it in the <a href="/cloud" style="text-decoration:underline">cloud</a> to take it somewhere else</p>
<div class="tiles" style="margin-top:14px">
<div class="tile"><span>time played</span><div class="big">${dur(total())}</div></div>
<div class="tile"><span>games tried</span><div class="big">${list.length}</div></div>
<div class="tile"><span>likes</span><div class="big">${Object.keys(me.likes).length}</div></div>
<div class="tile"><span>achievements</span><div class="big">${got}/${ACH.length}</div></div>
</div>
<h2>achievements</h2>
<div class="ach">${ACH.map(([id, name, desc]) => `<div class="${me.ach[id] ? 'got' : ''}"><b>${esc(name)}</b><span>${esc(desc)}${me.ach[id] ? ' · ' + new Date(me.ach[id]).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''}</span></div>`).join('')}</div>
<h2>your games</h2>
${list.length ? `<table class="t"><tr><th>game</th><th style="text-align:right">time</th><th style="text-align:right">times opened</th><th style="text-align:right">last played</th></tr>${list.map(([id, s]) => `<tr><td><a href="/play/${esc(id)}"><img src="${thumb(id)}" alt="" loading="lazy">${esc(byId(id).name)}</a></td><td class="n">${dur(s.secs)}</td><td class="n">${s.plays}</td><td class="n dim">${s.last ? new Date(s.last).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '-'}</td></tr>`).join('')}</table>` : '<p class="dim">you havent played anything yet</p>'}`;
  }

  async function cloud() {
    document.title = 'cloud saves - ridge';
    const c = store.get('cloud');
    view.innerHTML = `<h1>cloud saves</h1>
<p class="dim">every game here saves to this browser. this puts all of it (every game, plus your stats and achievements) on landons server under a code. type the code on any other computer to get it all back</p>
<div class="cols" style="margin-top:16px">
<div class="box"><h2 style="margin-top:0">save</h2>
${c ? `<p>your code</p><div class="code">${esc(c.code)}</div><p class="dim">last saved ${new Date(c.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}. saving again updates the same code</p>` : '<p class="dim">you dont have a code yet. saving makes one</p>'}
<div class="row"><button class="btn hot" id="up">${c ? 'save again' : 'save to the cloud'}</button>${c ? '<button class="btn" id="forget">forget my code</button>' : ''}</div>
<p class="dim" id="upmsg"></p></div>
<div class="box"><h2 style="margin-top:0">load</h2>
<p class="dim">this replaces whats saved here with whats in the cloud</p>
<div class="row"><input type="text" id="code" placeholder="like moo-creeper-123" autocomplete="off" spellcheck="false"><button class="btn sky" id="down">load</button></div>
<p class="dim" id="downmsg"></p></div>
</div>
<p class="dim" style="font-size:12px;margin-top:16px">anyone with your code can load your saves, only this browser can overwrite them. codes nobody uses for 4 months get deleted</p>`;
    $('#up').onclick = async () => {
      const msg = $('#upmsg');
      if (!window.BOBSAVES) { msg.textContent = 'save tool didnt load, refresh'; return; }
      msg.textContent = 'packing up your saves';
      try {
        saveMe();
        const dump = await BOBSAVES.dump();
        const r = await post('/api/cloud', { code: c && c.code, key: c && c.key, data: dump });
        store.set('cloud', { code: r.code, key: r.key, at: r.at });
        checkAch();
        cloud();
        toast('<b>saved</b>your code is ' + esc(r.code));
      } catch (e) { msg.textContent = e.message; }
    };
    if ($('#forget')) $('#forget').onclick = () => { if (confirmForget()) { store.set('cloud', null); cloud(); } };
    $('#down').onclick = async () => {
      const code = $('#code').value.trim().toLowerCase();
      const msg = $('#downmsg');
      if (!/^[a-z]+-[a-z]+-\d{3}$/.test(code)) { msg.textContent = 'codes look like moo-creeper-123'; return; }
      msg.textContent = 'loading';
      try {
        const r = await get('/api/cloud/' + code).catch(s => { throw new Error(s === 404 ? 'no save with that code' : 'couldnt load it'); });
        const keepCid = cid, keepCloud = store.get('cloud');
        await BOBSAVES.restore(r.data);
        store.set('cid', keepCid);
        if (keepCloud) store.set('cloud', keepCloud);
        msg.textContent = 'done, reloading';
        setTimeout(() => location.reload(), 600);
      } catch (e) { msg.textContent = e.message; }
    };
  }
  // the code is the only way back to your saves, so make sure
  let forgetArmed = 0;
  function confirmForget() {
    if (Date.now() - forgetArmed < 4000) return true;
    forgetArmed = Date.now();
    toast('click forget again to really forget it. write the code down first');
    return false;
  }

  async function requests() {
    document.title = 'requests - ridge';
    const list = await get('/api/requests').catch(() => []);
    const voted = store.get('voted', {});
    view.innerHTML = `<h1>requests</h1><p class="dim">want a game thats not here? ask for it. if someone already asked, it just adds your vote</p>
<div class="row" style="margin:14px 0 20px"><input type="text" id="rq" placeholder="game name" maxlength="48" style="flex:1;min-width:220px"><button class="btn hot" id="send">request it</button></div>
<p class="dim" id="rqmsg"></p>
${list.length ? list.map(r => `<div class="req${r.done ? ' done' : ''}"><button class="btn v${voted[r.id] ? ' on' : ''}" data-v="${esc(r.id)}">+ ${r.votes}</button><span>${esc(r.name)}</span>${r.done ? '<span class="dim">added</span>' : ''}</div>`).join('') : '<p class="dim">no requests yet, be first</p>'}`;
    $('#send').onclick = async () => {
      try {
        await post('/api/requests', { cid, name: $('#rq').value });
        me.requested = 1;
        saveMe();
        checkAch();
        requests();
      } catch (e) { $('#rqmsg').textContent = e.message; }
    };
    $('#rq').onkeydown = e => { if (e.key === 'Enter') $('#send').click(); };
    view.onclick = async e => {
      const b = e.target.closest('[data-v]');
      if (!b || voted[b.dataset.v]) return;
      try {
        const r = await post(`/api/requests/${b.dataset.v}/vote`, { cid });
        voted[b.dataset.v] = 1;
        store.set('voted', voted);
        b.classList.add('on');
        b.textContent = '+ ' + r.votes;
      } catch (e) {}
    };
  }

  // ---------------- router ----------------
  async function route() {
    if (!open) return;
    view.onclick = null;
    const p = location.pathname.replace(/\/+$/, '') || '/';
    if (!p.startsWith('/play/')) { playing = null; document.title = 'ridge'; }
    for (const a of document.querySelectorAll('#top nav a')) {
      const h = a.getAttribute('href');
      a.classList.toggle('on', h === '/' ? p === '/' || p.startsWith('/play/') : p.startsWith(h) || (h === '/stuff' && p.startsWith('/use/')));
    }
    let m;
    try {
      if (p === '/') await home();
      else if ((m = p.match(/^\/play\/([a-z0-9_-]+)$/))) await play(m[1]);
      else if (p === '/top') await top();
      else if (p === '/stuff') await stuff();
      else if ((m = p.match(/^\/use\/([a-z]+)$/))) await use(m[1]);
      else if (p === '/me') await you();
      else if (p === '/cloud') await cloud();
      else if (p === '/requests') await requests();
      else view.innerHTML = '<h1>404</h1><p class="dim">nothing here</p><p><a class="btn" href="/">games</a></p>';
    } catch (e) {
      console.error(e);
      view.innerHTML = '<h1>something broke</h1><p class="dim">the server might be updating, try again in a sec</p>';
    }
    drawLive();
  }
  function nav(u) {
    if (u !== location.pathname + location.search) history.pushState(null, '', u);
    scrollTo(0, 0);
    route();
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a');
    if (!a || !open || a.target || e.ctrlKey || e.metaKey || e.shiftKey || e.button || a.origin !== location.origin) return;
    if (/^\/(g|tools|assets|api)\//.test(a.pathname)) return;
    e.preventDefault();
    nav(a.pathname + a.search);
  });
  addEventListener('popstate', route);

  let wasOpen = false;
  try { wasOpen = sessionStorage.getItem('rg_open') === '1'; } catch (e) {}
  if (store.get('stay') || wasOpen) unlock();
})();
