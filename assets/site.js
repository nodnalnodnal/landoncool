// shared bits for the plain pages: theme switch, # links on headings, page weight
(() => {
  const KEY = 'lcTheme', THEMES = ['auto', 'dark', 'light', 'terminal', 'gameboy', 'cga'];
  const get = () => { try { return localStorage.getItem(KEY) || 'auto'; } catch (e) { return 'auto'; } };
  function apply(t) {
    document.documentElement.dataset.theme = t;
    if (t === 'terminal' && !document.getElementById('vtfont')) {
      const l = document.createElement('link');
      l.id = 'vtfont'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=VT323&display=swap';
      document.head.appendChild(l);
    }
    const b = document.getElementById('themeBtn');
    if (b) b.textContent = t;
  }
  apply(get());
  // holiday decorations (the file checks the date itself)
  { const m = new Date().getMonth(), d = new Date().getDate();
    if (m === 11 || (m === 0 && d <= 7) || /[?&]xmas\b/.test(location.search)) { const x = document.createElement('script'); x.src = '/assets/xmas.js'; x.defer = true; document.head.appendChild(x); } }
  window.LCTheme = {
    cycle() { const t = THEMES[(THEMES.indexOf(get()) + 1) % THEMES.length]; try { localStorage.setItem(KEY, t); } catch (e) {} apply(t); },
  };

  document.addEventListener('DOMContentLoaded', () => {
    apply(get());
    const b = document.getElementById('themeBtn');
    if (b) b.onclick = () => LCTheme.cycle();
    // every h2 with an id gets a # you can click to link straight to it
    document.querySelectorAll('main h2[id]').forEach(h => {
      const a = document.createElement('a');
      a.href = '#' + h.id; a.className = 'anchor'; a.textContent = '#'; a.setAttribute('aria-label', 'link to ' + h.textContent);
      h.prepend(a);
    });
  });

  // works offline: sw.js saves the whole site the first time you visit
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    addEventListener('load', () => navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {}));
  }
  function offlineNote() {
    let n = document.getElementById('offlineNote');
    if (navigator.onLine) { if (n) n.remove(); return; }
    const main = document.querySelector('main');
    if (n || !main) return;
    n = document.createElement('p');
    n.id = 'offlineNote'; n.className = 'small';
    n.textContent = 'youre offline. this is the saved copy and anything that needs the server wont work till youre back';
    main.prepend(n);
  }
  addEventListener('online', offlineNote); addEventListener('offline', offlineNote);
  document.addEventListener('DOMContentLoaded', offlineNote);

  // search, keyboard shortcuts and the updated line
  addEventListener('load', () => { const k = document.createElement('script'); k.src = '/assets/keys.js'; document.body.appendChild(k); });

  // how heavy this page was to load
  addEventListener('load', () => setTimeout(() => {
    const el = document.getElementById('weight');
    if (!el || !performance.getEntriesByType) return;
    const all = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
    const bytes = all.reduce((a, e) => a + (e.transferSize || e.encodedBodySize || 0), 0);
    const js = all.filter(e => /\.js(\?|$)/.test(e.name)).reduce((a, e) => a + (e.encodedBodySize || 0), 0);
    if (bytes) el.textContent = `this page weighed ${(bytes / 1024).toFixed(1)} kb (${(js / 1024).toFixed(1)} kb of that is js) and has zero trackers`;
  }, 300));
})();
