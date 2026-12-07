# rebuilds feed.xml from posts.json. run it after adding a post: python3 blog/make-feed.py
import json, os, html
from datetime import datetime
here = os.path.dirname(os.path.abspath(__file__))
posts = sorted(json.load(open(os.path.join(here, 'posts.json'))), key=lambda p: p['date'], reverse=True)
rfc = lambda d: datetime.fromisoformat(d).strftime('%a, %d %b %Y %H:%M:%S %z')
items = ''.join(f'''
    <item>
      <title>{html.escape(p["title"])}</title>
      <link>https://landon.cool/blog/?p={p["slug"]}</link>
      <guid>https://landon.cool/blog/?p={p["slug"]}</guid>
      <description>{html.escape(p.get("description", ""))}</description>
      <pubDate>{rfc(p["date"])}</pubDate>
{"".join(f"      <category>{html.escape(t)}</category>{chr(10)}" for t in p.get("tags", []))}    </item>''' for p in posts)
open(os.path.join(here, 'feed.xml'), 'w').write(f'''<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0">
  <channel>
    <title>landon's blog</title>
    <link>https://landon.cool/blog/</link>
    <description>stuff i built and how</description>
    <language>en</language>{items}
  </channel>
</rss>
''')
print('wrote feed.xml with', len(posts), 'posts')
