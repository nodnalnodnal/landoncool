// the cow cookie banner (first visit only) and the install prompt after it.
// the only real switch is session replays: turning them off stops the analytics
// tracker from recording you. visits still get counted
(() => {
  if (window.top !== window || window.__lcConsent) return;
  window.__lcConsent = 1;
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const set = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

  // which pages you opened and on how many days, for your part of /wrapped.
  // stays in your browser, nothing gets sent anywhere
  try {
    const w = JSON.parse(get('lcWrap') || '{}'), p = location.pathname.replace(/index\.html$/, ''), d = new Date().toISOString().slice(0, 10);
    w.first = w.first || Date.now(); w.p = w.p || {}; w.d = w.d || [];
    if (Object.keys(w.p).length < 400 || w.p[p]) w.p[p] = (w.p[p] || 0) + 1;
    if (!w.d.includes(d)) w.d = w.d.concat(d).slice(-400);
    set('lcWrap', JSON.stringify(w));
  } catch (e) {}

  const CSS = `
#lcCookie,#lcInstall{position:fixed;left:14px;bottom:14px;z-index:2147483000;width:min(360px,calc(100vw - 28px));background:#141211;color:#fff;border:2px solid #f5c542;
  font:13px/1.5 "Hack","JetBrains Mono",ui-monospace,Menlo,Consolas,monospace;padding:14px 16px;box-shadow:0 6px 24px rgba(0,0,0,.5);margin:0;text-align:left}
#lcCookie b,#lcInstall b{color:#f5c542;display:block;margin-bottom:4px;font-size:14px}
#lcCookie p,#lcInstall p{margin:0 0 10px;color:#cfc9bf}
#lcCookie .row,#lcInstall .row{display:flex;gap:8px;flex-wrap:wrap;position:relative}
#lcCookie button,#lcInstall button{font:inherit;cursor:pointer;border:2px solid #f5c542;background:#2a2622;color:#fff;padding:4px 10px;border-radius:0;transition:transform .15s}
#lcCookie button.go,#lcInstall button.go{background:#f5c542;color:#141211;font-weight:700}
#lcCookie button:hover,#lcInstall button:hover{border-color:#ffd97a}
#lcCookie label{display:flex;justify-content:space-between;gap:10px;padding:4px 0;border-bottom:1px dashed #3a352f;cursor:pointer}
#lcCookie label span{color:#9b958c;font-size:12px}
#lcCookie label input{accent-color:#f5c542}
#lcCookie .opts{margin:0 0 10px}
#lcCookie small{display:block;color:#9b958c;margin-top:8px}`;
  const style = document.createElement('style');
  style.textContent = CSS;

  function box(id, html) {
    const d = document.createElement('div');
    d.id = id;
    d.setAttribute('role', 'dialog');
    d.innerHTML = html;
    document.head.append(style);
    document.body.append(d);
    return d;
  }

  // ---------- install prompt ----------
  let deferred = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; maybeInstall(); });
  function maybeInstall() {
    if (!deferred || !get('lcCookie') || get('lcInstallSeen') || document.getElementById('lcCookie') || document.getElementById('lcInstall')) return;
    if (matchMedia('(display-mode: standalone)').matches) return;
    set('lcInstallSeen', '1');
    const d = box('lcInstall', `<b>install landon.cool?</b><p>it works offline and opens straight to the arcade. like an app but with more cows</p>
      <div class="row"><button class="go" data-a="yes">install</button><button data-a="no">nah</button></div>`);
    d.onclick = async e => {
      const a = e.target.dataset && e.target.dataset.a;
      if (!a) return;
      if (a === 'yes' && deferred) { deferred.prompt(); try { await deferred.userChoice; } catch (x) {} }
      deferred = null;
      d.remove();
    };
  }

  // ---------- cookie banner ----------
  function done(replays) {
    set('lcCookie', '1');
    set('lcReplay', replays ? 'on' : 'off');
    const d = document.getElementById('lcCookie');
    if (d) d.remove();
    setTimeout(maybeInstall, 1500);
  }

  function banner() {
    const d = box('lcCookie', `<b>this site uses cookies</b>
      <p>cow cookies. they're made of grass. also it records anonymous visits and replays so landon can see what gets clicked. anything you type is never recorded</p>
      <div class="opts" hidden>
        <label>essential moos <span>always on</span><input type="checkbox" checked disabled></label>
        <label>marketing cows <span>there are none</span><input type="checkbox" disabled></label>
        <label>functional grass <span>tastes fine</span><input type="checkbox" checked></label>
        <label>session replays <span>the real one</span><input type="checkbox" id="lcRep" checked></label>
      </div>
      <div class="row"><button class="go" data-a="all">accept all moos</button><button data-a="no">decline</button><button data-a="set">settings</button></div>
      <small>declining turns off replays. visits still get counted. change it later by clearing site data</small>`);
    const no = d.querySelector('[data-a="no"]');
    let dodges = 0;
    no.addEventListener('mouseenter', () => {
      if (dodges >= 3 || matchMedia('(pointer: coarse)').matches) return;
      dodges++;
      const x = (Math.random() * 140 - 40) | 0, y = (Math.random() * 12 - 6) | 0;
      no.style.transform = `translate(${x}px, ${y}px)`;
      if (dodges === 3) no.textContent = 'fine. decline';
    });
    d.onclick = e => {
      const a = e.target.dataset && e.target.dataset.a;
      if (a === 'all') done(true);
      else if (a === 'no') done(false);
      else if (a === 'set') {
        const o = d.querySelector('.opts');
        if (o.hidden) { o.hidden = false; e.target.textContent = 'save'; }
        else done(d.querySelector('#lcRep').checked);
      }
    };
  }

  const start = () => { if (!get('lcCookie')) banner(); else maybeInstall(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
