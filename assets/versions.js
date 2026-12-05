// past versions of the site. every commit in the repo is a version, and
// /sw-versions.js serves any of them at /v/<commit>/ straight from github
(() => {
  const REPO = 'nodnalnodnal/landoncool';
  const KEY = 'lcVersions2';

  // "merge pull request #10 from x/y" is useless, the real title is on the next line
  function title(msg) {
    const lines = msg.split('\n').map(s => s.trim()).filter(Boolean);
    if (/^merge pull request/i.test(lines[0]) && lines[1]) return lines[1];
    if (/^merge branch/i.test(lines[0])) return 'merged ' + (lines[0].match(/'([^']+)'/) || [, 'a branch'])[1];
    return lines[0] || 'no message';
  }

  async function list() {
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (cached && Date.now() - cached.at < 15 * 60e3) return cached.list;
    try {
      const out = [];
      for (let page = 1; page <= 10; page++) {
        const r = await fetch(`https://api.github.com/repos/${REPO}/commits?per_page=100&page=${page}`);
        if (!r.ok) throw new Error('github said ' + r.status);
        const j = await r.json();
        for (const c of j) {
          // a merge that changed nothing is the same site as the commit below it, skip the repeat
          const prev = out[out.length - 1];
          if (prev && prev.tree === c.commit.tree.sha) continue;
          out.push({ sha: c.sha, tree: c.commit.tree.sha, date: c.commit.committer.date, msg: title(c.commit.message) });
        }
        if (j.length < 100) break;
      }
      try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), list: out })); } catch (e) {}
      return out;
    } catch (e) {
      // rate limited (github allows 60 an hour per network) or offline. old list beats no list
      if (cached) return cached.list;
      const r = await fetch('/versions.json');
      if (r.ok) return r.json();
      throw e;
    }
  }

  // the worker has to be running before we go to /v/..., or github pages just 404s
  async function ready() {
    if (!('serviceWorker' in navigator)) throw new Error('your browser cant do service workers, so old versions wont load');
    const reg = await navigator.serviceWorker.register('/sw-versions.js', { scope: '/v/' });
    const w = reg.active || reg.waiting || reg.installing;
    if (w && w.state !== 'activated') await new Promise(res => { w.addEventListener('statechange', () => w.state === 'activated' && res()); setTimeout(res, 4000); });
    return reg;
  }

  async function open(sha, path = '') {
    await ready();
    location.href = `/v/${sha}/${path}`;
  }

  const fmt = d => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toLowerCase();
  const fmtLong = d => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).toLowerCase();

  // any link like <a href="/v/abc123/"> goes through open() so the worker is ready first
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href^="/v/"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
    const m = a.getAttribute('href').match(/^\/v\/([0-9a-f]{7,40})\/?(.*)$/);
    if (!m) return;
    e.preventDefault();
    open(m[1], m[2]).catch(err => alert(err.message));
  });

  window.LCV = { list, ready, open, fmt, fmtLong, REPO };
})();
