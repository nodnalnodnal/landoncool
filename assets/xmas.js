// holiday stuff. runs dec 1 to jan 7, or any time with ?xmas in the url
// snow is scott schillers dhtml snowstorm (2003) and the lights are from his
// christmas light smashfest. both bsd, see /assets/xmas/LICENSE-schillmania.txt
(() => {
  const now = new Date(), m = now.getMonth(), d = now.getDate();
  const on = (m === 11) || (m === 0 && d <= 7) || /[?&]xmas\b/.test(location.search);
  if (!on) return;
  const root = document.documentElement;
  root.classList.add('xmas');
  const css = document.createElement('link');
  css.rel = 'stylesheet'; css.href = '/assets/xmas.css';
  document.head.appendChild(css);

  const DIR = '/assets/xmas/';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = matchMedia('(max-width: 600px)').matches;
  const SNOW = 'lcSnow';
  const snowOn = () => { try { const v = localStorage.getItem(SNOW); return v ? v === '1' : !still; } catch (e) { return !still; } };
  const light = () => { const t = root.dataset.theme; return t === 'light' || (t === 'auto' && matchMedia('(prefers-color-scheme: light)').matches); };

  // ---------- snowstorm ----------
  let loading = false;
  function startSnow() {
    if (window.snowStorm) { if (!snowStorm.active) snowStorm.toggleSnow(); return; }
    if (loading) return;
    loading = true;
    const s = document.createElement('script');
    s.src = DIR + 'snowstorm-min.js';
    s.onload = () => {
      const S = window.snowStorm;
      S.autoStart = false;
      S.excludeMobile = false;
      S.flakesMaxActive = phone ? 24 : 48;
      S.flakesMax = phone ? 60 : 110;
      S.snowColor = root.dataset.theme === 'terminal' ? '#c6ffc6' : light() ? '#a9bbd0' : '#fff';
      S.className = 'xflake';
      S.zIndex = 45;
      S.start();
    };
    document.head.appendChild(s);
  }
  function stopSnow() { if (window.snowStorm && snowStorm.active) snowStorm.toggleSnow(); }

  // ---------- christmas light smashfest ----------
  // sprite rows are blue green red white. columns are lit, unlit, then broken
  function lights() {
    const wrap = document.createElement('div');
    wrap.id = 'xlsf'; wrap.setAttribute('aria-hidden', 'true');
    root.appendChild(wrap);
    const sounds = [0, 1, 2, 3, 4, 5].map(i => DIR + `glass${i}.mp3`);
    let bulbs = [], size = 0;

    function setFrame(b, col) { b.el.style.backgroundPosition = `${-col * size}px ${-b.type * size}px`; }

    function burst(b) {
      const r = b.el.getBoundingClientRect(), k = size / 50;
      const box = document.createElement('div');
      box.className = 'xlsf-burst';
      box.style.left = (r.left + scrollX + (size - 50) / 2) + 'px'; box.style.top = (r.top + scrollY + (size - 50) / 2) + 'px';
      root.appendChild(box);
      const dirs = [[-5, -5], [0, -5], [5, -5], [-5, 0], [0, 0], [5, 0], [5, -5], [5, 0], [5, 5]];
      let left = dirs.length;
      dirs.forEach(([vx, vy]) => {
        const f = document.createElement('div');
        f.className = 'xlsf-frag';
        box.appendChild(f);
        vx *= 1.5 + Math.random(); vy *= 1.5 + Math.random();
        const t0 = performance.now();
        (function step(t) {
          const p = Math.min(1, (t - t0) / 1000), e = 1 - Math.pow(1 - p, 4);
          const phase = 1 + Math.min(3, Math.floor(p * 4));
          f.style.backgroundPosition = `${-phase * 50}px ${-b.type * 50}px`;
          f.style.transform = `translate(${vx * 8 * e}px, ${vy * 8 * e + 150 * p * p}px) scale(${k})`;
          f.style.opacity = 1 - p * p;
          if (p < 1) requestAnimationFrame(step); else if (!--left) box.remove();
        })(t0);
      });
    }

    function smash(b) {
      if (b.broken) return;
      b.broken = true;
      try { const a = new Audio(sounds[Math.random() * 6 | 0]); a.volume = .35; a.play().catch(() => {}); } catch (e) {}
      if (!still) burst(b);
      setFrame(b, 2);
      setTimeout(() => { b.broken = false; setFrame(b, 0); }, 30000 + Math.random() * 20000);
    }

    function build() {
      size = innerWidth > 900 ? 50 : 32;
      wrap.innerHTML = '';
      wrap.style.height = size + 'px';
      const n = Math.ceil(innerWidth / size);
      bulbs = [];
      for (let i = 0; i < n; i++) {
        const el = document.createElement('div');
        el.className = 'xlsf-light';
        el.style.left = (i * size) + 'px';
        el.style.width = el.style.height = size + 'px';
        el.style.backgroundImage = `url(${DIR}bulbs-${size}x${size}-top.png)`;
        const b = { el, type: Math.random() * 4 | 0, broken: false };
        wrap.appendChild(el);
        setFrame(b, 0);
        el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') smash(b); });
        el.addEventListener('pointerdown', () => smash(b));
        bulbs.push(b);
      }
    }
    build();
    let last = innerWidth;
    addEventListener('resize', () => { if (Math.abs(innerWidth - last) > 40) { last = innerWidth; build(); } });

    // random flicker like the original
    if (!still) setInterval(() => {
      if (document.hidden) return;
      for (let i = 0; i < Math.max(1, bulbs.length / 12); i++) {
        const b = bulbs[Math.random() * bulbs.length | 0];
        if (b && !b.broken) setFrame(b, Math.random() < .5 ? 1 : 0);
      }
    }, 500);
  }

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

  function init() {
    const h = document.querySelector('body > header');
    if (h) {
      const p = document.createElement('p'); p.className = 'xnote';
      p.innerHTML = note(); h.appendChild(p);
      if (m === 11 && d === 31) {
        const iv = setInterval(() => {
          p.innerHTML = note();
          if (new Date().getMonth() === 0) { clearInterval(iv); boom(); }
        }, 1000);
      }
    }
    if (m === 0) { try { if (!sessionStorage.getItem('lcBoom')) { sessionStorage.setItem('lcBoom', '1'); setTimeout(boom, 600); } } catch (e) {} }

    lights();

    // snow on/off switch in the footer next to cow mode
    const f = document.querySelector('body > footer');
    if (f) {
      const l = document.createElement('label');
      l.className = 'xsnow-toggle';
      l.innerHTML = '<input type="checkbox"> snow';
      const cb = l.firstChild;
      cb.checked = snowOn();
      cb.onchange = () => {
        try { localStorage.setItem(SNOW, cb.checked ? '1' : '0'); } catch (e) {}
        cb.checked ? startSnow() : stopSnow();
      };
      f.prepend(l);
    }
    if (snowOn()) startSnow();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
