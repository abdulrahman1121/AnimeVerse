# Architecture changes

Dated log of changes that affect the architecture or data flow. Newest first. Each entry says what changed, why, and where the decision is written down.

Decisions are recorded in [`../LOG.md`](../LOG.md) under "Decisions & Open Questions" (look for the date). The handoff file `CLAUDE.md` has a Decisions Log too, but it is gitignored and lives only on the developer's machine, so it is not linked here.

Dates are when the decision was recorded or the work was done. PR numbers are on GitHub: `abdulrahman1121/AnimeVerse`.

---

## 2026-12-14: hosting moved to Render (branch `feat/render-deploy`)

- **Changed:** V1 will be hosted on Render instead of AWS: a managed PostgreSQL, the Spring Boot backend as a Docker web service, and the React build as a Static Site that forwards `/api/*` to the backend. Added `render.yaml` (a blueprint describing all three) and `deploy/RENDER.md`. The backend now takes its HTTP port from `PORT` and its database host and port from `DB_HOST` / `DB_PORT` (defaults unchanged: 8080, localhost:5432). The Docker-on-one-server stack from the previous entry is kept for later.
- **Why:** the owner already has a paid Render account and wants AWS deferred. A Static Site on Render (rather than GitHub Pages) keeps the browser on one address, so there is still no CORS and no API-address build setting.
- **Status:** the backend part is **proven locally** with Render-style settings and a 512 MB limit (data-flow section 16). The blueprint and the static site's `/api` forwarding are **not yet tested** (only Render can run them). Nothing is deployed yet.
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-12-14 Render entries.

## 2026-12-14: production packaging and CI (branch `feat/deploy`)

- **Changed:** the app can now be packaged and run as three containers: `web` (Caddy serving the built React app and forwarding `/api/*`), `backend` (Spring Boot, non-root) and `postgres`. `deploy/docker-compose.prod.yml` wires them on a private network where only `web` publishes ports. `.github/workflows/ci.yml` runs the backend tests (against a real Postgres), the frontend lint, tests and build, and both image builds on every pull request. `deploy/DEPLOY.md` is the runbook for putting it on one AWS Lightsail server.
- **Why:** one server with Docker is the smallest thing that gets a public site up, and it can be tested completely on a laptop. V1 has no user data (everything is copied from AniList), so a managed database is not needed yet.
- **Status:** the stack is **built and proven locally** (see the data-flow section 15). It is **not deployed to AWS yet** (that needs the account, billing alarm and server from the owner), and the CI workflow has **not yet run on GitHub**.
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-12-14 deployment entries.

## 2026-12-14: browse, detail, schedule and bookmarks pages (branch `feat/ui-pages`)

- **Changed:** the four remaining V1 screens are built. **Browse** (also search results and A–Z) keeps every filter in the address (`?q=&scope=&genre=&format=&letter=&sort=&page=`), so any result page can be bookmarked, shared and reached with the back button. **Detail** shows poster, score or NEW, facts, genres, synopsis, next episode and the episode timeline. **Schedule** shows one week at a time grouped by the visitor's local weekday. **Bookmarks** loads the visitor's saved shows. The backend gained `GET /api/anime/by-ids?ids=` (at most 50 ids, answers in the order asked, skips unknown ids).
- **Why:** bookmarks live in the browser, so the server needs a way to turn a list of ids into cards in ONE request instead of one request per show. The week is built from local calendar fields, so "Monday" is Monday for the visitor and daylight-saving changes don't shift it.
- **Status:** built, tested (97 frontend tests) and checked in a real browser against the real backend.
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-12-14 entries on the pages.

## 2026-12-14: home page (branch `feat/ui-home`)

