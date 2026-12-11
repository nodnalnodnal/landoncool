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
  const me = Object.assign({ games: {}, likes: {}, gotd: [], randoms: 0, ach: {}, panics: 0, badges: {}, offline: {} }, store.get('me', {}));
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
    ['party', 'squad up', 'join a party', () => !!me.partied],
    ['speed', 'speedrunner', 'submit a time to a leaderboard', () => !!me.ran],
    ['ridgle', 'wordsmith', 'solve a ridgle', () => !!me.ridgled],
    ['weekly', 'grinder', 'finish all 3 weekly challenges', () => Object.keys(me.badges || {}).length >= 1],
    ['cow', 'farmer', 'adopt a cow and feed it 5 times', () => !!(me.pet && me.pet.fed >= 5)],
    ['offline', 'no wifi no problem', 'save a game for offline', () => Object.keys(me.offline || {}).length >= 1],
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
    if (!DATA || force) {
      try { DATA = await get('/api/games'); store.set('games_cache', DATA); }
      catch (e) { DATA = DATA || store.get('games_cache'); if (!DATA) throw e; }
    }
    return DATA;
  }
  const byId = id => DATA.games.find(g => g.id === id);
  function startLive() {
    if (startLive.on) return;
    startLive.on = true;
    connectLive();
    beat();
    setInterval(beat, 20e3);
  }
  let es = null;
  function connectLive() {
    try {
      if (es) es.close();
      const pt = store.get('party');
      es = new EventSource('/api/live' + (pt ? '?party=' + pt.code : ''));
      es.onmessage = e => onLive(JSON.parse(e.data));
    } catch (e) {}
  }
  // party: remember what everyone was playing so we can say when they switch
  let lastParty = {};
  function onLive(p) {
    live = p;
    const pt = store.get('party');
    if (pt && p.party === null) { store.set('party', null); toast('that party ended'); connectLive(); }
    if (pt && p.party) {
      for (const m of p.party.members) {
        const was = lastParty[m.id];
        if (was !== undefined && was !== m.game && m.game && m.name !== pt.name && DATA) {
          const g = byId(m.game);
          if (g) toast(`<b>party</b>${esc(m.name)} started ${esc(g.name)}`);
        }
        lastParty[m.id] = m.game;
      }
      live.partyView = p.party;
    }
    drawLive();
    if (location.pathname === '/party' && open) drawParty();
  }
  function drawLive() {
    const pt = store.get('party');
    $('#here').innerHTML = (pt ? `<a href="/party" class="btn sky" style="padding:2px 8px">party ${esc(pt.code)}${live.partyView ? ' · ' + live.partyView.members.length : ''}</a>` : '') + `<span class="pulse"></span>${fmt(live.online)} here now`;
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
      const w = week(), gm = DATA && byId(playing), add = Math.min((now - lastBeat) / 1000, 30);
      w.secs += add;
      if (gm) w.catSecs[gm.cat] = (w.catSecs[gm.cat] || 0) + add;
      checkWeek();
      saveMe();
      checkAch();
      const el = $('#ptime');
      if (el) el.textContent = 'you: ' + dur(g.secs) + ' on this';
    }
    lastBeat = now;
    const pt = store.get('party');
    post('/api/hb', { cid, game: document.hidden ? null : playing, party: pt && pt.code, name: pt && pt.name }).then(onLive).catch(() => {});
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) lastBeat = Date.now(); });


  // ---------------- weekly challenges ----------------
  // same 3 for everyone, they change every monday
  function weekKey(d = new Date()) {
    const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = t.getUTCDay() || 7;
    t.setUTCDate(t.getUTCDate() + 4 - day);
    const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
    return t.getUTCFullYear() + '-w' + Math.ceil(((t - y) / 864e5 + 1) / 7);
  }
  function week() {
    const k = weekKey();
    if (!me.week || me.week.key !== k) me.week = { key: k, catGames: {}, catSecs: {}, fresh: {}, gotd: [], likes: {}, secs: 0 };
    return me.week;
  }
  function challenges() {
    if (!DATA) return [];
    const k = weekKey();
    let h = 0;
    for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const rnd = () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296);
    const counts = {};
    for (const g of DATA.games) counts[g.cat] = (counts[g.cat] || 0) + 1;
    const cats = Object.keys(counts).filter(c => counts[c] >= 4).sort();
    const c1 = cats[Math.floor(rnd() * cats.length)], c2 = cats[Math.floor(rnd() * cats.length)];
    const w = week();
    const all = [
      { id: 'cg', text: `play 3 different ${c1} games`, need: 3, have: Object.keys(w.catGames[c1] || {}).length },
      { id: 'cm', text: `spend 20 minutes on ${c2} games`, need: 20, have: Math.floor((w.catSecs[c2] || 0) / 60) },
      { id: 'nw', text: 'try 4 games you never played', need: 4, have: Object.keys(w.fresh).length },
      { id: 'gd', text: 'play the game of the day on 2 days', need: 2, have: w.gotd.length },
      { id: 'lk', text: 'like 3 games', need: 3, have: Object.keys(w.likes).length },
      { id: 'tm', text: 'play for an hour total', need: 60, have: Math.floor(w.secs / 60) },
    ];
    const out = [];
    while (out.length < 3) { const c = all[Math.floor(rnd() * all.length)]; if (!out.includes(c)) out.push(c); }
    return out;
  }
  function checkWeek() {
    const list = challenges();
    if (!list.length) return;
    const k = weekKey();
    if (!me.badges[k] && list.every(c => c.have >= c.need)) {
      me.badges[k] = Date.now();
      saveMe();
      toast('<b>weekly</b>you finished all 3 challenges this week');
      checkAch();
    }
  }
  function weeklyBox() {
    const list = challenges();
    if (!list.length) return '';
    const done = me.badges[weekKey()];
    const left = Math.ceil((7 - ((new Date().getDay() + 6) % 7)));
    return `<div class="box weekly"><div class="row" style="justify-content:space-between"><b class="px">this weeks challenges</b><span class="dim" style="font-size:12px">${done ? 'all done, nice' : left + ' days left'}</span></div>
${list.map(c => `<div class="ch${c.have >= c.need ? ' ok' : ''}"><span>${esc(c.text)}</span><span class="bar"><i style="width:${Math.min(100, (c.have / c.need) * 100)}%"></i></span><span class="dim">${Math.min(c.have, c.need)}/${c.need}</span></div>`).join('')}</div>`;
  }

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
${weeklyBox()}
${me.pet && me.pet.name ? (() => { const pp = pet(); return pp.food < 30 ? `<p style="margin:12px 0 0"><a href="/cow" class="btn hot">${esc(pp.name)} is hungry${pp.hay ? ', you have ' + pp.hay + ' hay' : ''}</a></p>` : ''; })() : ''}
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
    const w = week();
    if (!m.plays) w.fresh[id] = 1;
    (w.catGames[g.cat] = w.catGames[g.cat] || {})[id] = 1;
    if (d.gotd === id && !w.gotd.includes(today())) w.gotd.push(today());
    m.plays++;
    m.last = Date.now();
    if (new URLSearchParams(location.search).get('gotd') || d.gotd === id) { if (!me.gotd.includes(today()) && d.gotd === id) me.gotd.push(today()); }
    saveMe();
    checkAch();
    checkWeek();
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
    <button class="btn" id="tbtn">timer</button>
    <button class="btn${me.offline[id] ? ' on' : ''}" id="off">${me.offline[id] ? 'saved offline' : 'save offline'}</button>
    <a class="btn" href="/">back</a>
  </div>
