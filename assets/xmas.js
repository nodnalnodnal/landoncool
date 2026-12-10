// holiday stuff: snow, a tree in the corner, lights and a countdown
// runs dec 1 to jan 7. add ?xmas to the url to see it any time
(() => {
  const now = new Date(), m = now.getMonth(), d = now.getDate();
  const on = (m === 11) || (m === 0 && d <= 7) || /[?&]xmas\b/.test(location.search);
  if (!on) return;
  const root = document.documentElement;
  root.classList.add('xmas');
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = '/assets/xmas.css';
  document.head.appendChild(css);

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SNOW = 'lcSnow';
  const snowOn = () => { try { const v = localStorage.getItem(SNOW); return v ? v === '1' : !still; } catch (e) { return !still; } };

  // ---------- falling snow ----------
  let cv, cx, flakes = [], raf = 0, font = 'monospace';
  function size() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }
  function flake(top) {
    return { x: Math.random() * innerWidth, y: top ? Math.random() * innerHeight : -8, c: Math.random() < .35 ? '*' : '.', z: 11 + Math.random() * 7 | 0, s: .25 + Math.random() * .6, w: Math.random() * 6.28, o: .3 + Math.random() * .5 };
  }
  function tick() {
    const p = devicePixelRatio;
    cx.setTransform(p, 0, 0, p, 0, 0);
    cx.clearRect(0, 0, innerWidth, innerHeight);
    cx.fillStyle = getComputedStyle(root).getPropertyValue('--subtext0') || '#aaa';
    for (const f of flakes) {
      f.y += f.s; f.w += .01 + f.s * .01; f.x += Math.sin(f.w) * .35;
      if (f.y > innerHeight + 8) Object.assign(f, flake(false));
      cx.globalAlpha = f.o;
      cx.font = f.z + 'px ' + font; cx.fillText(f.c, f.x, f.y);
    }
    raf = requestAnimationFrame(tick);
  }
  function startSnow() {
    if (cv) return;
    cv = document.createElement('canvas'); cv.id = 'xsnow'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv); cx = cv.getContext('2d'); size();
    font = getComputedStyle(root).getPropertyValue('--font') || 'monospace';
    const n = Math.round(Math.min(60, innerWidth * innerHeight / 22000));
    flakes = Array.from({ length: n }, () => flake(true));
    addEventListener('resize', size);
    raf = requestAnimationFrame(tick);
  }
  function stopSnow() { cancelAnimationFrame(raf); if (cv) cv.remove(); cv = null; removeEventListener('resize', size); }
  document.addEventListener('visibilitychange', () => {
    if (!cv) return;
    if (document.hidden) cancelAnimationFrame(raf); else raf = requestAnimationFrame(tick);
  });

  // ---------- countdown ----------
  function note() {
    const t = new Date(), y = t.getMonth() === 0 ? t.getFullYear() - 1 : t.getFullYear();
    const xmas = new Date(y, 11, 25), ny = new Date(y + 1, 0, 1);
    const days = a => Math.ceil((a - new Date(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5);
    if (t.getMonth() === 0) return `happy <b>${y + 1}</b>`;
    if (t.getDate() < 24) return `<b>${days(xmas)}</b> days til christmas`;
    if (t.getDate() === 24) return 'its christmas eve';
    if (t.getDate() === 25) return 'merry christmas';
    if (t.getDate() < 31) return `<b>${days(ny)}</b> days til ${y + 1}`;
    const s = Math.max(0, Math.floor((ny - t) / 1000));
    const p = n => String(n).padStart(2, '0');
    return `<b>${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}</b> til ${y + 1}`;
  }

  // ---------- fireworks for new years ----------
  function boom() {
    if (still || document.getElementById('xboom')) return;
    const c = document.createElement('canvas'); c.id = 'xboom'; document.body.appendChild(c);
    const g = c.getContext('2d'), p = devicePixelRatio, W = innerWidth, H = innerHeight;
    c.width = W * p; c.height = H * p; g.scale(p, p);
    const cols = ['#f5c542', '#ff5b5b', '#5bc0ff', '#7dff7d', '#ff8af0', '#fff'];
    let parts = [], left = 9, t = 0;
    (function frame() {
      if (left > 0 && t % 22 === 0) {
        left--;
        const x = W * (.15 + Math.random() * .7), y = H * (.12 + Math.random() * .4), col = cols[Math.random() * cols.length | 0];
        for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, v = 1 + Math.random() * 3.5; parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 60 + Math.random() * 30, col }); }
      }
      t++;
      g.clearRect(0, 0, W, H);
      parts = parts.filter(q => q.life-- > 0);
      for (const q of parts) { q.vy += .04; q.vx *= .985; q.vy *= .985; q.x += q.vx; q.y += q.vy; g.globalAlpha = Math.min(1, q.life / 40); g.fillStyle = q.col; g.fillRect(q.x, q.y, 2.5, 2.5); }
      if (parts.length || left > 0) requestAnimationFrame(frame); else c.remove();
    })();
  }

  // ---------- the tree ----------
  // ascii tree. o and * are the lights
  const ROWS = ['     *     ', '    /o\\    ', '   /.*.\\   ', '  /o.o.*\\  ', ' /*.o.*.o\\ ', '/o.*..o.*.\\', '    |_|    '];
  const COLS = ['r', 'g', 'y', 'b'];
  let k = 0;
  const TREE = '<pre aria-hidden="true">' + ROWS.map((r, n) => [...r].map(c =>
    n === 0 && c === '*' ? '<b class="st">*</b>' :
    (c === 'o' || c === '*') ? `<b class="l ${COLS[k++ % 4]}">${c}</b>` :
    n === 6 ? `<i>${c}</i>` : c).join('')).join('\n') + '</pre>';

  // ---------- lights over the header ----------
  function lights(h) {
    const el = document.createElement('div');
    el.className = 'xlights'; el.setAttribute('aria-hidden', 'true');
    h.prepend(el);
    const draw = () => {
      const ch = parseFloat(getComputedStyle(el).fontSize) * .6 || 8;
      const n = Math.max(3, Math.floor(el.clientWidth / ch / 5));
      let out = '';
      for (let i = 0; i < n; i++) out += `--<b class="${['r', 'g', 'y', 'b'][i % 4]}">o</b>--`;
      el.innerHTML = out;
    };
    let last = 0;
    new ResizeObserver(() => { const w = el.clientWidth; if (w && w !== last) { last = w; draw(); } }).observe(el);
  }

  function init() {
    const h = document.querySelector('body > header');
    if (h) {
      lights(h);
      const p = document.createElement('p'); p.className = 'xnote';
      p.innerHTML = note(); h.appendChild(p);
      if (now.getMonth() === 11 && now.getDate() === 31) {
        const iv = setInterval(() => {
          p.innerHTML = note();
          if (new Date().getMonth() === 0) { clearInterval(iv); boom(); }
        }, 1000);
      }
    }
    // a few fireworks once a visit in the first days of january
    if (now.getMonth() === 0) { try { if (!sessionStorage.getItem('lcBoom')) { sessionStorage.setItem('lcBoom', '1'); setTimeout(boom, 600); } } catch (e) {} }

    const b = document.createElement('button');
    b.id = 'xtree'; b.type = 'button'; b.innerHTML = TREE;
    const label = () => { b.title = snowOn() ? 'stop the snow' : 'make it snow'; b.setAttribute('aria-label', b.title); };
    b.onclick = () => {
      const v = !snowOn();
      try { localStorage.setItem(SNOW, v ? '1' : '0'); } catch (e) {}
      v ? startSnow() : stopSnow(); label();
    };
    label();
    document.body.appendChild(b);
    if (snowOn()) startSnow();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
