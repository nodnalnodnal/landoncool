(() => {
  if (navigator.doNotTrack === '1' || window.doNotTrack === '1' || navigator.msDoNotTrack === '1') return;
  if (window.top !== window || window.__lcStats) return;
  window.__lcStats = 1;
  const API = '__API__';
  const KEY = 'lcStatsSession';
  let sid;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    sid = s && Date.now() - s.t < 30 * 60e3 ? s.id : null;
  } catch (e) {}
  if (!sid) sid = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => (b % 36).toString(36)).join('');
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ id: sid, t: Date.now() })); } catch (e) {} };
  keep();

  let queue = [];
  const send = (body, beacon) => {
    if (beacon && body.length < 60000 && navigator.sendBeacon) {
      if (navigator.sendBeacon(API + '/i', new Blob([body], { type: 'text/plain' }))) return;
    }
    fetch(API + '/i', { method: 'POST', body, keepalive: body.length < 60000, headers: { 'content-type': 'text/plain' } }).catch(() => {});
  };
  const flush = beacon => {
    if (!queue.length) return;
    const e = queue;
    queue = [];
    send(JSON.stringify({ s: sid, e }), beacon);
    keep();
  };
  const push = (e, now) => {
    queue.push(e);
    if (now || queue.length >= 50) flush();
  };

  const path = location.pathname;
  const q = new URLSearchParams(location.search);
  let ref = null;
  try { const r = document.referrer && new URL(document.referrer); if (r && r.host !== location.host) ref = r.host.replace(/^www\./, ''); } catch (e) {}
  push({ k: 'pv', p: path, t: document.title, ref, us: q.get('utm_source'), um: q.get('utm_medium'), uc: q.get('utm_campaign'), sc: screen.width + 'x' + screen.height }, true);

  addEventListener('click', e => {
    push({ k: 'c', p: path, x: e.pageX, y: e.pageY, vw: innerWidth, dh: document.documentElement.scrollHeight });
  }, true);

  setInterval(() => flush(), 5000);
  setInterval(() => { if (!document.hidden) push({ k: 'h' }, true); }, 15000);
  addEventListener('pagehide', () => flush(true));
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(true); });

  let noReplay = false;
  try { noReplay = localStorage.getItem('lcReplay') === 'off'; } catch (e) {}
  if (noReplay) return;
  const s = document.createElement('script');
  s.src = API + '/r.js';
  s.async = true;
  s.onload = () => {
    const rec = window.rrwebRecord && (window.rrwebRecord.record || window.rrwebRecord);
    if (typeof rec !== 'function') return;
    rec({
      emit: ev => push({ k: 'r', v: ev }, ev.type === 2),
      maskAllInputs: true,
      sampling: { mousemove: 50, scroll: 150, input: 'last' },
      slimDOMOptions: 'all',
    });
  };
  document.head.appendChild(s);
})();