</div>
<div class="frame"><iframe id="game" src="/g/${encodeURIComponent(id)}/" allow="fullscreen; autoplay; gamepad; pointer-lock" allowfullscreen></iframe>
<div class="timer" id="timer" hidden><div class="tt" id="tt">0:00.00</div><div class="row"><button class="btn hot" id="tgo">start</button><button class="btn" id="treset">reset</button><button class="btn" id="tx">x</button></div><div id="tsub"></div></div></div>
<div class="pinfo"><span>${esc(g.desc)}</span><span><span id="pnow"></span> · <span id="ptime">you: ${dur(m.secs)} on this</span> · ${pl(g.plays + 1, 'play')} here</span></div>
<div class="cols" style="margin-top:6px"><div><h2>fastest times <span class="dim">honor system, use the timer button</span></h2><div id="runs"><p class="dim">loading</p></div></div>
${related.length ? `<div><h2>more ${esc(g.cat)}</h2><div class="grid" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${related.slice(0, 6).map(x => card(x)).join('')}</div></div>` : ''}</div>`;
    drawLive();
    drawRuns(id);
    setupTimer(id);
    $('#off').onclick = () => pin(id);
    $('#like').onclick = async () => {
      const on = !me.likes[id];
      try {
        const r = await post('/api/like/' + id, { cid, on });
        if (on) { me.likes[id] = 1; week().likes[id] = 1; petFun(5); } else delete me.likes[id];
        checkWeek();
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
    view.innerHTML = `<h1>stuff</h1>