- **Changed:** the first real screen. A shared layout (header with search, blue nav bar with "Surprise me!", footer with data freshness and AniList credit) and the home page: a hero carousel of the most popular airing shows, "Latest episodes", then the three V1 groups in order (Airing now, Finished this year, Upcoming), and a sidebar with a quick filter and a Top anime list. Cards show score or NEW, episode progress, season, genres and format, and can be bookmarked. Bookmarks are stored in the visitor's browser (`localStorage`), because V1 has no accounts. The backend gained a `RECENTLY_ENDED` sort so "Finished" can show the most recently ended first.
- **Why:** each block fetches on its own, so a slow or failing request only affects that block, which then shows its own error and a Try again button. The layout and interactions follow Animension (dark theme, blue nav bar, hero, coloured section bars, poster grids, filter and top-list sidebar) with AnimeVerse's own name, colours and logo, and with no streaming or video links.
- **Status:** built and checked in a real browser at desktop and phone widths against the real backend. Browse, detail, schedule and bookmarks pages are planned (the next branch); their links currently lead to placeholder pages.
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-12-14 entries on the home page.

## 2026-12-14: frontend scaffold (branch `chore/scaffold-frontend`)

- **Changed:** `frontend/` now exists: Vite 8, React 19, TypeScript, React Router, React Query, Vitest and Testing Library, self-hosted Poppins. It has an API client with timeouts and typed errors, a retry rule, the design tokens, and a footer status line that reads `/api/meta`. The dev server proxies `/api` to the backend.
- **Why:** one HTTP client means one set of rules for failures. The proxy keeps the browser on a single origin, so no CORS is needed (decision 2026-12-14). React Query gives caching, request cancelling and retries without hand-written state.
- **Status:** built (checked in a real browser: the page showed "890 shows · updated 11 minutes ago" through the proxy). The pages are planned.
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-12-14 entries on the frontend stack.

## 2026-12-14: browse API and error handling (branch `feat/browse-api`)

- **Changed:** new read endpoints: `/api/anime/browse` (search, scope, genre, format, letter, sort, paging), `/api/anime/{id}`, `/api/anime/trending`, `/api/anime/random`, `/api/episodes/latest`, `/api/schedule`, `/api/genres`, `/api/meta`. Cards now carry the raw `status`. A shared `ApiExceptionHandler` turns every failure into a small problem JSON (400, 404, 503 when the database is down, generic 500). Successful responses are cacheable for 60 seconds; errors are `no-store`. A `Clock` bean replaces direct calls to `Instant.now()` in the new service so tests can fix "now".
- **Why:** the Animension-style site needs search, filters, A-Z, a hero, detail pages and a weekly schedule, and the original three unpaginated lists cannot serve those. Filters are optional parts of one query (JPA Specifications) so there is not one SQL string per combination. Genres are fetched in a second query so paging stays in the database. Validation sits in front so nobody can ask for the whole table. CORS is deliberately not configured: the browser will only talk to one origin (dev proxy locally, CDN routing in production).
- **Status:** built and run against the real data (890 shows). Checked failure cases for real, including stopping Postgres (503, then 200 after it came back). The frontend that consumes it is planned.
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-12-14 entries on browse, paging, error handling and CORS.
- **Closes two earlier gaps:** the missing error handler and the CORS question.

## 2026-12-14: detail fields added to the anime table (branch `feat/anime-details`)

- **Changed:** `V2__add_anime_details.sql` adds five nullable columns to `anime` (synopsis, banner image, episode length, main studio, popularity). The sync asks AniList for them, `AnimeMapper` fills them, and `DescriptionCleaner` turns AniList's HTML-ish synopsis into plain text first. Nothing reads them yet; the next branch exposes them through the API.
- **Why:** the Animension-style site needs a hero carousel (banner, synopsis, trending order) and detail pages. Plain text, not HTML, so third-party markup is never rendered. A bad or missing detail field becomes `NULL` and never fails the whole show.
- **Status:** built (checked against the real AniList: 834 of 890 shows got a synopsis, none contain HTML).
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-12-14 entries.

## 2026-11-20: feed API built, architecture docs added (PR #6, then this folder)

