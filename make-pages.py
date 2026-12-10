# builds assets/pages.json (every page + its title) for the ctrl+k search and /random/
# run it after adding a page: python3 make-pages.py
import os, re, json, html

SKIP = ('v/', '.git', 'pygame', 'node_modules', 'sprites/', 'assets/', 'plain/')
out = []
for root, dirs, files in os.walk('.'):
    rel = os.path.relpath(root, '.').replace(os.sep, '/')
    rel = '' if rel == '.' else rel + '/'
    if rel.startswith(SKIP) or rel.count('/') > 2:
        dirs[:] = []
        continue
    for f in files:
        if not f.endswith(('.html', '.htm')) or f in ('404.html', '404-old.html', 'game.html'):
            continue
        if (f != 'index.html' and rel) or rel.endswith('admin/'):
            continue
        path = '/' + rel + ('' if f == 'index.html' else f)
        try:
            s = open(os.path.join(root, f), encoding='utf-8', errors='ignore').read(6000)
        except OSError:
            continue
        m = re.search(r'<title>(.*?)</title>', s, re.S | re.I)
        t = html.unescape(m.group(1).strip()) if m else path
        t = re.sub(r'\s*[|]\s.*$', '', t)
        t = re.sub(r'\s*-\s*landon\.cool\s*$', '', t)
        t = re.sub(r'\s*-\s*topvaz$|\s+by bkcore$', '', t, flags=re.I)
        t = re.sub(r'^html5\s+', '', t.strip(' |'), flags=re.I).lower()
        if not t or t.startswith('/'):
            t = path.strip('/').split('/')[-1] or 'home'
        out.append({'p': path, 't': t})
out.sort(key=lambda x: x['p'])
json.dump(out, open('assets/pages.json', 'w'), separators=(',', ':'))
print(len(out), 'pages')
