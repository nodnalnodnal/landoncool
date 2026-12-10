# ridgesmp.net plan

ridgesmp shut down, so the domain becomes the home for all of landons minecraft servers:
whos on, leaderboards, player pages, history and the old ridgesmp story.

runs as one small node container (`ridgesmp-web`, no npm packages) next to the servers.
caddy sends ridgesmp.net to it. source is on the `ridgesmp-src` branch of the landoncool repo,
deployed at /srv/server/ridgesmp.

## phase 1: the site (done, about 2h)

- [x] server list ping for ridgesmp (test server), creative and chaoscraft every minute
- [x] home page with status, motd in real colors, join ip with copy button, whos online, 24h chart
- [x] leaderboards from the world stats files: play time, deaths, kills, mined, placed, distance, elytra, jumps, damage, fish, trades, advancements, chests
- [x] all time / this week / this month boards (daily snapshots, so week and month fill in over time)
- [x] player pages with skin, stats per server, top mined, killed and killed by
- [x] join and leave tracking, recent activity feed, sessions, hour of the week heatmap per player
- [x] server pages with 24h, 7d and 30d charts, uptime, peaks, top 3s, recent sessions
- [x] ridgesmp archive page: what it was, timeline, rules, plugins, staff
- [x] live 88x31 and 80x15 status buttons (svg) and a public json api with cors
- [x] caddy: ridgesmp.net, www.ridgesmp.net and ridge.coolshome.duckdns.org (preview) go to the container

## needs landon (10 min)

- [ ] namecheap dns for ridgesmp.net. right now it points at 98.7.18.157, the old home ip
  - A record `@` to 72.225.128.253
  - CNAME `www` to `ridgesmp.net`
  - caddy grabs the certs by itself once dns updates
- [ ] check that 28282 (creative) is port forwarded on the orbi, or change the join ip in servers.json
- [ ] ok the 3d map (phase 2). claude tried to download bluemap and got stopped because it runs new software on the server

## phase 2: 3d web map (about 1h)

- bluemap cli in its own container (eclipse-temurin + bluemap-cli.jar), reads the worlds read only
- render the ridgesmp overworld and nether first, then creative and chaoscraft
- run with `-u` so it rerenders changed chunks, cap it at 2 cpus with low priority so the servers dont lag
- node app proxies /map/ to bluemap:8100 so caddy doesnt need changes
- add a map link on each server page

## phase 3: one ip for everything (about 1h)

- velocity proxy on 25565, survival, creative and chaoscraft behind it
- forced hosts: survival.ridgesmp.net, creative.ridgesmp.net, chaos.ridgesmp.net
- /server command to hop between them
- needs a restart of each server to turn on velocity forwarding, so do it when nobody is on

## phase 4: discord and people stuff (about 1h)

- discord webhook: server up and down, someone joined after a long time, weekly top 3
- hook it into the personal ai bot so it can answer "whos on"
- whitelist request form that posts to discord, landon approves with a reaction
- player profile bios and a "first joined" date from the stats file creation time

## phase 5: polish (about 1h)

- server side rendered titles and og images for player pages so links look good in discord
- gif version of the live buttons for sites that block svg
- add ridgesmp.net to the landon.cool webring and sites list
- uptime alerts when a server is down for 5 minutes
- backups page that lists the nightly world backups with download links (admin only)
