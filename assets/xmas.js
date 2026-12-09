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
  let cv, cx, flakes = [], raf = 0;
  function light() {
    const t = root.dataset.theme;
    return t === 'light' || (t === 'auto' && matchMedia('(prefers-color-scheme: light)').matches);
  }
  function size() { cv.width = innerWidth * devicePixelRatio; cv.height = innerHeight * devicePixelRatio; }
  function flake(top) {
    return { x: Math.random() * innerWidth, y: top ? Math.random() * innerHeight : -8, r: .8 + Math.random() * 2.2, s: .3 + Math.random() * .9, w: Math.random() * 6.28, o: .35 + Math.random() * .6 };
  }
  function tick() {
    const p = devicePixelRatio;
    cx.setTransform(p, 0, 0, p, 0, 0);
    cx.clearRect(0, 0, innerWidth, innerHeight);
    cx.fillStyle = root.dataset.theme === 'terminal' ? '#c6ffc6' : light() ? '#9fb2c8' : '#fff';
    for (const f of flakes) {
      f.y += f.s; f.w += .01 + f.s * .01; f.x += Math.sin(f.w) * .35;
      if (f.y > innerHeight + 8) Object.assign(f, flake(false));
      cx.globalAlpha = f.o;
      cx.beginPath(); cx.arc(f.x, f.y, f.r, 0, 6.29); cx.fill();
    }
    raf = requestAnimationFrame(tick);
  }
  function startSnow() {
    if (cv) return;
    cv = document.createElement('canvas'); cv.id = 'xsnow'; cv.setAttribute('aria-hidden', 'true');
    document.body.appendChild(cv); cx = cv.getContext('2d'); size();
    const n = Math.round(Math.min(110, innerWidth * innerHeight / 12000));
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
  const TREE = `<svg viewBox="0 0 80 112" aria-hidden="true">
<polygon class="star" fill="#f5c542" points="40,1 42.4,6.8 48.6,7 43.8,10.8 45.5,16.8 40,13.4 34.5,16.8 36.2,10.8 31.4,7 37.6,6.8"/>
<polygon fill="#1f6b35" points="40,12 57,38 23,38"/>
<polygon fill="#1a5c2d" points="40,26 64,60 16,60"/>
<polygon fill="#164f27" points="40,44 72,86 8,86"/>
<path d="M28 34 Q40 40 53 33 M21 56 Q40 64 60 54 M14 81 Q40 90 67 79" stroke="#f5c542" stroke-width="1.6" fill="none" opacity=".75"/>
<rect x="34" y="86" width="12" height="11" fill="#6b4226"/>
<rect x="8" y="95" width="18" height="15" fill="#c0392b"/><rect x="15.5" y="95" width="3" height="15" fill="#f5c542"/>
<rect x="52" y="98" width="20" height="12" fill="#2e6fbd"/><rect x="60.5" y="98" width="3" height="12" fill="#fff"/>
<rect x="30" y="100" width="16" height="10" fill="#f5c542"/><rect x="36.5" y="100" width="3" height="10" fill="#c0392b"/>
<circle class="l" cx="35" cy="29" r="2.4" fill="#ff5b5b"/><circle class="l" cx="46" cy="33" r="2.4" fill="#5bc0ff"/>
<circle class="l" cx="27" cy="52" r="2.6" fill="#f5c542"/><circle class="l" cx="41" cy="58" r="2.6" fill="#ff5b5b"/>
<circle class="l" cx="55" cy="51" r="2.6" fill="#7dff7d"/><circle class="l" cx="20" cy="78" r="2.8" fill="#5bc0ff"/>
<circle class="l" cx="34" cy="84" r="2.8" fill="#f5c542"/><circle class="l" cx="49" cy="84" r="2.8" fill="#ff8af0"/>
<circle class="l" cx="62" cy="77" r="2.8" fill="#ff5b5b"/><circle class="l" cx="40" cy="70" r="2.4" fill="#7dff7d"/>
</svg>`;

  // ---------- lights over the header ----------
  function lights(h) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'xlights'); svg.setAttribute('aria-hidden', 'true');
    h.prepend(svg);
    const cols = ['#ff5b5b', '#7dff7d', '#f5c542', '#5bc0ff', '#ff8af0'];
    const draw = () => {
      const w = svg.getBoundingClientRect().width || 300, gap = 34, n = Math.max(4, Math.floor(w / gap));
      svg.setAttribute('viewBox', `0 0 ${w} 26`);
      let path = 'M0 4', bulbs = '';
      for (let i = 0; i < n; i++) {
        const x0 = i * w / n, x1 = (i + 1) * w / n, mx = (x0 + x1) / 2;
        path += ` Q${mx} 18 ${x1} 4`;
        bulbs += `<g class="b"><rect x="${mx - 2.5}" y="9" width="5" height="3" fill="#555"/><ellipse cx="${mx}" cy="16" rx="3.6" ry="5" fill="${cols[i % cols.length]}"/></g>`;
      }
      svg.innerHTML = `<path d="${path}"/>` + bulbs;
    };
    svg.style.width = '100%'; svg.style.height = '26px';
    let last = 0;
    new ResizeObserver(() => { const w = Math.round(svg.getBoundingClientRect().width); if (w && w !== last) { last = w; draw(); } }).observe(svg);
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
    const label = () => { b.title = snowOn() ? 'click to stop the snow' : 'click to make it snow'; b.setAttribute('aria-label', b.title); };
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
