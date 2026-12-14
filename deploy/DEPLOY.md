# Deploying AnimeVerse on AWS (for later)

> **Not the current plan.** V1 goes live on Render first: see [`RENDER.md`](RENDER.md). This page is the tested Docker-on-one-AWS-server alternative.

This puts the whole site on **one small AWS server** (an Amazon Lightsail instance) using Docker. You do the AWS steps (account, billing, server); everything else is already in the repo.

## What runs where

```
Internet ──80/443──▶ [ web: Caddy ] ──/api/*──▶ [ backend: Spring Boot ] ──▶ [ postgres ]
                      serves the React app       syncs AniList every 3 h      data on a Docker volume
                      gets HTTPS certificates    (private network only)       (private network only)
```

- Only `web` is reachable from the internet. The backend and the database have **no published ports**.
- The site has no user data in V1: everything in the database is copied from AniList by the sync job. If the database were lost, the app would refill it on the next start. That is why V1 uses a Postgres container instead of a managed database (RDS). When V2 adds accounts, move to RDS before launching it.

## Cost (check the current AWS pricing page; I could not verify prices from here)

One Lightsail instance with **2 GB of memory** is the smallest comfortable size (the Java app and Postgres together need about 1.2 GB). That is on the order of ten US dollars a month, and a static IP is free while attached to an instance.

## Steps

### 1. AWS account (you)

1. Create or sign in to your AWS account.
2. **Set a billing alarm first**: Billing → Budgets → create a budget for (for example) 20 USD/month with an email alert.
3. Turn on multi-factor authentication for the root user, and use a normal IAM user for daily work.

### 2. Create the server (you)

1. Lightsail → Create instance → Linux/Unix → **Ubuntu 24.04 LTS**, plan with **2 GB RAM**.
2. Networking tab → **attach a static IP** (so the address survives restarts).
3. Firewall: allow HTTP (80) and HTTPS (443) from anywhere. Limit SSH (22) to your own IP address.

### 3. Install Docker on the server

SSH in (Lightsail has a browser SSH button) and follow Docker's official guide for Ubuntu: <https://docs.docker.com/engine/install/ubuntu/> (the "apt repository" method). Then check it:

```bash
docker --version
docker compose version
```

### 4. Get the code and configure

```bash
git clone https://github.com/abdulrahman1121/AnimeVerse.git
cd AnimeVerse
cp deploy/.env.example deploy/.env
nano deploy/.env        # set POSTGRES_PASSWORD (openssl rand -base64 24 makes a good one)
```

`deploy/.env` is ignored by git. Never commit it.

### 5. Start it

```bash
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env up -d --build
```

The first build takes several minutes. Afterwards:

```bash
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env ps      # all three "running", backend "healthy"
curl -s localhost/api/meta                                                       # {"lastSyncedAt": ..., "animeCount": ...}
```

The backend starts its first AniList sync immediately. The site is reachable at once, but cards appear after the sync finishes (a few minutes). The footer shows "waiting for the first update" until then.

Open `http://<your static IP>` in a browser.

### 6. Use your own domain with HTTPS (optional)

1. Buy or pick a domain, and add an **A record** pointing it at the static IP.
2. In `deploy/.env` set `SITE_ADDRESS=your.domain.example`.
3. Run the `up -d` command from step 5 again. Caddy obtains and renews a free certificate by itself (ports 80 and 443 must be open).

## Day-to-day

| Task | Command (run in the repo folder on the server) |
|---|---|
| Deploy a new version | `git pull`, then the `up -d --build` command from step 5 |
| Logs | `docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env logs -f backend` |
| Restart one part | `... restart backend` |
| Stop everything (data is kept) | `... down` |
| Roll back | `git checkout <previous commit>`, then `up -d --build` |
| Is the sync working? | `curl -s localhost/api/meta`: `lastSyncedAt` should be less than about 4 hours old |

## What can go wrong

| Problem | What you see | What to do |
|---|---|---|
| AniList is down or slow | `lastSyncedAt` stops moving; the site keeps serving stored data | Nothing: the sync retries every 3 hours |
| Backend crashes | Pages show "The service is temporarily unavailable"; Docker restarts it (`restart: unless-stopped`) | Look at the backend logs |
| Database down | API answers 503, pages show the same message | `ps` and the postgres logs |
| Server out of memory | Containers restart repeatedly | Use a bigger Lightsail plan |
| Disk fills | Postgres stops | `docker system prune` removes old images; resize the disk if needed |

## Backups

V1 data is rebuilt from AniList, so a backup is optional. If you want one anyway (for example before V2):

```bash
docker compose -f deploy/docker-compose.prod.yml --env-file deploy/.env exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB"' | gzip > animeverse-$(date +%F).sql.gz
```

Also turn on Lightsail's automatic **snapshots** for the instance.

## Later (not needed for V1)

- Move the database to **RDS** and set `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` on the backend to point at it (the backend already reads those standard variables).
- Put **CloudFront** in front (it can route `/api/*` to this server) for a global cache.
- Run the containers on ECS Fargate for no-server management.
