(() => {
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ls = {
    get: k => { try { return localStorage.getItem('rg_' + k); } catch (e) { return null; } },
    set: (k, v) => { try { v == null ? localStorage.removeItem('rg_' + k) : localStorage.setItem('rg_' + k, v); } catch (e) {} },
  };

  // ---------------- getting in and out ----------------
  let open = false, loaded = false;
  function unlock() {
    if (open) return;
    open = true;
    $('#dead').hidden = true;
    $('#app').hidden = false;
    if (!loaded) { loaded = true; load(); }
    setTimeout(() => $('#q').focus(), 30);
  }
  function hide() {
    open = false;
    $('#app').hidden = true;
    $('#dead').hidden = false;
    $('#q').value = '';
    search('');
    if (document.activeElement) document.activeElement.blur();
  }

  let typed = '', lastEsc = 0;
  addEventListener('keydown', e => {
    if (e.key === '`' || (e.key === 'Escape' && Date.now() - lastEsc < 600)) {
      if (open) { e.preventDefault(); hide(); }
      return;
    }
    if (e.key === 'Escape') { lastEsc = Date.now(); return; }
    if (!open && e.key.length === 1) {
      typed = (typed + e.key.toLowerCase()).slice(-3);
      if (typed === 'moo') unlock();
    }
  });
  let taps = [];
  $('#logo').addEventListener('click', () => {
    taps = taps.filter(t => Date.now() - t < 3000).concat(Date.now());
    if (taps.length >= 5) { taps = []; unlock(); }
  });

  const stay = $('#stay');
  const drawStay = () => { stay.textContent = ls.get('stay') ? 'skip the fake page on this device: on' : 'skip the fake page on this device: off'; };
  stay.onclick = e => { e.preventDefault(); ls.set('stay', ls.get('stay') ? null : '1'); drawStay(); };
  drawStay();
  if (ls.get('stay')) unlock();

  // ---------------- how links open ----------------
  let mode = ls.get('mode') || 'tab';
  const drawMode = () => { for (const b of document.querySelectorAll('#mode button')) b.classList.toggle('on', b.dataset.m === mode); };
  $('#mode').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    mode = b.dataset.m;
    ls.set('mode', mode);
    drawMode();
  };
  drawMode();

  function go(url) {
    if (mode === 'new') return window.open(url, '_blank', 'noopener');
    if (mode === 'blank') {
      const w = window.open('about:blank', '_blank');
      if (!w) return (location.href = url);
      w.document.write('<!doctype html><html><head><meta name="referrer" content="no-referrer"><style>html,body{margin:0;height:100%;overflow:hidden}iframe{border:0;width:100%;height:100%}</style></head><body><iframe allow="fullscreen; autoplay; gamepad" allowfullscreen></iframe></body></html>');
      w.document.close();
      w.document.querySelector('iframe').src = url;
      return;
    }
    location.href = url;
  }

  // ---------------- mirrors ----------------
  let sites = [], home = { results: {} };
  const here = {}; // url -> {ok, ms} or undefined while checking
  function probe(site, m) {
    return new Promise(res => {
      const img = new Image();
      const t0 = performance.now();
      const done = ok => {
        if (here[m.url]) return;
        here[m.url] = { ok, ms: ok ? Math.round(performance.now() - t0) : null };
        res();
      };
      setTimeout(() => done(false), 6000);
      img.onload = () => done(img.naturalWidth > 0);
      img.onerror = () => done(false);
      img.referrerPolicy = 'no-referrer';
      img.src = m.url + site.probe + '?r=' + Date.now();
    });
  }
  function best(id) {
    const s = sites.find(x => x.id === id);
    if (!s) return '';
    const pin = ls.get('pin_' + id);
    if (pin && here[pin] && here[pin].ok) return pin;
    const ok = s.mirrors.find(m => here[m.url] && here[m.url].ok);
    if (ok) return ok.url;
    // nothing confirmed yet, go with the first one that isnt known to be blocked
    const maybe = s.mirrors.find(m => !here[m.url]);
    return (maybe || s.mirrors[0]).url;
  }
  const short = u => u.replace(/^https?:\/\//, '');

  function drawVia() {
    $('#via').innerHTML = sites.map(s => {
      const b = best(s.id);
      const st = here[b];
      return `${esc(s.name)} via <b>${esc(short(b))}</b> ${st === undefined ? '<span class="wait">checking</span>' : st.ok ? '<span class="ok">works</span>' : '<span class="bad">all blocked</span>'}`;
    }).join(' &nbsp; ');
  }
  function drawMirrors() {
    $('#mirrors').innerHTML = sites.map(s => `<table class="mir"><tr><th>${esc(s.name)}</th><th>here</th><th>from home</th><th></th></tr>${s.mirrors.map(m => {
      const h = here[m.url], o = home.results[m.url], pinned = ls.get('pin_' + s.id) === m.url;
      return `<tr><td>${esc(short(m.url))} <span class="dim">${esc(m.note)}</span></td>
<td>${h === undefined ? '<span class="wait">checking</span>' : h.ok ? `<span class="ok">works</span> <span class="dim">${h.ms}ms</span>` : '<span class="bad">blocked</span>'}</td>
<td>${!o ? '<span class="wait">-</span>' : o.ok ? '<span class="ok">up</span>' : `<span class="bad">down</span> <span class="dim">${esc(o.code)}</span>`}</td>
<td><button class="btn${pinned ? ' on' : ''}" data-pin="${esc(s.id)}" data-url="${esc(m.url)}">${pinned ? 'using' : 'use'}</button></td></tr>`;
    }).join('')}</table>`).join('');
  }
  $('#mirrors').onclick = e => {
    const b = e.target.closest('[data-pin]');
    if (!b) return;
    const cur = ls.get('pin_' + b.dataset.pin);
    ls.set('pin_' + b.dataset.pin, cur === b.dataset.url ? null : b.dataset.url);
    refresh();
  };

  // ---------------- content ----------------
  let idx = null, cat = 'all';
  function link(site, p, inner, cls = '') {
    return `<a class="${cls}" href="${esc(best(site) + p)}" data-site="${site}" data-path="${esc(p)}">${inner}</a>`;
  }
  function drawGames() {
    const cats = ['all', ...new Set(idx.games.map(g => g.cat))];
    $('#cats').innerHTML = cats.map(c => `<button class="btn${c === cat ? ' on' : ''}" data-cat="${esc(c)}">${esc(c)}</button>`).join('');
    const list = idx.games.filter(g => cat === 'all' || g.cat === cat);
    $('#gc').textContent = list.length;
    const b = best('bob');
    $('#games').innerHTML = list.map(g => link('bob', '/games/?g=' + encodeURIComponent(g.id), `<img src="${esc(b)}/assets/thumbs/${esc(g.id)}.jpg" alt="" loading="lazy" referrerpolicy="no-referrer"><span title="${esc(g.desc)}">${esc(g.name)}</span>`, 'game')).join('');
  }
  $('#cats').onclick = e => {
    const b = e.target.closest('[data-cat]');
    if (b) { cat = b.dataset.cat; drawGames(); }
  };
  function drawLists() {
    $('#tools').innerHTML = idx.tools.map(t => `<li>${link('bob', t.path, esc(t.name))}</li>`).join('');
    $('#cool').innerHTML = idx.cool.map(p => `<li>${link('cool', p.path, esc(p.name))}</li>`).join('');
  }
  function refresh() {
    drawVia();
    drawMirrors();
    if (idx) { drawGames(); drawLists(); search($('#q').value); }
  }

  // search across both sites
  let hits = [], sel = 0;
  function search(q) {
    q = q.trim().toLowerCase();
    const res = $('#res');
    if (!q || !idx) { res.hidden = true; res.innerHTML = ''; hits = []; return; }
    const score = (s, w = 1) => { s = s.toLowerCase(); return s === q ? 100 * w : s.startsWith(q) ? 50 * w : s.includes(q) ? 20 * w : 0; };
    hits = [
      ...idx.games.map(g => ({ site: 'bob', path: '/games/?g=' + encodeURIComponent(g.id), name: g.name, sub: g.desc, s: score(g.name, 2) + score(g.desc) + score(g.cat) })),
      ...idx.tools.map(t => ({ site: 'bob', path: t.path, name: t.name, sub: 'tool', s: score(t.name, 2) })),
      ...idx.cool.map(p => ({ site: 'cool', path: p.path, name: p.name, sub: p.path, s: score(p.name, 2) + score(p.path) })),
    ].filter(h => h.s > 0).sort((a, b) => b.s - a.s).slice(0, 30);
    sel = 0;
    res.hidden = false;
    res.innerHTML = hits.length ? hits.map((h, i) => link(h.site, h.path, `<span class="tag ${h.site}">${h.site === 'bob' ? 'bob' : 'cool'}</span><span>${esc(h.name)} <span class="dim">${esc(h.sub)}</span></span>`, 'hit' + (i === 0 ? ' sel' : ''))).join('') : '<p class="dim">nothing for that</p>';
  }
  $('#q').addEventListener('input', e => search(e.target.value));
  $('#q').addEventListener('keydown', e => {
    if (!hits.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      sel = (sel + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length;
      document.querySelectorAll('#res a.hit').forEach((a, i) => a.classList.toggle('sel', i === sel));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(best(hits[sel].site) + hits[sel].path);
    }
  });

  // every link picks its mirror when you click it, so a late probe result still counts
  document.addEventListener('click', e => {
    const a = e.target.closest('a[data-site]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    e.preventDefault();
    go(best(a.dataset.site) + a.dataset.path);
  });

  async function load() {
    try {
      const m = await fetch('/api/mirrors').then(r => r.json());
      sites = m.sites;
      home = m.home;
    } catch (e) {}
    drawVia();
    drawMirrors();
    fetch('/api/index').then(r => r.json()).then(d => { idx = d; refresh(); }).catch(() => { $('#games').innerHTML = '<p class="dim">couldnt load the list, refresh in a sec</p>'; });
    for (const s of sites) for (const mi of s.mirrors) probe(s, mi).then(refresh);
  }
})();
