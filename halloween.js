// halloween mode for landon.cool
// only runs on oct 31 (visitor's local time). add ?spooky to any url to force it on for testing.
(() => {
  const forced = new URLSearchParams(location.search).has('spooky');
  const now = new Date();
  if (!forced && !(now.getMonth() === 9 && now.getDate() === 31)) return;

  const IDLE_MS = 10000;
  const R_IN = 90, R_OUT = 150;
  let x = innerWidth / 2, y = innerHeight / 2;
  let idleTimer, flickerTimer, crawling = false, dark, spider, style;

  const css = `
    #hw-dark{position:fixed;inset:0;z-index:2147483647;pointer-events:none;
      background:radial-gradient(circle ${R_OUT}px at var(--x) var(--y),rgba(0,0,0,0) ${R_IN}px,rgba(0,0,0,.97) ${R_OUT}px)}
    #hw-dark.off{background:rgba(0,0,0,.985)}
    #hw-spider{position:fixed;left:0;top:0;width:70px;height:70px;margin:-35px 0 0 -35px;
      z-index:2147483646;pointer-events:none;will-change:transform}
    #hw-spider .l1{animation:hw-leg .16s ease-in-out infinite alternate;transform-origin:35px 36px}
    #hw-spider .l2{animation:hw-leg .16s ease-in-out infinite alternate-reverse;transform-origin:35px 36px}
    #hw-spider.still .l1,#hw-spider.still .l2{animation-play-state:paused}
    @keyframes hw-leg{from{transform:rotate(-7deg)}to{transform:rotate(7deg)}}
    html.hw-on,html.hw-on *{cursor:none!important}
  `;

  const spiderSvg = `
    <svg viewBox="0 0 70 70" width="70" height="70">
      <g stroke="#141414" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <g class="l1">
          <path d="M31 29 L19 19 L13 5"/><path d="M39 34 L53 30 L64 20"/>
          <path d="M31 38 L17 42 L8 52"/><path d="M39 43 L49 53 L53 66"/>
        </g>
        <g class="l2">
          <path d="M39 29 L51 19 L57 5"/><path d="M31 34 L17 30 L6 20"/>
          <path d="M39 38 L53 42 L62 52"/><path d="M31 43 L21 53 L17 66"/>
        </g>
      </g>
      <ellipse cx="35" cy="28" rx="6" ry="7" fill="#0d0d0d"/>
      <ellipse cx="35" cy="45" rx="9" ry="12" fill="#0d0d0d"/>
      <circle cx="32.6" cy="24.5" r="1.3" fill="#d10000"/>
      <circle cx="37.4" cy="24.5" r="1.3" fill="#d10000"/>
    </svg>`;

  function setBeam() {
    dark.style.setProperty('--x', x + 'px');
    dark.style.setProperty('--y', y + 'px');
  }

  function flicker() {
    const seq = [70, 90, 60, 140];
    let t = 0;
    seq.forEach((ms, i) => {
      t += ms;
      setTimeout(() => dark && dark.classList.toggle('off', i % 2 === 0), t);
    });
    setTimeout(() => dark && dark.classList.remove('off'), t + 50);
  }

  function scheduleFlicker() {
    flickerTimer = setTimeout(() => { flicker(); scheduleFlicker(); }, 15000 + Math.random() * 25000);
  }

  function crawl() {
    if (crawling || !spider) return;
    crawling = true;
    const a = Math.random() * Math.PI * 2;
    const D = Math.hypot(innerWidth, innerHeight);
    const sx = x - Math.cos(a) * D, sy = y - Math.sin(a) * D;
    const ex = x + Math.cos(a) * D, ey = y + Math.sin(a) * D;
    const r = (a * 180) / Math.PI + 90;
    const tf = (px, py) => `translate(${px}px,${py}px) rotate(${r}deg)`;
    const dur = 9000;

    spider.style.display = 'block';
    spider.classList.remove('still');
    // crawl in, freeze under the cursor, then bolt
    setTimeout(() => spider.classList.add('still'), dur * 0.45);
    setTimeout(() => { spider.classList.remove('still'); flicker(); }, dur * 0.65);

    const anim = spider.animate(
      [
        { transform: tf(sx, sy), offset: 0 },
        { transform: tf(x, y), offset: 0.45 },
        { transform: tf(x, y), offset: 0.65 },
        { transform: tf(ex, ey), offset: 1 }
      ],
      { duration: dur, easing: 'linear', fill: 'forwards' }
    );
    anim.onfinish = () => {
      spider.style.display = 'none';
      crawling = false;
      resetIdle();
    };
  }

  function resetIdle() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(crawl, IDLE_MS);
  }

  function onMove(e) {
    x = e.clientX; y = e.clientY;
    setBeam();
    resetIdle();
  }

  function teardown() {
    clearTimeout(idleTimer);
    clearTimeout(flickerTimer);
    removeEventListener('pointermove', onMove);
    removeEventListener('keydown', resetIdle);
    removeEventListener('scroll', resetIdle);
    document.documentElement.classList.remove('hw-on');
    [dark, spider, style].forEach(el => el && el.remove());
    dark = spider = style = null;
  }

  function mount() {
    style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    spider = document.createElement('div');
    spider.id = 'hw-spider';
    spider.style.display = 'none';
    spider.innerHTML = spiderSvg;
    document.body.appendChild(spider);

    dark = document.createElement('div');
    dark.id = 'hw-dark';
    document.body.appendChild(dark);

    document.documentElement.classList.add('hw-on');
    setBeam();

    addEventListener('pointermove', onMove, { passive: true });
    addEventListener('keydown', resetIdle);
    addEventListener('scroll', resetIdle, { passive: true });
    addEventListener('resize', () => setBeam());

    resetIdle();
    scheduleFlicker();

    if (!forced) {
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      setTimeout(teardown, midnight - Date.now());
    }
  }

  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount);
})();