- **Changed:** three read-only endpoints (`GET /api/anime/airing`, `/finished`, `/upcoming`) now serve the feed from our own database. They return `AnimeCard` records with display text already prepared. Each section costs exactly 2 SQL statements. `FeedQueryCountTest` guards that number and includes a deliberate N+1 to prove the counter works. This `architecture/` folder was created.
- **Why:** one endpoint per section so one failure does not affect the others and the frontend can render each as it arrives. A DTO instead of the entity keeps internal fields (`anilistId`, `syncedAt`) in the backend. `join fetch` plus one grouped query avoids the N+1 problem. The docs were written after the merge so the diagrams describe what is actually built.
- **Status:** built (feed API). The frontend that consumes it is planned.
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-10-31 entries on three endpoints, the DTO, ready-made display text, no pagination and batched fetching.
- **Left open:** no CORS configuration and no custom error handler yet (see [`data-flow.md`](./data-flow.md), sections 8 and 10).

## 2026-10-31: AniList sync built (PR #5)

- **Changed:** a scheduled job copies shows and the airing schedule from AniList into Postgres. Shows are fetched first, then episodes. The job runs every 3 hours and once at startup, in the background. It is switched off in tests.
- **Why:**
  - `fixedDelay`, so runs can never overlap.
  - One transaction per page of 50, so a database error costs one page.
  - The airing schedule is fetched in 30-day windows, because AniList refuses more than 5,000 entries per query.
  - Retries with exponential backoff (3 attempts, 5 s then 10 s) only for failures that can fix themselves, because retrying a bad query would fail the same way. Retrying is safe because the requests only read.
  - "Ep X" is the highest aired episode number, not a count, because only this year's episodes are stored.
- **Status:** built, and run against the real AniList.
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-10-25, 2026-10-26 and 2026-10-31 entries.
- **Left open:** shows that go on hiatus or are cancelled are never re-fetched, so their stored status goes stale. V2's emails need a fix for this.

## 2026-10-25: JPA entities and repositories (PR #4), V1 schema (PR #3)

- **Changed:** the four V1 tables exist as a Flyway migration (`V1__create_v1_schema.sql`) and as Java entities and Spring Data repositories. Hibernate only validates the schema (`ddl-auto=validate`).
- **Why:** identity `bigint` keys and a separate `anilist_id` so we are not tied to AniList's numbering. `text` plus `CHECK` for fixed lists, so they are easy to extend. `timestamptz` for points in time. A date plus a precision column for partial dates. Cascading deletes from `anime` to its genre links and episodes. Indexes that match the feed's filters and sorts.
- **Status:** built.
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-10-23 and 2026-10-25 entries.

## 2026-10-24: backend scaffold and local database (PR #2)

- **Changed:** Spring Boot 4.1.2 on Java 25 (Maven) in `backend/`, and PostgreSQL 18 in Docker Compose with credentials in a gitignored `.env`. The app runs in UTC.
- **Why:** Flyway owns the schema so nothing changes silently. UTC is the server standard and behaves the same on a laptop and on AWS. Docker Compose keeps the database setup in the repo.
- **Status:** built.
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-10-24 entries.

## 2026-10-23: V1 schema agreed, branching workflow (PR #1)

- **Changed:** four tables agreed (`anime`, `genre`, `anime_genre`, `airing_episode`). Hiatus and cancelled shows are hidden in V1. Every big addition gets its own branch and merges through a squash-merged pull request.
- **Why:** genres through join tables, the same many-to-many pattern V2's follow list will use. A clean `main` with one commit per feature.
- **Status:** built (as the schema above).
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-10-23 entries.

## 2026-10-18: architecture direction

- **Changed:** decided to take data from the AniList GraphQL API into our own PostgreSQL through a scheduled sync, instead of calling AniList on every request. V2 starts with Google sign-in and email notifications. SMS is postponed.
- **Why:** fast indexed reads, staying under AniList's rate limits, and the site still works if AniList is down. AniList also has the exact air time of every episode, which V2 needs. SMS costs money per message and needs US carrier registration.
- **Status:** the sync design is built (see above). Frontend, AWS hosting and all of V2 are planned.
- **Decisions:** [`../LOG.md`](../LOG.md), the 2026-10-17 and 2026-10-18 entries.
