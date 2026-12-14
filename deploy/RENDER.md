# Deploying AnimeVerse on Render

This is the **chosen way to go live** (decision 2026-12-14). The AWS / Docker-on-one-server route in [`DEPLOY.md`](DEPLOY.md) is kept for later.

Everything runs on Render, described by [`render.yaml`](../render.yaml) at the repo root:

```
Browser ──▶ animeverse (Render Static Site: the React build)
              │  /api/*  is forwarded by Render
              ▼
            animeverse-api (Render Web Service, Docker, Spring Boot) ──▶ animeverse-db (Render PostgreSQL)
                  │  sync every 3 hours
                  ▼
               AniList API
```

The browser only ever talks to one address (the static site), so there is **no CORS** and the frontend needs no API-address setting.

## What I could and could not test

| Part | Status |
|---|---|
| Backend image starts with Render-style settings (`PORT`, `DB_HOST`, …) and a 512 MB memory limit, and the first sync fills an empty database | **Tested locally** (see `architecture/data-flow.md` section 16) |
| The `render.yaml` file itself, Render's plan names and prices, and the static site's `/api/*` forwarding | **Not tested**: only Render can run them. If Render rejects a line, send me the message and I'll fix it |

## Steps (you)

### 1. Create everything from the blueprint

1. In the Render dashboard: **New + → Blueprint**, connect your GitHub account and pick `abdulrahman1121/AnimeVerse` (branch `main`).
2. Render lists three resources (`animeverse-db`, `animeverse-api`, `animeverse`) and their monthly cost. Read the total, then **Apply**.
3. The database and API build first (the API's first Docker build takes a few minutes). The static site may fail its first deploy or show errors on `/api`: that is expected until step 2.

### 2. Point the static site at the API's real address

1. Open the **animeverse-api** service. Its address is shown under the name, for example `https://animeverse-api.onrender.com`. Render adds a suffix if the name was taken.
2. If it differs from `https://animeverse-api.onrender.com`, edit `destination:` of the `/api/*` rule in `render.yaml` (one line) and push to `main` (or edit it under the static site's **Redirects/Rewrites** settings). The static site redeploys by itself.

### 3. Check it

1. Open `https://animeverse-api.onrender.com/api/meta`. You should see JSON with `animeCount`. At first `lastSyncedAt` is `null` and the count is 0 while the first AniList sync runs (a few minutes).
2. Open the static site's address (for example `https://animeverse.onrender.com`). The home page fills with shows once the sync is done. The footer says how fresh the data is.
3. Open a deep link such as `/browse` directly and refresh it: it must still load.

## Day to day

| Task | How |
|---|---|
| Deploy a change | Merge a PR into `main`. Both services redeploy by themselves (`autoDeployTrigger: commit`) |
| Logs | Render dashboard → the service → **Logs** |
| Is the sync working? | `/api/meta`: `lastSyncedAt` should be less than about 4 hours old |
| Roll back | Dashboard → the service → **Events** → roll back to an earlier deploy |
| Sync off (emergency) | Set `ANIMEVERSE_SYNC_ENABLED=false` on the API service. The site keeps serving what is stored |

## What can go wrong

| Problem | What you see | What to do |
|---|---|---|
| API still starting or redeploying | Pages show "The service is temporarily unavailable" with Try again | Wait; it recovers on its own |
| Wrong API address in the rewrite | Pages show an error on every block, but the page itself loads | Fix the `destination` host (step 2) |
| API runs out of memory | Render restarts it; logs show `OutOfMemoryError` | Use a bigger plan for `animeverse-api` |
| AniList is down | `lastSyncedAt` stops moving; the site keeps serving stored data | Nothing; the sync retries every 3 hours |
| Free instance chosen by mistake | The API sleeps and the sync stops | Use a paid plan for the API (as in the blueprint) |

## Backups

V1 data is rebuilt from AniList, so a backup is optional. Render's paid Postgres plans include backups you can turn on in the database's settings; check what your plan offers.

## Later

- A custom domain: add it in the static site's settings and create the DNS records Render shows. Nothing in the code changes.
- Before V2 (accounts), check the database plan's backup and size limits.
