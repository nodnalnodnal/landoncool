// ctrl+k search, keyboard shortcuts, and "updated x ago" in the footer
(() => {
  const $ = (t, a = {}, ...kids) => { const e = Object.assign(document.createElement(t), a); e.append(...kids); return e; };
  let pages = null;
  const getPages = () => pages || (pages = fetch('/assets/pages.json').then(r => r.json()).catch(() => []));

  // ---------- search ----------
  let box, input, list, items = [], sel = 0;
  function score(q, p) {
    const t = p.t.toLowerCase(), u = p.p.toLowerCase();
    if (!q) return 1;
    if (t.startsWith(q)) return 100 - t.length / 10;
    if (t.includes(q)) return 60 - t.indexOf(q);
    if (u.includes(q)) return 40 - u.indexOf(q);
    let i = 0;
    for (const c of t) if (c === q[i]) i++;
    return i === q.length ? 10 : 0;
  }
  async function draw() {
    const q = input.value.trim().toLowerCase();
    const all = await getPages();
    items = all.map(p => [score(q, p), p]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 12).map(x => x[1]);
    sel = 0;
    list.replaceChildren(...items.map((p, i) => $('a', { href: p.p, className: i ? '' : 'on' }, $('span', { textContent: p.t }), $('small', { textContent: p.p }))));
    if (!items.length) list.append($('div', { className: 'none', textContent: 'nothing called that' }));
  }
  function move(d) {
    if (!items.length) return;
    sel = (sel + d + items.length) % items.length;
    [...list.children].forEach((a, i) => a.classList.toggle('on', i === sel));
    list.children[sel].scrollIntoView({ block: 'nearest' });
  }
  function open() {
    if (!box) {
      input = $('input', { type: 'text', placeholder: 'go to a page', spellcheck: false, autocomplete: 'off' });
      list = $('div', { className: 'res' });
      box = $('dialog', { id: 'lcSearch' }, input, list, $('div', { className: 'tip', textContent: 'up/down to pick, enter to go, esc to close' }));
      input.oninput = draw;
      input.onkeydown = e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
        else if (e.key === 'Enter' && items[sel]) location.href = items[sel].p;
      };
      box.onclick = e => { if (e.target === box) box.close(); };
      document.body.append(box);
    }
    input.value = '';
    draw();
    box.showModal();
    input.focus();
  }

  // ---------- help ----------
  let help;
  function showHelp() {
    if (!help) {
      const rows = [['ctrl k or /', 'search every page'], ['g h', 'home'], ['g p', 'projects'], ['g b', 'blog'], ['g a', 'arcade'], ['g v', 'versions'], ['r', 'random page'], ['t', 'switch theme'], ['?', 'this']];
      help = $('dialog', { id: 'lcHelp' }, $('b', { textContent: 'keyboard shortcuts' }),
        $('table', {}, ...rows.map(([k, v]) => $('tr', {}, $('td', {}, $('kbd', { textContent: k })), $('td', { textContent: v })))));
      help.onclick = () => help.close();
      document.body.append(help);
    }
    help.showModal();
  }

  // ---------- keys ----------
  const GO = { h: '/', p: '/projects/', b: '/blog/', a: '/arcade/', v: '/versions/' };
  let g = 0;
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); open(); return; }
    const t = e.target;
    if (e.ctrlKey || e.metaKey || e.altKey || t.isContentEditable || /^(input|textarea|select)$/i.test(t.tagName) || document.querySelector('dialog[open]')) return;
    if (g && GO[e.key]) { location.href = GO[e.key]; return; }
    g = 0;
    if (e.key === 'g') { g = 1; setTimeout(() => { g = 0; }, 1200); }
    else if (e.key === '/') { e.preventDefault(); open(); }
    else if (e.key === '?') showHelp();
    else if (e.key === 'r') location.href = '/random/';
    else if (e.key === 't' && window.LCTheme) LCTheme.cycle();
  });

  // ---------- updated x ago ----------
  const foot = document.querySelector('body > footer');
  if (foot) {
    const s = $('span', { className: 'muted', id: 'updated' });
    foot.append(s, $('span', { className: 'muted', innerHTML: 'press <kbd>?</kbd> for shortcuts' }));
    const ago = t => {
      const m = Math.round((Date.now() - t) / 60e3);
      return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : m < 1440 ? Math.round(m / 60) + 'h ago' : Math.round(m / 1440) + 'd ago';
    };
    const show = c => { s.innerHTML = `updated <a href="/versions/">${ago(c.t)}</a>: ${c.m.replace(/[<>&]/g, '')}`; };
    let c = null;
    try { c = JSON.parse(sessionStorage.getItem('lcUpdated')); } catch (e) {}
    if (c && Date.now() - c.at < 10 * 60e3) show(c);
    else fetch('https://api.github.com/repos/nodnalnodnal/landoncool/commits?per_page=5')
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(list => {
        const x = list.find(k => !/^merge /i.test(k.commit.message)) || list[0];
        c = { t: Date.parse(x.commit.author.date), m: x.commit.message.split('\n')[0].slice(0, 60), at: Date.now() };
        try { sessionStorage.setItem('lcUpdated', JSON.stringify(c)); } catch (e) {}
        show(c);
      }).catch(() => {});
  }
})();