<h2 style="margin-top:12px">ridge originals</h2><div class="tiles"><a class="tile" href="/ridgle">ridgle<span>daily minecraft word</span></a><a class="tile" href="/oracle">the cow oracle<span>yes or no, the cow knows</span></a><a class="tile" href="/cow">your cow<span>feed it by playing games</span></a><a class="tile" href="/party">party<span>play with friends</span></a></div>
<h2>tools</h2><p class="dim">these open right here, from bob unblocking</p>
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
<h2>this week</h2>${weeklyBox()}
${Object.keys(me.badges).length ? `<p class="dim">weeks finished: ${Object.keys(me.badges).sort().map(esc).join(', ')}</p>` : ''}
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


  // ---------------- speedrun timer ----------------
  const ftime = ms => { const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, c = Math.floor(ms / 10) % 100, h = Math.floor(m / 60); return (h ? h + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0') + '.' + String(c).padStart(2, '0'); };
  async function drawRuns(id) {
    const el = $('#runs');
    if (!el) return;
    const list = await get('/api/runs/' + id).catch(() => []);
    el.innerHTML = list.length ? `<table class="t">${list.map((r, i) => `<tr><td class="dim">${i + 1}</td><td>${esc(r.name)}</td><td class="n">${ftime(r.ms)}</td><td class="n dim">${new Date(r.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</td></tr>`).join('')}</table>` : '<p class="dim">no times yet. start the timer, beat the game, submit</p>';
  }
  function setupTimer(id) {
    let t0 = 0, acc = 0, run = false, raf = 0;
    const show = () => { $('#tt').textContent = ftime(acc + (run ? performance.now() - t0 : 0)); if (run) raf = requestAnimationFrame(show); };
    $('#tbtn').onclick = () => { $('#timer').hidden = !$('#timer').hidden; };
    $('#tx').onclick = () => { $('#timer').hidden = true; };
    $('#treset').onclick = () => { run = false; acc = 0; cancelAnimationFrame(raf); $('#tgo').textContent = 'start'; $('#tsub').innerHTML = ''; show(); };
    $('#tgo').onclick = () => {
      if (!run) { run = true; t0 = performance.now(); $('#tgo').textContent = 'stop'; $('#tsub').innerHTML = ''; show(); return; }
      run = false;
      acc += performance.now() - t0;
      cancelAnimationFrame(raf);
      show();
      $('#tgo').textContent = 'resume';
      if (acc < 1000) return;
      $('#tsub').innerHTML = `<div class="row" style="margin-top:6px"><input type="text" id="tname" maxlength="16" placeholder="your name" value="${esc(store.get('name', ''))}" style="width:120px;padding:4px 8px"><button class="btn sky" id="tsend">submit</button></div>`;
      $('#tsend').onclick = async () => {
        const name = $('#tname').value.trim();
        try {
          await post('/api/runs/' + id, { cid, name, ms: Math.round(acc) });
          store.set('name', name);
          me.ran = 1;
          saveMe();
          checkAch();
          $('#tsub').innerHTML = '<span class="dim">submitted</span>';
          drawRuns(id);
        } catch (e) { toast(esc(e.message)); }
      };
    };
  }

  // ---------------- offline ----------------
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  let filesP = null;
  async function pin(id) {
    const b = $('#off');
    if (!('caches' in window)) return toast('this browser cant save games offline');
    if (me.offline[id]) {
      await caches.delete('ridge-g-' + id);
      delete me.offline[id];
      saveMe();
      b.classList.remove('on');
      b.textContent = 'save offline';
      return toast('removed the offline copy');
    }
    try {
      filesP = filesP || get('/g/files.json');
      const f = (await filesP)[id];
      if (!f) return toast('this one cant be saved offline');
      const c = await caches.open('ridge-g-' + id);
      const list = f.files.concat(['/g/' + id + '/', '/assets/thumbs/' + id + '.jpg']);
      let done = 0;
      for (let i = 0; i < list.length; i += 6) {
        await Promise.all(list.slice(i, i + 6).map(u => c.add(u).catch(() => {})));
        done = Math.min(list.length, i + 6);
        b.textContent = `saving ${Math.round((done / list.length) * 100)}%`;
      }
      me.offline[id] = Date.now();
      saveMe();
      checkAch();
      b.classList.add('on');
      b.textContent = 'saved offline';
      toast(`<b>offline</b>this game now works with no internet (${Math.round(f.size / 1e6)}mb)`);
    } catch (e) { b.textContent = 'save offline'; toast('couldnt save it, try again'); }
  }

  // ---------------- party ----------------
  async function party() {
    document.title = 'party - ridge';
    await data();
    drawParty(true);
  }
  function drawParty(first) {
    const pt = store.get('party');
    if (!pt) {
      view.innerHTML = `<h1>party</h1><p class="dim">make a party, send the code to your friends, and see what everyone is playing live. jump into whatever theyre on with one click</p>
<div class="cols" style="margin-top:16px">
<div class="box"><h2 style="margin-top:0">your name</h2><input type="text" id="pname" maxlength="16" placeholder="what friends see" value="${esc(store.get('name', ''))}"></div>
<div class="box"><h2 style="margin-top:0">start one</h2><button class="btn hot" id="pmake">make a party</button></div>
<div class="box"><h2 style="margin-top:0">join one</h2><div class="row"><input type="text" id="pcode" maxlength="4" placeholder="CODE" style="width:110px;text-transform:uppercase"><button class="btn sky" id="pjoin">join</button></div></div>
</div><p class="dim" id="pmsg"></p>`;
      const go = async u => {
        const name = $('#pname').value.trim();
        try {
          const r = await post(u, { cid, name });
          store.set('name', name);
          store.set('party', { code: r.code, name });
          me.partied = 1;
          petFun(10);
          saveMe();
          checkAch();
          lastParty = {};
          connectLive();
          live.partyView = r;
          drawParty(true);
          beat();
        } catch (e) { $('#pmsg').textContent = e.message; }
      };
      $('#pmake').onclick = () => go('/api/party');
      $('#pjoin').onclick = () => go('/api/party/' + $('#pcode').value.trim().toUpperCase() + '/join');
      $('#pcode').onkeydown = e => { if (e.key === 'Enter') $('#pjoin').click(); };
      return;
    }
    const v = live.partyView;
    if (!first && !$('#plist')) return;
    const html = `<div class="row" style="justify-content:space-between"><div><h1>party</h1><p class="dim" style="margin:0">send this code to your friends</p></div><button class="btn" id="pleave">leave</button></div>
<div class="code" style="margin:14px 0;font-size:34px">${esc(pt.code)}</div>
<div id="plist">${v ? v.members.map(m => { const g = m.game && byId(m.game); return `<div class="pm">${g ? `<img src="${thumb(g.id)}" alt="">` : '<span class="noimg"></span>'}<div><b>${esc(m.name)}${m.name === pt.name ? ' <span class="dim">(you)</span>' : ''}</b><span class="dim">${g ? 'playing ' + esc(g.name) + ' for ' + dur((Date.now() - m.since) / 1000) : 'just looking around'}</span></div>${g && m.name !== pt.name ? `<a class="btn hot" href="/play/${esc(g.id)}">join them</a>` : ''}</div>`; }).join('') : '<p class="dim">loading</p>'}</div>`;
    if (first || !$('#plist')) view.innerHTML = html; else $('#plist').outerHTML = html.slice(html.indexOf('<div id="plist">'));
    $('#pleave').onclick = async () => {
      await post('/api/party/' + pt.code + '/leave', { cid }).catch(() => {});
      store.set('party', null);
      live.partyView = null;
      connectLive();
      drawParty(true);
      drawLive();
    };
  }

  // ---------------- ridgle ----------------
  async function ridgle() {
    document.title = 'ridgle - ridge';
    const info = await get('/api/ridgle');
    const key = 'ridgle_' + info.day;
    const st = store.get(key, { rows: [], done: false });
    const words = new Set(info.words);
    let cur = '';
    const draw = () => {
      const rows = [];
      for (let i = 0; i < 6; i++) {
        const r = st.rows[i];
        const letters = r ? r.w : i === st.rows.length && !st.done ? cur.padEnd(5) : '     ';
        rows.push(`<div class="wr">${[...letters].map((c, j) => `<span class="${r ? r.c[j] : c.trim() ? 'f' : ''}">${esc(c.trim())}</span>`).join('')}</div>`);
      }
      const used = {};
      for (const r of st.rows) [...r.w].forEach((c, j) => { const v = r.c[j], o = used[c]; if (v === 'g' || (v === 'y' && o !== 'g') || !o) used[c] = v; });
      const kb = ['qwertyuiop', 'asdfghjkl', '>zxcvbnm<'].map(row => `<div class="kr">${[...row].map(k => `<button data-k="${k}" class="${used[k] || ''}${k === '>' || k === '<' ? ' wide' : ''}">${k === '>' ? 'enter' : k === '<' ? 'del' : k}</button>`).join('')}</div>`).join('');
      const total = info.dist.reduce((a, b) => a + b, 0);
      view.innerHTML = `<h1>ridgle</h1><p class="dim">a minecraft word every day. 6 tries. green is right spot, yellow is in the word somewhere</p>
<div class="wgrid">${rows.join('')}</div>
${st.done ? `<div class="box" style="max-width:420px;margin:14px auto"><b class="px">${st.win ? `got it in ${st.rows.length}` : 'out of tries'}</b>${st.answer ? `<p>the word was <b>${esc(st.answer)}</b></p>` : ''}
${(() => { const r = me.rdays || {}, ds = Object.keys(r); let streak = 0; const d0 = new Date(info.day + 'T12:00'); for (let i = 0; ; i++) { const k = new Date(d0 - i * 864e5).toLocaleDateString('en-CA'); if (r[k] > 0) streak++; else break; } const wins = ds.filter(k => r[k] > 0).length; return `<p class="dim" style="margin:6px 0">you: ${ds.length} played, ${ds.length ? Math.round((wins / ds.length) * 100) : 0}% won, streak ${streak}</p>`; })()}
<p class="dim" style="margin:6px 0">how everyone did today (${total})</p>${info.dist.map((n, i) => `<div class="dist"><span>${i < 6 ? i + 1 : 'x'}</span><i style="width:${total ? Math.max(4, (n / Math.max(...info.dist)) * 100) : 4}%">${n}</i></div>`).join('')}
<p><button class="btn sky" id="share">copy result</button></p></div>` : `<div class="kb">${kb}</div>`}
<p class="dim" id="wmsg" style="text-align:center"></p>`;
      if ($('#share')) $('#share').onclick = () => {
        const txt = `ridgle ${info.day} ${st.win ? st.rows.length : 'x'}/6\n` + st.rows.map(r => r.c.replace(/g/g, 'G').replace(/y/g, 'Y').replace(/x/g, '-')).join('\n') + '\nridgesmp.net';
        navigator.clipboard.writeText(txt).then(() => toast('copied'));
      };
    };
    const submit = async () => {
      if (cur.length < 5) return;
      if (!words.has(cur)) { $('#wmsg').textContent = 'not in the word list'; return; }
      try {
        const r = await post('/api/ridgle/guess', { guess: cur });
        st.rows.push({ w: cur, c: r.colors });
        cur = '';
        if (r.win || st.rows.length >= 6) {
          st.done = true;
          st.win = r.win;
          const fin = await post('/api/ridgle/done', { cid, tries: r.win ? st.rows.length : 7 }).catch(() => null);
          if (fin) { info.dist = fin.dist; if (fin.answer) st.answer = fin.answer; }
          if (r.win) { me.ridgled = 1; petFun(20); }
          // streak: consecutive days with a finished ridgle
          me.rdays = me.rdays || {};
          me.rdays[info.day] = r.win ? st.rows.length : 0;
          saveMe();
          checkAch();
        }
        store.set(key, st);
        draw();
      } catch (e) { $('#wmsg').textContent = e.message; }
    };
    const press = k => {
      if (st.done) return;
      if (k === '>' || k === 'Enter') return submit();
      if (k === '<' || k === 'Backspace') cur = cur.slice(0, -1);
      else if (/^[a-z]$/i.test(k) && cur.length < 5) cur += k.toLowerCase();
      draw();
    };
    view.onclick = e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); };
    ridgle.keys = e => { if (location.pathname === '/ridgle' && open && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA/.test(e.target.tagName)) press(e.key); };
    draw();
  }
  addEventListener('keydown', e => ridgle.keys && ridgle.keys(e));

  // ---------------- the cow oracle ----------------
  const ANSWERS = ['moo means yes', 'the cow says no', 'ask again after you touch grass', 'absolutely, go for it', 'not a chance', 'the cow is busy eating', 'signs point to moo', 'only if you beat doom first', 'yes but you wont like it', 'its not looking good', 'the herd has decided: yes', 'the herd has decided: no', 'probably, dont quote me', 'that is a question for tomorrow', 'definitely not today', 'the cow nods slowly', 'the cow walked away', 'yes, and it will be funny', 'no, and its your fault', 'flip a coin, the cow is tired'];
  function oracle() {
    document.title = 'the cow oracle - ridge';
    view.innerHTML = `<div style="max-width:560px;margin:0 auto;text-align:center"><h1>the cow oracle</h1><p class="dim">ask a yes or no question. the cow gives the same answer to the same question all day</p>
<pre class="cowart">       (__)
       (oo)
  /-----\\/
 / |    ||
*  ||---||
   ~~   ~~</pre>
<div class="row" style="justify-content:center"><input type="text" id="oq" maxlength="120" placeholder="will i pass my test" style="flex:1;min-width:220px"><button class="btn hot" id="oask">ask</button></div>
<p class="oans" id="oans"></p></div>`;
    const ask = () => {
      const qv = $('#oq').value.trim().toLowerCase().replace(/[^a-z0-9 ]/g, '');
      if (!qv) return;
      let h = 7;
      for (const c of qv + today()) h = (h * 33 + c.charCodeAt(0)) >>> 0;
      $('#oans').textContent = 'the cow is thinking';
      setTimeout(() => { $('#oans').textContent = ANSWERS[h % ANSWERS.length]; }, 900);
    };
    $('#oask').onclick = ask;
    $('#oq').onkeydown = e => { if (e.key === 'Enter') ask(); };
  }

  // ---------------- admin ----------------
  async function admin() {
    document.title = 'admin - ridge';
    const key = store.get('admin');
    const ask = msg => {
      view.innerHTML = `<h1>admin</h1><p class="dim">${msg || 'the key is in data/admin-key.txt on the server'}</p><div class="row"><input type="text" id="akey" placeholder="admin key" style="width:320px"><button class="btn hot" id="ago">go</button></div>`;
      $('#ago').onclick = () => { store.set('admin', $('#akey').value.trim()); admin(); };
    };
    if (!key) return ask();
    const r = await fetch('/api/admin/stats', { headers: { 'x-admin-key': key } });
    if (!r.ok) { store.set('admin', null); return ask('wrong key'); }
    const d = await r.json();
    const act = (u, b) => fetch(u, { method: 'POST', headers: { 'content-type': 'application/json', 'x-admin-key': key }, body: JSON.stringify(b) }).then(() => admin());
    view.innerHTML = `<div class="row" style="justify-content:space-between"><h1>admin</h1><button class="btn" id="aout">log out</button></div>
<div class="tiles" style="margin:14px 0"><div class="tile"><span>online now</span><div class="big">${d.online}</div></div><div class="tile"><span>total plays</span><div class="big">${fmt(d.total.plays)}</div></div><div class="tile"><span>hours played</span><div class="big">${fmt(Math.round(d.total.secs / 3600))}</div></div><div class="tile"><span>parties open</span><div class="big">${d.parties}</div></div><div class="tile"><span>cloud saves</span><div class="big">${d.cloud.saves}</div><span>${d.cloud.mb}mb</span></div></div>
<div class="cols"><div><h2>last 14 days</h2><table class="t"><tr><th>day</th><th style="text-align:right">minutes</th><th style="text-align:right">games</th><th style="text-align:right">peak online</th></tr>${d.days.reverse().map(x => `<tr><td>${x.day}</td><td class="n">${fmt(x.mins)}</td><td class="n">${x.games}</td><td class="n">${x.peak}</td></tr>`).join('')}</table></div>
<div><h2>requests</h2>${d.requests.length ? d.requests.sort((a, b) => b.votes - a.votes).map(x => `<div class="req${x.done ? ' done' : ''}"><span class="v">${x.votes}</span><span style="flex:1">${esc(x.name)}${x.hidden ? ' <span class="dim">(hidden)</span>' : ''}</span><button class="btn" data-a="${x.id}" data-f="done" data-v="${!x.done}">${x.done ? 'undo' : 'added'}</button><button class="btn" data-a="${x.id}" data-f="hidden" data-v="${!x.hidden}">${x.hidden ? 'show' : 'hide'}</button></div>`).join('') : '<p class="dim">none</p>'}</div></div>`;
    $('#aout').onclick = () => { store.set('admin', null); admin(); };
    view.onclick = e => { const b = e.target.closest('[data-a]'); if (b) act('/api/admin/requests/' + b.dataset.a, { [b.dataset.f]: b.dataset.v === 'true' }); };
  }


  // ---------------- the cow (ridge pet) ----------------
  // every 5 minutes you play a game earns a hay bale. hunger drops over real time,
  // likes, ridgles and parties make it happy, total play time levels it up
  function pet() {
    const p = Object.assign({ name: '', born: Date.now(), food: 80, fun: 70, t: Date.now(), hay: 0, earned: 0, fed: 0 }, me.pet || {});
    const hrs = (Date.now() - p.t) / 36e5;
    p.food = Math.max(0, p.food - hrs * 4);
    p.fun = Math.max(0, p.fun - hrs * 3);
    p.t = Date.now();
    const bales = Math.floor(total() / 300);
    if (bales > p.earned) { p.hay += bales - p.earned; p.earned = bales; }
    me.pet = p;
    return p;
  }
  const petFun = n => { const p = pet(); p.fun = Math.min(100, p.fun + n); saveMe(); };
  const petLevel = () => Math.floor(Math.sqrt(total() / 600)) + 1;
  const COWPX = [
    '..bb........bb..',
    '..bwwwwwwwwwwb..',
    '...wwbbwwwwbww..',
    '...wwbbwwwwwww..',
    '...weewwwweeww..',
    '...wwwwwwwwwww..',
    '....pppppppp....',
    '....pnpppnpp....',
    '.wwwwbbwwwwbbwww',
    '.wwwbbbwwwwbbwwt',
    '.wbwwwwwwwwwwwww',
    '.wwwwwwbbbwwwwww',
    '.wwwwwbbbbwwwwbw',
    '..ww.ww...ww.ww.',
    '..ww.ww...ww.ww.',
    '..kk.kk...kk.kk.',
  ];
  function cowSvg(mood) {
    const col = { b: '#1a1a1a', w: '#f2f2f2', p: '#f4a7b9', n: '#b85c74', e: mood === 'sad' ? '#5ec8ff' : '#111', k: '#3a3a3a', t: '#1a1a1a' };
    let r = '';
    COWPX.forEach((row, y) => [...row].forEach((c, x) => { if (col[c]) r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${col[c]}"/>`; }));
    return `<svg viewBox="0 0 16 16" width="192" height="192" shape-rendering="crispEdges" class="cow${mood === 'happy' ? ' hop' : ''}">${r}</svg>`;
  }
  function petPage() {
    document.title = 'your cow - ridge';
    const p = pet();
    saveMe();
    if (!p.name) {
      view.innerHTML = `<div style="max-width:520px;margin:0 auto;text-align:center"><h1>adopt a cow</h1><p class="dim">it eats hay, you get hay by playing games. 5 minutes of any game is one bale</p>${cowSvg('ok')}<div class="row" style="justify-content:center"><input type="text" id="cname" maxlength="16" placeholder="name it"><button class="btn hot" id="adopt">adopt</button></div></div>`;
      $('#adopt').onclick = () => { const n = $('#cname').value.trim().slice(0, 16); if (n.length < 1) return; p.name = n; p.born = Date.now(); me.pet = p; saveMe(); petPage(); };
      return;
    }
    const mood = p.food < 20 || p.fun < 20 ? 'sad' : p.food > 70 && p.fun > 70 ? 'happy' : 'ok';
    const say = mood === 'sad' ? (p.food < 20 ? 'its starving. go play something' : 'its bored. like a game or do the ridgle') : mood === 'happy' ? 'moo' : 'its doing fine';
    const days = Math.max(1, Math.round((Date.now() - p.born) / 864e5));
    view.innerHTML = `<div class="petwrap"><div class="petcow">${cowSvg(mood)}<p class="px">${esc(p.name)}</p><p class="dim">${esc(say)}</p></div>
<div class="petinfo">
<div class="tiles"><div class="tile"><span>level</span><div class="big">${petLevel()}</div></div><div class="tile"><span>age</span><div class="big">${days}d</div></div><div class="tile"><span>hay</span><div class="big">${p.hay}</div></div><div class="tile"><span>times fed</span><div class="big">${p.fed}</div></div></div>
<div class="meter"><span>food</span><b><i style="width:${p.food}%"></i></b></div>
<div class="meter"><span>fun</span><b><i style="width:${p.fun}%;background:var(--sky)"></i></b></div>
<div class="row" style="margin-top:12px"><button class="btn hot" id="feed"${p.hay ? '' : ' disabled'}>feed a bale${p.hay ? '' : ' (no hay)'}</button><button class="btn" id="pat">pat it</button><a class="btn" href="/ridgle">ridgle (+fun)</a></div>
<p class="dim" style="font-size:13px">hay comes from playing, 1 bale per 5 minutes. food goes down 4 an hour, fun 3 an hour. it levels up as you play more. it never dies, it just gets sad</p></div></div>`;
    $('#feed').onclick = () => { if (!p.hay) return; p.hay--; p.fed++; p.food = Math.min(100, p.food + 25); me.pet = p; saveMe(); petPage(); };
    $('#pat').onclick = () => { if (Date.now() - (p.pat || 0) < 60e3) return toast('it already got pats, give it a minute'); p.pat = Date.now(); p.fun = Math.min(100, p.fun + 5); me.pet = p; saveMe(); petPage(); };
  }

  // ---------------- router ----------------
  async function route() {
    if (!open) return;
    view.onclick = null;
    const p = location.pathname.replace(/\/+$/, '') || '/';
    if (!p.startsWith('/play/')) { playing = null; document.title = 'ridge'; }
    for (const a of document.querySelectorAll('#top nav a')) {
      const h = a.getAttribute('href');
      a.classList.toggle('on', h === '/' ? p === '/' || p.startsWith('/play/') : p.startsWith(h) || (h === '/stuff' && /^\/(use|ridgle|oracle|cow)/.test(p)));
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
      else if (p === '/party') await party();
      else if (p === '/ridgle') await ridgle();
      else if (p === '/oracle') oracle();
      else if (p === '/cow') petPage();
      else if (p === '/admin') await admin();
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
