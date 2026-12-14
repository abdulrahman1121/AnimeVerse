# LOG.md: AnimeVerse Build Journal

> This is my log: what's been built, what's planned but not built yet, and what I learned along the way.
> CLAUDE.md is the handoff file for agents; this file is for me to look back on and reflect.
> Newest entries go at the top of each section.

---

## 🗺️ Planned (not implemented yet)
Ideas, features, and work we've agreed to do but haven't started.

- [ ] **V1: This Year in Anime.** Show every anime from the 2026 calendar year (Jan 1, 2026 to ongoing). Sort: airing now → finished this year (most recently ended first). Upcoming shows go in their own section under an "Upcoming" header. Every card is clearly labeled with genres, season, episodes, and a rating. No personal filtering in V1.
- [ ] **V2: Keep Up.** Sign in with Google, pick the anime I want to follow, and get an email whenever a new episode airs. Also email followers if a show goes on hiatus or gets cancelled.
- [ ] Later / stretch: phone sign-up and SMS notifications (postponed)
- [ ] Decide how AWS fits in (hosting, storage, DB, CI/CD)
- [ ] Scaffold `frontend/` (React)

## 🚧 In Progress
What's being worked on right now.

- Architecture docs (branch `docs/architecture`): `architecture/README.md` ✅, `data-flow.md` with 8 Mermaid diagrams ✅ (all render), `changes.md` ✅. I'm double-checking them myself before the commit and PR.
- Feed API: done and merged (PR #6).
- AniList sync job: done and merged (PR #5).

## ✅ Changelog (done)
What changed, when, and why.

### 2026-12-14
- **MVP plan:** I handed the engineering decisions for the MVP to the agent. Scope is V1 only (the public site), built to look and feel like Animension (layout and interactions only, own branding, no streaming), then deployed. No human todos for this stretch. Branches: `feat/anime-details` → `feat/browse-api` → `chore/scaffold-frontend` → `feat/ui-home` → `feat/ui-pages` → `feat/deploy`.
- `feat/render-deploy`: the developer chose Render over AWS for now. Added `render.yaml` (Postgres + Docker backend + Static Site), `deploy/RENDER.md`, and two backward-compatible backend settings (`server.port=${PORT:8080}`, `DB_HOST`/`DB_PORT`). Ran the backend image Render-style with a 512 MB limit: 877 shows and 5,784 episodes synced, peak memory 386 MiB, no OOM. The blueprint itself is untested until Render runs it.
- `feat/deploy`: added Dockerfiles for the backend and the web tier (Caddy + React build), a production Docker Compose file, a GitHub Actions CI workflow, and `deploy/DEPLOY.md` (step-by-step runbook for one AWS Lightsail server). Built the real images and ran the whole stack locally: static files, deep links, API proxy, caching headers, non-root backend, first sync (877 shows into an empty database), and a backend-stopped / restarted failure test. Not deployed to AWS yet; CI has not yet run on GitHub.
- `feat/ui-pages`: built the Browse (search, filters, A–Z, paging), Detail, Schedule and Bookmarks pages; added `GET /api/anime/by-ids` for bookmarks. 97 frontend tests (30 new on the pages, URL parsing, week maths) and 3 new backend tests; each page checked in a real browser against real data.
- `feat/ui-home`: built the layout (search, nav bar, "Surprise me!", footer with data freshness and AniList credit) and the home page in the Animension style: hero carousel, latest episodes, the three V1 groups in order, a quick-filter and a top-anime sidebar. Poster cards show score or a NEW badge, episode progress, season, genres and format. Bookmarks live in `localStorage` with fallbacks for blocked or corrupted storage. Every block has loading, error + retry and empty states and fails on its own. Added the `RECENTLY_ENDED` sort to the backend. 38 new frontend tests (55 total) and 1 backend test; checked in a real browser on desktop and phone sizes.
- `chore/scaffold-frontend`: created `frontend/` (Vite 8, React 19, TypeScript, React Router, React Query, Vitest, self-hosted Poppins). Wrote the API client (10 s timeout, typed `ApiError` for network / timeout / http / parse, cancellation passes through), the retry rule (only network, timeout and 5xx, at most twice), design tokens, a relative-time helper and the footer status line. 17 tests. Checked in the browser through the dev proxy against the real backend.
- `feat/browse-api`: added the read API the new site needs: `/api/anime/browse` (search, scope, genre, format, A-Z letter, sort, paging), `/api/anime/{id}` (detail with next episode and a timeline), `/api/anime/trending` (hero), `/api/anime/random`, `/api/episodes/latest`, `/api/schedule?from&to`, `/api/genres`, `/api/meta`. Added `ApiExceptionHandler` (400/404/503/500 as problem JSON), a `Clock` bean, and the raw `status` on cards. 41 new tests: query validation, 26 service tests against Postgres (scope, sorts, genre, letters, search escaping, SQL-injection text, paging, detail, latest, schedule), 9 controller tests, 3 query-count guards (a page of cards is always 4 statements). Run against the real data and with Postgres stopped on purpose: 503, then 200 again.
- `feat/anime-details`: added `V2__add_anime_details.sql` (synopsis, banner image, episode length, main studio, popularity). The sync now asks AniList for those fields and `AnimeMapper` fills them. `DescriptionCleaner` turns AniList's HTML-ish synopsis into plain text with real line breaks, so the site never renders third-party HTML. A bad or missing detail field becomes `null` instead of failing the whole show.

### 2026-11-20
- Wrote the `architecture/` folder on `docs/architecture`: an index (`README.md`), `data-flow.md` and a dated `changes.md`. `data-flow.md` has 8 Mermaid diagrams (system overview, the sync run, saving a page of shows and of episodes, one AniList request with its retries, one feed request, how a show moves between feed sections, and the data model), plus tables for who reads and writes what and for what happens when something fails. Everything is marked built or planned, and each diagram was checked against the code. I rendered all 8 with a real Mermaid renderer, and a deliberately broken diagram was rejected, so the check works.
- Merged PR #6 (the feed API: DTO, queries and service, three endpoints, and the query-count test).
- Added `FeedQueryCountTest`, a guard for my batching decision. It seeds 30 shows per section (3 genres and 2 aired episodes each), turns on Hibernate's statistics, and asserts that `airing`, `finished` and `upcoming` each cost exactly 2 SQL statements. A fourth test does a deliberate N+1 (look up each show, then touch its genres) and asserts the counter sees at least 60 statements, to prove the counter measures something. The full suite passes (66 tests, 0 failures) with Postgres running in Docker.

### 2026-10-31
- Added `FeedController` with `GET /api/anime/airing`, `/finished` and `/upcoming`. Each calls the matching `FeedService` method and returns the cards as JSON. 4 MockMvc tests (fake service, no database): the JSON fields, one URL per section, `anilistId` and `syncedAt` never in the response, and 404 for an unknown URL. Checked against the real database with `curl`: newest premiere first, labels like "Ep 2 / ?" and "Fall 2026", unrated shows have a `null` score.
- Added the feed's data layer. `AnimeRepository` has three JPQL queries (airing, finished since Jan 1, upcoming in the next 3 months), each loading a show's genres in the same query with `left join fetch`. `AiringEpisodeRepository.findMaxAiredEpisodes` returns the latest aired episode for a whole list of shows in one grouped query. `FeedService` builds the three card lists with 2 queries per section, however many cards. 3 integration tests. `YEAR_START` and `UPCOMING_MONTHS` in `AnimeSyncService` are now public so the sync and the feed share them.
- Added the `feed/` package with `AnimeCard`, the record the API sends for one show, and `CardLabels`, which turns database values into display text ("Oct 4, 2026", "April 2027", "Fall 2026", "TV Short", "Ep 4 / 12", "Ep 1168 / ?"). The card leaves out internal fields like `anilistId`, and an unrated show has a `null` score so React shows NEW. 8 unit tests.
- Merged PR #5 (the AniList sync: client, mapper, per-page transactions, episode sync, 3-hour scheduler).
- `AniListClient` now retries failures that might fix themselves, up to 3 attempts in total: timeouts and connection problems, and HTTP 502/503/504, wait 5 s then 10 s (exponential backoff); 429 still waits for `Retry-After`. Other errors (other 4xx, a plain 500, unreadable JSON) fail right away. Everything leaves the client as an `AniListException`. Pulled the waiting into a `pause` method. 5 new tests.
- `AniListClient` now turns every HTTP error other than 429 (any 4xx or 5xx) into an `AniListException` whose message has the status code and the start of AniList's own response body, with the original error kept as the cause. The 400 from the 5,000-entry limit would now read "AniList returned HTTP 400: ...Page depth exceeds maximum allowed...". 2 new tests (400 and 500).
- Fixed the episode sync hitting AniList's 5,000-entry limit: `EpisodeSyncService` now fetches the year in 30-day windows (about 11 of them right now), saves each window page by page, and counts a failed window download in a new `failedWindows` field without stopping the others. 4 unit tests, including no gaps or overlaps between windows. Checked against the real AniList and it works.
- Wrote `SyncJob`: runs the show sync, then the episode sync, with `@Scheduled(fixedDelay)` every 3 hours and once when the app starts, in the background. If the show sync fails, the episode sync is skipped for that run. Added `animeverse.sync.enabled` and `animeverse.sync.interval` to `application.properties`, and a test config (`src/test/resources/config/application.properties`) that turns the job off so tests never call AniList. 3 unit tests.
- First real run: the show sync fetched and saved 816 shows with 0 skipped and 0 failed pages. The episode sync then failed with a 400 from AniList: the whole-year schedule is more than 5,000 entries, over AniList's limit. The job logged it and carried on, and the shows were not affected. Fix is the next commit.
- Wrote `EpisodeSyncService` and `AiringEpisodePageSaver`: fetch the airing schedule for the whole year so far plus two weeks ahead, save it in pages of 50 (one transaction per page), keep only episodes of shows I already track, and update the air time if AniList reschedules an episode. 2 unit tests and 3 integration tests.
- Replaced the aired-episode count query with `findMaxAiredEpisode`, a JPQL `@Query` returning the highest episode number that has aired. Updated `AnimeRepositoryTest` to match.

### 2026-10-26
- Wrote `AnimePageSaver` and `AnimeSyncService`. The service fetches the releasing, finished-this-year and upcoming lists, merges them by AniList id, cuts them into pages of 50, and saves each page in its own transaction. Shows are inserted or updated, and genres are mirrored from AniList. 3 unit tests (hand-written fakes) and 3 integration tests against Postgres.
- Wrote `AnimeMapper` and `UnmappableMediaException`: turns AniList's JSON shape into my `Anime` entity, with validation before anything is changed. 9 unit tests.
- Wrote `AniListClient`: posts GraphQL queries with `RestClient`, walks every page until `hasNextPage` is false, waits as long as AniList's `Retry-After` says on HTTP 429 (3 attempts), and has connect/read timeouts. 8 tests run against a fake AniList server.
- Checked all my queries against the real AniList API with `curl`.

### 2026-10-25
- Added JPA entities `Anime`, `Genre`, `AiringEpisode` and enums for status, format, season and date precision. `ddl-auto=validate` confirmed they match the tables.
- Added Spring Data repositories with derived queries (`findByAnilistId`, `findByName`, `findByAnimeAndEpisode`, `countByAnimeIdAndAiringAtLessThanEqual`).
- Wrote my first real tests (`AnimeRepositoryTest`): genres save and load back, the aired-episode count is right, and deleting a show cascades to its episodes but keeps the genre.
- Merged PR #3 (V1 schema migration).
- Wrote `V1__create_v1_schema.sql`: the 4 tables with types, NOT NULLs, CHECK rules, cascading deletes, and indexes for the feed queries.
- Merged PR #2 (backend scaffold + local Postgres).

### 2026-10-24
- Added `docker-compose.yml` (Postgres 18 in a container, data kept in a named volume) and the DB connection config in `application.properties`. Credentials live in a gitignored `.env` that both Docker Compose and Spring read. The app now starts, connects, and `./mvnw test` passes.
- Fixed a startup crash: Postgres rejected the time zone `US/Pacific`. The app now runs in UTC (a `static` block in `BackendApplication` for normal runs, Surefire's `-Duser.timezone=UTC` for tests).
- Generated the Spring Boot backend in `backend/` (Maven, Spring Boot 4.1.2, Java 25 LTS) with Web MVC, Data JPA, PostgreSQL driver, Flyway and Validation. Removed unused `static/`, `templates/` and `HELP.md`.
- Merged PR #1 (schema decisions docs) with squash merge, my first pull request.

### 2026-10-17
- Made the first commit and published the repo to GitHub (`abdulrahman1121/AnimeVerse`)
- Initialized a local git repo on `main` with my author identity
- Added `.gitignore` (Java/Spring, Node/React, IDEs, macOS, secrets, AWS/Terraform)
- Added `README.md`, `CLAUDE.md` (agent handoff), and this `LOG.md`

## 🤔 Decisions & Open Questions
Choices made (and why), plus questions still open.

- **Decided (2026-12-14):** **Look like Animension, but not copy it.** I follow its layout and interactions (dark page, blue nav bar, hero carousel, coloured section bars, poster grids with chips, filter and top-list sidebar, weekday schedule, detail page) with my own name, logo, colours and wording. Animension is a free-streaming site; AnimeVerse is a guide, so there are no Watch buttons, Sub/Dub badges or video links, and the footer says so.
- **Decided (2026-12-14, developer):** **Host V1 on Render now; AWS later.** The developer already pays for Render. Frontend: Render Static Site (not GitHub Pages) forwarding `/api/*` to the backend, so the browser keeps one address, with no CORS and no API-address build setting (GitHub Pages would have needed all three plus a 404 fallback and a sub-path base). Default `.onrender.com` addresses for now. Backend: paid `starter` plan (512 MB; measured peak 386 MiB; the free tier sleeps and would stop the 3-hourly sync). Database: Render managed Postgres. Auto-deploy on every commit to `main`.
- **Decided (2026-12-14):** **Keep the Docker-on-one-server setup (`deploy/DEPLOY.md`) as the AWS-later path.** Superseded for now by Render, but it is tested and costs nothing to keep. Original reasoning: **Deploy V1 as three Docker containers on one small AWS server (Lightsail), not RDS + CloudFront + ECS yet.** Reasons: it is the smallest thing that gets a public site up; I can build and test the exact same stack on a laptop; V1 has no user data (the database is a copy of AniList and refills itself), so a managed database buys little now. The move to RDS is a configuration change (the backend already reads `SPRING_DATASOURCE_*`) and should happen before V2 stores accounts. Cost is roughly ten dollars a month (to be checked against current AWS prices).
- **Decided (2026-12-14):** **Caddy as the web tier.** It serves the static files, forwards `/api/*`, and gets and renews HTTPS certificates by itself, so there is no certificate work. Keeping the browser on one origin means there is still no CORS configuration.
- **Decided (2026-12-14):** **Backend and database have no published ports; the backend runs as a non-root user.** Only Caddy is reachable from the internet. The backend health check calls `/api/meta`, which reads the database, so "healthy" means the app and its database both work.
- **Decided (2026-12-14):** **CI runs backend tests against a real Postgres 18** (not a fake), the frontend lint, tests and build, and both image builds, on every PR.
- **Decided (2026-12-14):** **Browse state lives in the address bar.** Search, filters, A–Z letter, sort and page are query parameters; only values that differ from the defaults are written, and unknown values are replaced by defaults on read, so a hand-edited link can never produce a 400. Changing a filter returns to page 1; each group keeps its natural order (airing: newest, finished: recently ended, upcoming: soonest) until the visitor picks their own.
- **Decided (2026-12-14):** **Bookmarks page uses one `by-ids` request.** Max 50 ids per request (the client splits larger lists). Unknown ids are skipped by the server and the page offers to remove them; a failed request never deletes anything. Hiatus/cancelled shows still appear for a bookmark, so a saved show never silently vanishes.
- **Decided (2026-12-14):** **Schedule is one week at a time (Monday to Monday, local time), 4 weeks back to 4 ahead.** Built from calendar fields, not 7 x 24 hours, so daylight-saving changes can't shift a day. Only about two weeks ahead have data because AniList publishes that far.
- **Decided (2026-12-14):** **Home blocks load independently.** Seven requests in parallel, each with its own loading, error and empty state, so one failure never blanks the page. Sections show 10 cards each (two full rows at the common desktop width).
- **Decided (2026-12-14):** **Bookmarks stay in the browser (`localStorage`).** V1 has no accounts. They are capped at 200, tolerate blocked or corrupted storage, and sync between tabs. They do not follow a visitor to another device; V2's sign-in would be where server-side bookmarks start.
- **Decided (2026-12-14):** **Cards always show the V1 labels**: score (or NEW, never a fake number), episode progress, season and genres. Shows with no English title use the romaji title.
- **Decided (2026-12-14):** **Frontend stack: Vite + React + TypeScript, React Router, TanStack Query, Vitest + Testing Library, plain CSS with variables.** The site is a public, read-only app behind a CDN, so a single-page app on static hosting is the simplest and cheapest fit; a server-rendering framework (Next.js) would need a Node server and add moving parts the MVP doesn't need. React Query replaces hand-written loading/error/cache code. Plain CSS (a few files plus tokens) keeps the Animension-style look easy to tune without a UI library fighting it. Poppins is self-hosted so visitors' browsers never call Google.
- **Open (2026-12-14):** A single-page app means search engines and link previews see an empty page until JavaScript runs. For this MVP that is accepted; if sharing/SEO matters later, pre-rendering the detail pages is the fix.
- **Decided (2026-12-14):** **Same origin everywhere, so no CORS.** In development the Vite dev server proxies `/api` to the backend; in production the CDN sends `/api/*` to the backend and everything else to the static site. This closes the earlier open CORS question. If the API ever needs to be called from another website, CORS can be added then, on purpose.
- **Decided (2026-12-14):** **Paged browse with one dynamic query** (JPA Specifications) instead of one repository method per filter combination. Genres load in a second query because a collection join inside a paged query makes Hibernate page in memory. Page size is capped at 100 and the search text at 100 characters.
- **Decided (2026-12-14):** **All failures return one JSON shape** (problem details). A database outage is a 503 "try again" with no internals; bugs are a generic 500 with the cause in the log; errors are `no-store` so a CDN never keeps a failure. This closes the earlier "what does the feed return on failure" question.
- **Decided (2026-12-14):** **Short public caching** (60 s) on read endpoints, because the data changes every 3 hours. "Surprise me" is never cached.
- **Decided (2026-12-14):** The site's three groups (airing, finished this year, upcoming within 3 months) are one shared definition used by browse, so the site can never show a show the original feed hides. Hiatus and cancelled shows stay hidden from lists but their detail page still opens, so a bookmark never breaks.
- **Decided (2026-12-14):** "Top anime" is by AniList score within a group (the sidebar tabs will be Airing / Finished / All), not "weekly / monthly", because we store no score history and won't invent one.
- **Decided (2026-12-14):** Store the synopsis as **plain text**, cleaned during the sync, not as HTML. The site prints it as text (React escapes it), so nothing from a third party is ever rendered as markup. The cost: no bold or italics in synopses, which nobody will miss.
- **Decided (2026-12-14):** **Popularity** (how many AniList users track a show) is stored and drives the home page's "trending" hero. It is the only trend signal AniList gives per show, and it needs no history table.
- **Decided (2026-12-14):** No `site_url` column. The AniList link is built from `anilist_id` when needed, so there is one fact stored once.

- **Decided (2026-11-20):** The `architecture/` folder was written **after** the feed API merged, on its own `docs/architecture` branch, so the diagrams describe what is really built. I chose not to type a piece of it myself and to double-check it afterward.
- **Open (2026-11-20):** There is **no CORS configuration**. A React dev server on another origin will be blocked by the browser when it calls the API. `feat/feed-ui` has to settle it (for example a dev proxy or a CORS setting), and I haven't picked one.
- **Open (2026-11-20):** There is **no custom error handler**. If Postgres is down during a feed request, Spring's default HTTP 500 comes back. Fine for now, but I should decide what the feed returns when it fails.
- **Open (2026-11-20):** Nothing records or shows whether the last sync worked, or how old the data is. Only the log has it.

- **Open (2026-10-31):** Many shows have `titleEnglish: null`, so the React card has to fall back to `titleRomaji` (and decide which title is the main one when both exist). That's a frontend decision for `feat/feed-ui`.

- **Decided (2026-10-31):** The feed has **three endpoints**: `/api/anime/airing`, `/finished` and `/upcoming`. One failing doesn't affect the others, and each is a small query that's easy to test. The three requests run in parallel, and React should render each section whenever its data arrives, since no section is guaranteed to finish first.
- **Decided (2026-10-31):** The API returns a **DTO record** (`AnimeCard`), not the entity. It carries only what the screen needs and keeps internal fields such as `anilistId` in the backend, and the backend does the computing (episodes, dates).
- **Decided (2026-10-31):** The backend sends **ready-made display text** (dates, season, format, episodes) and React just prints it. Dates match their precision: "Oct 4, 2026", "April 2027", "2027". I also extended that to the season, format and episode text.
- **Decided (2026-10-31):** **No pagination** in V1. The real counts are 217 airing, 436 finished and 163 upcoming (816 in total, matching the sync), so a section is at most about 240 KB of JSON (an estimate). The cover images are the real cost, so React uses lazy loading.
- **Decided (2026-10-31):** Genres and episodes are fetched in **batches** (Hibernate `join fetch` for genres, one grouped query for the episode numbers), not one query per card. `join fetch` on a collection would force in-memory paging, which doesn't matter while there's no pagination. If I paginate later, I'll need a different approach.
- **Open (2026-10-31):** The start of the year is a hard-coded constant (`2026-01-01`), so in 2027 "Finished this year" would keep growing instead of resetting. It needs updating then.
- **Open (2026-10-31):** "Upcoming" only includes shows whose start date is today or later and inside the next 3 months. A show stuck as NOT_YET_RELEASED with a start date that has passed would vanish from every section.

- **Decided (Oct 31):** AniList requests get **3 attempts in total**, so at most 2 waits (5 s, then 10 s) and none after the last try. 429 uses AniList's `Retry-After`. Only errors that might clear up by themselves are retried: timeouts, connection problems, 502, 503, 504. A plain 500 and other 4xx are not, because repeating them would give the same result. Retrying is safe because these requests only read data. Worst case: a dead request can cost about 1.5 minutes (three 30 s read timeouts) plus the waits.

- **Decided (Oct 31):** Both **4xx and 5xx** responses from AniList become an `AniListException` with AniList's own message (the first 500 characters of the body), so the log explains the failure and I only handle one exception type. The original Spring exception stays as the cause for the full stack trace.
- **Decided (Oct 31):** Timeouts, connection failures and **transient** errors (502, 503, 504) will be **retried with exponential backoff** (up to 3 attempts, waiting 5 s then 10 s), sharing the attempt counter with the 429 retries. Errors that would fail the same way every time (other 4xx) are never retried. That's the next commit.

- **Decided (Oct 31):** The airing schedule is fetched in **30-day windows**, each saved right after its download. Each window is a separate query, so the 5,000 limit never applies. The windows are half-open and each asks from one second early, because AniList's time bounds are exclusive: nothing is missed and nothing is fetched twice.
- **Decided (Oct 31):** If one window's download fails, it is **logged, counted in `failedWindows` and skipped**, and the other windows still run. The windows are independent, so one bad month shouldn't throw away the rest of the year. Aborting on the first failure would be simpler but could leave the other months stale for good.
- **Open (Oct 31):** The episode sync is much slower than the show sync: about 11 windows, each with many pages, and each page is a separate request to AniList. It's fine every 3 hours, but if it ever becomes a problem I could ask AniList only for my shows (`mediaId_in`) so I stop downloading rows I throw away.

- **Decided (Oct 31):** The sync uses **`fixedDelay`**: the next run starts 3 hours after the previous one finishes, so two runs can never overlap. A fixed rate would keep the clock times predictable but needs a guard of my own to avoid overlap. The drift is small because a run should rarely take long.
- **Decided (Oct 31):** The startup sync **runs in the background**. If the app waited for the sync, it wouldn't accept any connections until it finished, so users would see "can't connect". Refreshing the page can't restart a sync: only the timer and app startup trigger it, and page requests only read my database.
- **Decided (Oct 31):** Tests run with `animeverse.sync.enabled=false`, set in `src/test/resources/config/application.properties`. Spring Boot loads that file on top of the main one, so only the difference lives there. A same-named file directly in `src/test/resources` would have replaced the main file.
- **Decided (Oct 31):** To get under AniList's 5,000-entry limit, the episode sync will **slice the year into smaller time windows** and fetch each one separately. This keeps my "whole year" rule and doesn't change the design. Asking AniList for only my shows (`mediaId_in`) would download less but needs more code; maybe later if the slicing is ever too slow.

- **Decided (Oct 31):** The episode sync fetches **the whole year (Jan 1, 2026 to two weeks ahead)** on every run, not just a recent window. Airing shows rarely have a long episode history now and finished shows barely pass 25 episodes, so the volume is small, and one rule works for every run with no separate first-time backfill. I'll log the real request count on the first run to check that.
- **Decided (Oct 31):** Episodes are saved **only for shows already in my anime table**. AniList's schedule covers every anime, so rows for other shows are skipped. This also means the episode sync must run after the show sync, and if the show sync fails, the episode sync is **skipped for that run**: no show, no saved episode, and the next run catches up.
- **Decided (Oct 31):** The window is a time range, not "from the beginning". A long runner like One Piece only gets the ~40 episodes that aired inside it, which is why "Ep X" uses the highest aired episode number (`MAX`) and not a row count.

- **Decided (Oct 26):** Each page of up to 50 shows is saved in **one transaction per page**. A database error rolls back only that page and the next sync retries it. One transaction per show would lose less on an error but means far more commits, and per-page is the usual best practice.
- **Decided (Oct 26):** The page saver is its **own Spring bean**. `@Transactional` works through a proxy, so a method calling another method on its own class would skip it. The sync service has no transaction itself, so none stays open while waiting on the network.
- **Decided (Oct 26):** A show that **can't be mapped** (missing title, unknown format, score outside 0..100) is **logged and skipped**, so one bad record never stops the sync. The mapper checks everything before it changes anything.
- **Decided (Oct 26):** Genres **mirror AniList**: a genre AniList drops from a show is unlinked, and a new one is created if it doesn't exist yet. The genre rows themselves are never deleted.
- **Decided (Oct 26):** A score of **0 is treated as unrated** and stored as `NULL`, so the card shows NEW instead of a misleading 0. Episode counts of 0 or less also become `NULL`.
- **Decided (Oct 26):** Every sync is a **full refresh** of the shows V1 displays, because I can't tell which ones changed without fetching them. Duplicates across the three lists are removed by AniList id, first list wins, and an "upcoming" show with no start date is skipped.
- **Open (Oct 26):** AniList's RELEASING filter only returns shows that are airing right now. If a show I stored goes on **hiatus or is cancelled**, it never comes back in my fetch, so its stored status goes stale. V1 doesn't care, but V2's hiatus and cancellation emails will need a way to re-check the shows I already have.
- **Open (Oct 26):** `synced_at` is stamped on every row every sync, so every row counts as changed and gets an UPDATE. I could later skip rows where nothing meaningful changed.

- **Decided (Oct 18):** Data comes from the **AniList GraphQL API**. It has rich metadata plus the exact airing time of each episode, which V2 needs.
- **Decided (Oct 18):** A **scheduled sync job** copies AniList data into my own database, and the app reads only from my DB. This makes pages fast, keeps me under AniList's rate limits, and the site still works if AniList goes down.
- **Decided (Oct 18):** **PostgreSQL** (on AWS RDS). My data is relational (anime↔genres, users↔subscriptions), it's the standard Spring Boot + AWS pairing, and it's a new combo for me to learn.
- **Decided (Oct 18):** V2 starts with **Google sign-in + email**. SMS is postponed because texting costs money per message and needs US carrier registration.
- **Decided (Oct 17):** Backend is Java Spring Boot; frontend is React.
- **Decided (Oct 17):** Commits happen together, after I review the changes and the message.
- **Decided (Oct 25):** The sync calls AniList with **Spring's `RestClient`**: plain HTTP POST with a GraphQL body. I see exactly what goes over the wire, and it needs no new dependency.
- **Decided (Oct 25):** Sync scope: **no adult titles** (friendly for anyone), **every format except MUSIC**, and **Upcoming covers only the next season** (about 3 months ahead).
- **Decided (Oct 26):** Upcoming = not-yet-released shows with a start date **after Dec 31, 2025 and before the end of next season**. The lower bound is what keeps undated shows out, because AniList's `startDate_lesser` alone also matches shows with no date.
- **Decided (Oct 25):** The sync runs **every 3 hours + once at startup**.
- **Decided (Oct 25):** "Ep X" = the **highest episode number that has aired**, not a count of rows. Counting breaks for shows like One Piece (1,000+ episodes) whose full history isn't stored.
- **Decided (Oct 25):** Shows that drop out of AniList's results are **left in place** for V1. It's rare, and the feed queries filter anyway.
- **Decided (Oct 25):** Code is organized **by feature** (`anime/`, later `sync/`), not by layer, so related code sits together.
- **Decided (Oct 25):** `Anime` ↔ `Genre` is a `@ManyToMany` **`Set`**. A Set can't hold duplicates, which matches the join table's primary key, and Hibernate handles Sets better than Lists for many-to-many.
- **Decided (Oct 25):** Episodes link **one way** (`AiringEpisode` → `Anime`). "Ep X / Y" comes from a count query, so the app never loads every episode just to show one number.
- **Decided (Oct 25):** Genres change only through `addGenre` / `removeGenre`; `getGenres()` returns a read-only view.
- **Decided (Oct 25):** IDs are **`bigint GENERATED ALWAYS AS IDENTITY`**: the modern SQL standard, and Postgres refuses hand-picked IDs.
- **Decided (Oct 25):** Text columns use **`text`**, not `varchar(n)`. Same speed in Postgres, and no made-up length limit for a long title to break.
- **Decided (Oct 25):** Fixed lists (status, format, season, precision) are **`text` + `CHECK`**. Easy to extend with a migration, and they map to Java enums.
- **Decided (Oct 25):** Deleting a show **cascades** to its genre links and episodes. Deleting a genre still linked to shows is refused.
- **Decided (Oct 25):** Points in time are **`timestamptz`**, small numbers are `smallint`, columns are `NOT NULL` unless "unknown" is a real state, and indexes match the feed's filters and sorts.
- **Decided (Oct 24):** The backend **runs in UTC**. Store and process times in UTC, convert to the viewer's local time only in the UI. That's the server standard, and the app behaves the same on my Mac and on AWS.
- **Decided (Oct 24):** Hibernate `ddl-auto=validate`: **only Flyway changes the schema**. Hibernate just checks that my Java classes match the tables.
- **Decided (Oct 24):** No `.env.example`. This repo isn't meant for others to clone and run.
- **Decided (Oct 24):** Build with **Maven**. It's the most common in jobs and Spring docs, and `mvnw` (the Maven wrapper) means nobody needs Maven installed.
- **Decided (Oct 24):** **Java 25 (LTS)** and **Spring Boot 4.1.2 (stable)**. I first generated with Java 27 and Boot 4.2.0-RC1. 27 isn't long-term support, and RC means not officially released.
- **Decided (Oct 24):** Local Postgres runs in **Docker Compose**, so the setup lives in the repo.
- **Decided (Oct 24):** Left out Lombok and Docker Compose Support so I see the plain code and the plain DB connection first.
- **Decided (Oct 23):** V1 schema has 4 tables: `anime`, `genre`, `anime_genre`, `airing_episode`. Studios are left out until a feature needs them.
- **Decided (Oct 23):** Primary key is **our own `id`**, with AniList's ID kept as a separate unique `anilist_id` column. I don't want my database tied to AniList's numbering.
- **Decided (Oct 23):** Genres use **join tables** (`genre` + `anime_genre`). It's the cleaner relational design, each genre name is stored once, and it's the same many-to-many pattern V2's follow list will use.
- **Decided (Oct 23):** "Airing now" sorts by **newest premiere first** to highlight brand-new shows.
- **Decided (Oct 23):** **Hiatus and cancelled shows are hidden in V1.** In V2, followers get an email when a show they follow changes to one of those.
- **Decided (Oct 23):** Partial dates use **a normal `date` plus a precision column** (`DAY` / `MONTH` / `YEAR`). Month and year are what matter; this keeps sorting easy and the display honest ("April 2027", not "April 1").
- **Decided (Oct 23):** Every big addition gets its **own branch** with a short, clear name. It merges into `main` through a **GitHub pull request** using **squash merge**: I already review every commit carefully, so `main` gets one clean commit per feature, and the PR page keeps the step-by-step detail.
- **Decided (Oct 18):** Shows that started before 2026 but are **still airing count**. People are watching them right now.
- **Decided (Oct 18):** Cards show the **broadcast season** (e.g. "Spring 2026") plus **aired/total episodes** (e.g. "Ep 8 / 12"). Franchise season numbers ("Season 2") come later.
- **Decided (Oct 18):** Rating uses AniList's **averageScore**. Unrated shows store `NULL` in the DB and the card shows a **NEW** badge. I first wanted to show 100%, but that would rank unrated shows above the best-reviewed ones and mix fake data in with real scores.
- **Open:** AWS hosting for the backend and frontend.

## 💭 Reflections & Lessons Learned
What I learned, what surprised me, what I'd do differently.

- _2026-11-20:_ **Writing the failure table finds the gaps.** To fill in "what happens when Postgres is down" I had to look, and found no error handler and no CORS setup at all. Documenting failure forces you to check it. Both are now listed as open questions instead of surprises.
- _2026-11-20:_ **Check a diagram with a real renderer, and see it reject a bad one.** A diagram that looks right in the editor can fail on GitHub. A semicolon inside a sequence-diagram note breaks it. I rendered every diagram and also fed in two broken ones to prove the check can fail. Rendering without errors still doesn't mean readable: my first overview diagram rendered fine but was a tangle, so I redrew it top to bottom.
- _2026-11-20:_ **Name what is `built` and what is `planned`.** Dashed outlines plus the word "planned" in the label mean the diagram never claims more than the code does, and it still works for someone who can't tell the colors apart.

- _2026-11-20:_ **A guard test should be seen failing.** The query-count test asserts "exactly 2 statements", but a number that is always 2 could also mean the counter is broken. The deliberate N+1 test shows the counter really goes up when the code does it the slow way. Hibernate's `generate_statistics` counts every statement it prepares, so the assertion fails the moment someone adds a lazy lookup per card.
- _2026-11-20:_ **Docker must be running for the integration tests.** Docker Desktop was paused, so the `@SpringBootTest` classes had nowhere to connect. The unit tests (fakes, MockMvc) don't need it, which is why only some tests fail without Docker.

- _2026-10-31:_ **A controller should only map a URL to a service call.** `@RestController` writes the returned objects into the HTTP response as JSON (Jackson turns the records into fields), and `@GetMapping` ties a URL to a method. With no logic inside, a MockMvc test can check the URLs and the JSON with a fake service, no server and no database, in milliseconds.
- _2026-10-31:_ **Test what must never leak, not just what must appear.** One test asserts that `anilistId` and `syncedAt` are absent from the JSON, so a future change to the DTO can't expose them by accident.
- _2026-10-31:_ **Look at the real output once.** The unit tests use a fake, so only `curl` against my real database showed the whole path working: the JPQL queries, the ordering, the labels and the nulls on real shows.

- _2026-10-31:_ **`left join fetch` loads a parent and its children in one query.** The result has one row per genre, and Hibernate merges the repeated rows back into one `Anime`. "Left" keeps shows with no genres, which an inner join would drop. I check it with a show that has two genres: it must appear once.
- _2026-10-31:_ **A grouped query answers "for each show" in one trip.** `select anime_id, max(episode) ... where anime_id in (...) group by anime_id` replaces one query per card. Shows with no matching row are just missing from the result, so the code treats a missing entry as "nothing to show".
- _2026-10-31:_ **Tests that share a database with real data must only judge their own rows.** My feed tests name their shows "Test Feed ..." and compare order only among those, so the 816 real shows can't break them.

- _2026-10-31:_ **A DTO is a contract.** An entity mirrors the database; a DTO (data transfer object) is the shape I promise the frontend. Returning an entity leaks internal columns, and with `open-in-view=false` it also fails when lazy data (genres) is read after the transaction ends. A record is a small, immutable class that makes a DTO cheap to write.
- _2026-10-31:_ **The N+1 problem** is 1 query for the list plus 1 more per card, so 60 cards with genres and episodes is 121 queries instead of 2, and each query is a network trip to the database. It hides on a laptop and hurts on bigger data or a slower network. Batching fixes it, and a test that counts queries keeps it from coming back.
- _2026-10-31:_ **Check each design choice for what it rules out.** `join fetch` on a collection is incompatible with database-level pagination, so my "no pagination" decision and my fetching decision depend on each other.

- _2026-10-31:_ **Retry only what can change.** A timeout or a 503 may work a few seconds later; a 400 for a bad query never will. Waiting longer each time (exponential backoff: 5 s, 10 s) avoids hammering a service that is already struggling, like waiting longer before redialing a busy line. Order the `catch` blocks from most specific to most general (429, then no response, then other HTTP errors, then anything else); Java refuses to compile a general class before its subclass.

- _2026-10-31:_ **Java uses the first `catch` that matches, so order matters.** The 429 handler has to come before the general HTTP-error handler, because `TooManyRequests` is also a `RestClientResponseException`. Put the general one first and the retries would silently stop working. The existing retry tests are what would catch that mistake.
- _2026-10-31:_ **A good error message says what the other side said.** The first time the 5,000 limit failed, I got a raw stack trace. Including the start of AniList's response body in the exception turns that into a one-line reason I can act on, and keeping the original exception as the cause means nothing is lost.

- _2026-10-31:_ **Slicing a big query by time is a standard way around a pagination cap.** The limit applies per query, so smaller queries each stay under it. The details that matter are half-open windows (each starts exactly where the last ended) and, because AniList's bounds are exclusive, nudging the lower bound by one second so a boundary episode is neither lost nor duplicated.
- _2026-10-31:_ **Time cost follows the number of requests.** The episode sync is much slower than the show sync because it makes far more requests (around 11 windows times many pages each), and every request pays for a network round trip. Saving to my own database is cheap by comparison.

- _2026-10-31:_ **Measure, don't estimate.** I guessed 3,000 to 4,000 airing rows for the year. The real number is over 5,000 because AniList's schedule covers every anime, not just mine. The 5,000 cap on any single query (page times perPage) shows up as an HTTP **400** error for this case, not the HTTP 200 with an `errors` list I assumed. Always log real counts on the first run.
- _2026-10-31:_ **What rolls back and what doesn't.** A bad show is skipped (the mapper rejects it before the database). Only a real database error rolls back a page, and a page is only the 50 rows of that sync step. The show sync and episode sync are separate: committed shows can't be undone by an episode failure. A failed download aborts that sync before anything is saved.
- _2026-10-31:_ **"App startup" is the backend process starting**, not a visitor opening the site. The sync is the baker who bakes on a schedule; visitors only buy what's already on the shelf, so page requests never touch AniList.

- _2026-10-31:_ **`COUNT` vs `MAX` depends on what's stored.** Because I only store this year's episodes, counting rows would show One Piece as "Ep 40". The highest aired episode number shows the real "Ep 1168". Pick the aggregate that matches what the data actually holds.
- _2026-10-31:_ **`@Query` and JPQL.** Spring Data can build a query from a method name, but not something like `max`. A `@Query` takes JPQL, which names the Java entity and its fields (`AiringEpisode`, `e.airingAt`), not the table and columns. An aggregate over zero rows returns null, which Spring turns into `Optional.empty()`.
- _2026-10-31:_ **A bulk fetch returns more than I keep.** AniList's schedule query covers every anime, so many rows belong to shows I don't track. Look each show up once per page and skip the rest, so the cost scales with the page, not with every row.

- _2026-10-26:_ **A transaction is "all or nothing"**, like a bank transfer where both the withdrawal and the deposit happen or neither does. Each commit costs a disk-safety write, so I group shows into pages of 50 and commit once per page, not once per show. A **page** is just a chunk of the fetched list; one sync of about 250 shows is about 5 pages and 5 commits.
- _2026-10-26:_ **A proxy is a stand-in object in front of the real one**, like a receptionist who writes "call started" before putting me through and "call finished" after. Spring wraps `@Transactional` beans in one to open and commit the transaction. Calling a method on my own class skips the receptionist, so no transaction opens. That's why the saver is its own class.
- _2026-10-26:_ **Validate before you change.** The mapper throws before it touches the entity, so catching a skipped show inside a transaction can't leave a half-updated row behind.
- _2026-10-26:_ **Hand-written fakes are a valid way to unit test.** A test subclass overrides just the methods the service calls, so I can test the paging logic with no Spring, database or network.

- _2026-10-26:_ **A mock only proves what I scripted.** My mocked tests passed even though the Upcoming query let undated shows through. Only the real API showed it. Mock for speed, then check once against the real thing.
- _2026-10-26:_ **Unit vs integration tests decide what needs Docker.** `AniListClientTest` and `PartialDateTest` start no Spring and no database. Only `@SpringBootTest` classes start the whole app, which connects to Postgres. `MockRestServiceServer` fakes the other end of the connection (AniList) and replaces the HTTP transport under `RestClient`. There's no web server of mine involved.
- _2026-10-26:_ **Paging and rate limits.** `perPage` is items per page, not the number of pages. AniList caps `total` at 5,000, so loop on `hasNextPage` and keep a safety cap on pages. GraphQL reports bad queries as HTTP 200 with an `errors` list, and rate limiting as HTTP 429 with `Retry-After`. Inject the HTTP builder and the "sleeper" so tests need no network and never really wait.
- _2026-10-25:_ GraphQL: one URL, and you POST a query listing exactly the fields you want; the response has that exact shape. I checked AniList's real response with `curl` before writing any Java. `airingAt` is a Unix timestamp (seconds since 1970 UTC). Airing shows often have `episodes: null` (total not announced) and ONAs can have `season: null`.
- _2026-10-25:_ **Encapsulation is choosing which changes are allowed**, not adding a getter and setter for every field. The constructor takes exactly the NOT NULL fields, there's no `setId`, dates are set in pairs, and genres change only through two methods.
- _2026-10-25:_ JPA needs a no-arg constructor (Hibernate creates an empty object, then fills it). Make it `protected` so my own code can't build an invalid object. With **field access** (annotations on fields), Hibernate uses the fields directly, which is why a read-only getter doesn't break it.
- _2026-10-25:_ `@Enumerated(STRING)`, never ORDINAL: reordering an enum would silently change what old rows mean. `@ManyToOne` is EAGER by default, so set it to LAZY.
- _2026-10-25:_ Spring Data writes the repository code from the method name. In tests, `@Transactional` rolls everything back, and `flush()` + `clear()` force reads to really hit the database.
- _2026-10-25:_ An index isn't an extra column. It's a separate **sorted** copy of the indexed columns plus pointers to the rows (a B-tree), so Postgres jumps to the first match and walks forward. `UNIQUE` creates one automatically because it must check for duplicates on every write. Small tables use Seq Scan anyway because it's cheaper.
- _2026-10-25:_ The database is the last line of defense. Types and `CHECK` rules apply to every write, whatever code does it. A score of 140 or a status typo can never get stored.
- _2026-10-25:_ Postgres auto-indexes primary keys and `UNIQUE` columns, but **not foreign keys**. Index what you filter, sort and join on.
- _2026-10-25:_ A Flyway migration is never edited after it has run. Changes go in a new `V2__` file, the same way commits work.
- _2026-10-24:_ **Time-zone bug.** Java picks up my Mac's zone (`US/Pacific`) and the Postgres driver sends it on every connection. The Postgres 18 image doesn't include old alias names like that one, so it refused the connection. To read a stack trace, go straight to the last `Caused by:` line.
- _2026-10-24:_ **A `static` block only runs when a class is initialized** (e.g. `main()` uses it), not when Spring just reads its annotations. That's why my UTC fix worked for `spring-boot:run` but not for tests, which needed Surefire's `argLine`.
- _2026-10-24:_ **Stale class file bug.** VS Code compiled into `target/` for Java 27 (class file version 71), and my Java 25 runtime only supports up to 69. Fixes: `./mvnw clean`, plus VS Code settings so it follows `pom.xml`. When a build makes no sense after a config change, try `clean` first.
- _2026-10-24:_ `.java` is source; `javac` compiles it to `.class` bytecode, which the JVM runs on any machine. Every class file starts with `cafe babe`. Commit what people write, ignore what tools generate (`target/`).
- _2026-10-24:_ Release suffixes matter: `-SNAPSHOT`, `-M1` and `-RC1` are unreleased builds. LTS Java versions (21, 25…) are what companies run. Spring Boot's `<parent>` picks compatible library versions, so my dependencies list none.
- _2026-10-23:_ Many-to-many relationships (a show has many genres, a genre has many shows) need a third "join" table holding one row per link. A **join** in SQL follows those foreign keys from one table to the next.
- _2026-10-18:_ Don't store made-up values to fill a gap. `NULL` means "unknown" in SQL; keep the data honest and let the UI decide how to display it (the "NEW" badge). Remember `NULLS LAST` when sorting.
- _2026-10-18:_ At ~150–300 anime per year, any database is fast. The real question is which data model fits my queries. Mine are filter-and-join, which points to SQL.
- _2026-10-17:_ Set up `.gitignore` before the first commit; it's much easier than removing build output or secrets from history later.
