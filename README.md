# landon-analytics

self hosted analytics for landon.cool. one container, node + express + sqlite, nothing leaves your server

- page views, referrers, utm, device, browser, os, screen size, country (local geoip db, ip is never stored)
- full session replays with rrweb. every input is masked
- live view, top pages/referrers/countries/devices over any date range
- click heatmap on top of the real page
- skips anyone with do not track on, skips bots
- deletes everything older than 30 days (RETENTION_DAYS)

## deploy

copy the folder to the server, then

```
cd ~/landon-analytics
cp .env.example .env
nano .env
docker compose up -d --build
docker compose logs -f
```

open `http://SERVER_IP:3300` and log in with DASH_USER / DASH_PASS

### adding it to your existing compose file instead

put the folder next to your other compose file and add this service

```yaml
  analytics:
    build: ./landon-analytics
    container_name: landon-analytics
    restart: unless-stopped
    env_file: ./landon-analytics/.env
    ports:
      - "3300:3300"
    volumes:
      - ./landon-analytics/data:/data
```

```
docker compose up -d --build analytics
```

## exposing it

the tracker runs in visitors browsers so the ingest has to be reachable over https. any of these work

cloudflare tunnel (no port forwarding)

```
cloudflared tunnel --url http://localhost:3300
```

or a reverse proxy you already run (caddy, nginx, traefik) pointing `stats.yourdomain` at `localhost:3300`

then set `PUBLIC_URL` in .env to that https url and restart

```
docker compose up -d
```

## the script tag

paste this in the `<head>` of every page

```html
<script defer src="https://stats.yourdomain/t.js"></script>
```

swap `stats.yourdomain` for whatever PUBLIC_URL is

## .env

| var | what |
| --- | --- |
| DASH_USER / DASH_PASS | dashboard login |
| PUBLIC_URL | https url the tracker sends data to |
| SITE_URL | the site the heatmap loads in an iframe |
| ALLOWED_ORIGINS | comma list of sites allowed to send data. add mirrors here |
| RETENTION_DAYS | how long to keep data, default 30 |
| RATE_LIMIT | max ingest requests per ip per minute |
| TRUST_PROXY | true when behind cloudflare tunnel or a reverse proxy so the real ip is used for the country |
| TZ | timezone for the daily chart |

## useful

```
docker compose logs -f analytics
docker compose restart analytics
sqlite3 data/analytics.db "select count(*) from views"
cp data/analytics.db ~/analytics-backup.db
```

the database is `data/analytics.db`. delete it to wipe everything
