# Data flow

Each section has one diagram and a short explanation of what it shows and why it is shaped that way. Status words: **built** = in `main` and run, **planned** = not written yet (dashed in the diagrams). See [`README.md`](./README.md) for how to keep this file honest.

Contents: [1. System overview](#1-system-overview) · [2. The sync run](#2-the-sync-run) · [3. Saving one page](#3-saving-one-page) · [4. One AniList request](#4-one-anilist-request-and-its-retries) · [5. One feed request](#5-one-feed-request) · [6. Feed sections over time](#6-how-a-show-moves-between-feed-sections) · [7. Data model](#7-data-model) · [8. Who reads and writes what](#8-who-reads-and-writes-what) · [9. When things fail](#9-when-things-fail) · [10. Known gaps](#10-known-gaps)

---

## 1. System overview

```mermaid
flowchart TB
    AL["AniList GraphQL API<br/>(external, we only read from it)"]

    subgraph backend["Spring Boot backend (built)"]
        SJ["SyncJob<br/>every 3 h and at startup<br/>(built)"]
        FA["Feed + browse API<br/>/api/anime/airing, /finished, /upcoming<br/>/api/anime/browse, /{id}, /trending, /random<br/>/api/episodes/latest, /api/schedule, /api/genres, /api/meta<br/>(built)"]
        NJ["Notification job<br/>(planned, V2)"]
    end

    DB[("PostgreSQL 18<br/>built: Docker container<br/>planned: AWS RDS")]
    FE["React frontend (Vite)<br/>built: layout, home page, API client<br/>built: browse, detail, schedule, bookmarks pages"]
    USER(["Visitor"])
    GS["Google sign-in<br/>(planned, V2)"]
    EM["Email service, likely SES<br/>(planned, V2)"]

    AL -->|"pull: GraphQL over HTTPS"| SJ
    SJ -->|"write: upsert shows and episodes"| DB
    DB -->|"read: 2 to 4 queries per request"| FA
    FA -->|"JSON: cards, pages, detail, schedule"| FE
    FE -->|"page"| USER

    DB -.->|"newly aired episodes"| NJ
    NJ -.->|"send mail"| EM
    USER -.->|"sign in"| GS

    classDef planned stroke-dasharray: 6 4
    class GS,EM,NJ planned
```

**What it shows.** Data moves in one direction: from AniList, through the sync job, into our own Postgres, and out through a read-only API. A visitor's request never reaches AniList.

**Why it is shaped this way.** The sync job is the only writer, and the feed API only reads. That gives fast, indexed reads from our own database, keeps us far below AniList's rate limits, and means the site still shows data when AniList is down. The cost is that data can be up to about 3 hours old (the job waits 3 hours after each run finishes).

**Built vs planned.** The whole backend path from AniList to the JSON endpoints (the original three feed lists plus the browse, detail, schedule and meta endpoints) is built and was run against the real AniList and a real Postgres. The frontend has only its skeleton (section 12); the AWS deployment and all of V2 do not exist yet. Today the database is a Docker container started from `docker-compose.yml`, with credentials in the gitignored `.env`.

---

## 2. The sync run

```mermaid
sequenceDiagram
    autonumber
    participant T as Spring scheduler
    participant J as SyncJob
    participant S as AnimeSyncService
    participant E as EpisodeSyncService
    participant A as AniList API
    participant D as PostgreSQL

    T->>J: run() at startup, then 3 h after the previous run finishes
    J->>S: syncAnime()
    S->>A: fetch releasing, finished since 2026-01-01, and upcoming (50 per page)
    alt a download still fails after its retries
        A--xS: error (AniListException)
        S-->>J: throws
        J->>J: log the error, skip the episode sync, wait for the next run
    else downloads succeed
        A-->>S: lists of shows
        S->>S: merge by AniList id (first list wins), drop undated upcoming shows
        loop each page of 50 shows
            S->>D: upsert shows and genres in one transaction
            alt database error
                D--xS: roll back this page only
                S->>S: count a failed page and continue with the next page
            end
        end
        S-->>J: report (fetched, saved, skipped, failedPages)
        J->>E: syncEpisodes()
        loop each 30-day window from 2026-01-01 up to now plus 14 days
            E->>A: fetch the airing schedule of this window
            alt this window fails after its retries
                A--xE: error
                E->>E: count a failed window and skip it
            else ok
                A-->>E: episodes of ALL anime on AniList
                loop each page of 50 episodes
                    E->>D: save episodes of tracked shows in one transaction
                end
            end
        end
        E-->>J: report (fetched, saved, skipped, failedPages, failedWindows)
    end
```

**What it shows.** One run of the job: first the shows, then their episodes. Each download is broken into small steps, and each save is a short transaction, so a failure costs a small piece and never the whole run.

**Why it is shaped this way.**
- **Shows before episodes**, because an episode row needs its show (`airing_episode.anime_id` is a foreign key). If the show download fails, the episode sync is skipped, since there is nothing safe to attach episodes to. The next run catches up.
- **Windows of 30 days**, because AniList refuses more than 5,000 entries per query and the whole year is more than that. Each window is below the cap and is independent, so one bad month does not discard the rest.
- **`fixedDelay`**: the next run starts 3 hours after the previous one finishes, so two runs can never overlap and write the same rows.
- **No transaction is open while waiting on the network.** The services only fetch and split. Each page is saved by a separate bean (`AnimePageSaver`, `AiringEpisodePageSaver`) so Spring's `@Transactional` proxy applies.
- A failed database save of a page does **not** throw out of the show sync, so a run with a few failed pages still goes on to the episode sync. Only a failed **download** skips it.

**Built.** All of it. The run is also what writes `synced_at`, and tests switch it off with `animeverse.sync.enabled=false` so tests never call AniList.

---

## 3. Saving one page

Two small diagrams, one per saver. Each page is up to 50 rows and is one database transaction: **all of it is saved, or none of it.** Like a bank transfer, where both the withdrawal and the deposit happen or neither does.

### 3a. A page of shows (`AnimePageSaver`)

```mermaid
flowchart TD
    P["Page of up to 50 shows from AniList"] --> TX["BEGIN transaction"]
    TX --> M{"Map and validate the next show:<br/>id, romaji title, known format and status,<br/>score 0 to 100, valid dates, numbers fit"}
    M -->|"unusable"| SK["Log a warning and skip this show<br/>(nothing was changed yet)"]
    M -->|"ok"| UP["anilist_id already stored? UPDATE the row, else INSERT<br/>score 0 and episodes of 0 or less are stored as NULL<br/>synced_at is set"]
    UP --> G["Mirror genres: unlink the ones AniList dropped,<br/>create missing genre rows, link the current ones"]
    G --> MORE{"More shows on the page?"}
    SK --> MORE
    MORE -->|"yes"| M
    MORE -->|"no"| C["COMMIT the whole page"]
    TX -.->|"database error at any point"| R["ROLLBACK the whole page<br/>the sync logs it and goes to the next page"]
```

**Why.** The mapper validates a show **before** it changes anything, so skipping one bad show inside the transaction cannot leave a half-written row. A real database error rolls back only that page of 50. Saving is an **upsert** (update if known, insert if new), so running the same page twice gives the same data and a retry never creates duplicates. The database backs this up with `UNIQUE (anilist_id)`.

### 3b. A page of episodes (`AiringEpisodePageSaver`)

```mermaid
flowchart TD
    P["Page of up to 50 schedule rows<br/>(episodes of ALL anime on AniList)"] --> TX["BEGIN transaction"]
    TX --> V{"Row complete and episode<br/>between 1 and 32767?"}
    V -->|"no"| SK["Count as skipped"]
    V -->|"yes"| K{"Is the show in our anime table?<br/>(looked up once per show per page)"}
    K -->|"no, not one of ours"| SK
    K -->|"yes"| X{"Is this episode already stored?"}
    X -->|"no"| I["INSERT airing_episode"]
    X -->|"yes"| U["UPDATE airing_at<br/>(AniList rescheduled the episode)"]
    I --> C["COMMIT the whole page"]
    U --> C
    SK --> C
    TX -.->|"database error at any point"| R["ROLLBACK the whole page<br/>the sync logs it and goes to the next page"]
```

**Why.** AniList's schedule covers every anime it knows, so most rows are for shows we do not store, and those are skipped. Rescheduled episodes are updated in place, and `UNIQUE (anime_id, episode)` makes duplicates impossible.

**Built.** Both savers, with unit and integration tests.

---

## 4. One AniList request and its retries

```mermaid
flowchart TD
    S["POST one GraphQL request<br/>connect timeout 10 s, read timeout 30 s"] --> R{"What came back?"}
    R -->|"HTTP 200"| G{"errors list in the body?"}
    G -->|"no"| OK["Return the data"]
    G -->|"yes"| F1["AniListException, not retried<br/>(the query itself is wrong)"]
    R -->|"429 rate limited"| W1{"Was this attempt 3 of 3?"}
    W1 -->|"no"| P1["Wait the Retry-After seconds<br/>(60 s if missing, never more than 120 s)"]
    P1 --> S
    W1 -->|"yes"| F2["AniListException"]
    R -->|"no response: timeout, refused or dropped connection"| W2{"Was this attempt 3 of 3?"}
    R -->|"502, 503 or 504"| W2
    W2 -->|"no"| P2["Wait 5 s after the 1st failure, 10 s after the 2nd"]
    P2 --> S
    W2 -->|"yes"| F3["AniListException"]
    R -->|"any other 4xx or 5xx"| F4["AniListException right away<br/>with the first 500 characters of AniList's reply"]
    R -->|"reply cannot be read, for example broken JSON"| F5["AniListException right away"]
```

**What it shows.** What `AniListClient` does with one request. Every failure leaves as the same exception type (`AniListException`), so callers handle one thing. A long list is many such requests, one per page of 50, with a safety stop after 200 pages.

**Why it is shaped this way.** Retry only what can change. A timeout or a 503 may work a few seconds later, so those wait and retry (exponential backoff: the wait doubles, like waiting longer before redialing a busy line, so we do not hammer a struggling server). A 400 for a bad query would fail the same way forever, so it fails immediately. Retrying is safe because these requests only **read** data, so a repeat cannot create duplicates. There are at most **3 attempts in total**, so at most 2 waits and none after the last try.

**Built.** Verified with 15 tests against a fake AniList server (no real waiting), and against the real AniList once.

---

## 5. One feed request

```mermaid
sequenceDiagram
    autonumber
    participant C as Client (curl today, React planned)
    participant FC as FeedController
    participant FS as FeedService
    participant AR as AnimeRepository
    participant ER as AiringEpisodeRepository
    participant D as PostgreSQL

    C->>FC: GET /api/anime/airing (or /finished or /upcoming)
    FC->>FS: airing()
    Note over FS: one read-only transaction
    FS->>AR: findAiring()
    AR->>D: query 1, shows left join genres, filtered and sorted
    D-->>AR: rows (one per show and genre)
    AR-->>FS: Anime list with genres loaded
    alt no shows in this section
        FS-->>FC: empty list (query 2 is skipped)
    else shows found
        FS->>ER: findMaxAiredEpisodes(ids, now)
        ER->>D: query 2, highest episode per show with airing_at not after now, grouped
        D-->>ER: one row per show that has an aired episode
        ER-->>FS: list of MaxAiredEpisode
        FS->>FS: AnimeCard.from(anime, maxEpisode) with display text from CardLabels
        FS-->>FC: list of AnimeCard
    end
    FC-->>C: 200 with a JSON array
```

**What it shows.** The only read path in the system. The controller only maps a URL to a service call. The service runs **exactly two SQL statements per section, however many cards there are**, then turns each row into an `AnimeCard` (a DTO, the shape promised to the frontend) with the display text already prepared ("Ep 4 / 12", "Fall 2026", "Oct 4, 2026").

**Why it is shaped this way.**
- **Two queries, not one per card.** Fetching each show's genres and latest episode one by one is the N+1 problem: 1 query for the list plus 1 per card, so 60 cards would cost 121 queries. `left join fetch` loads shows with their genres in one query, and one grouped query answers "latest aired episode" for all shows at once. `FeedQueryCountTest` fails if this ever slips, and it includes a deliberate N+1 to prove the counter works.
- **`Ep X` is the MAX aired episode, not a count**, because only this year's episodes are stored, so counting would show One Piece as "Ep 40".
- **Three endpoints**, so one failing does not affect the others and the frontend can render each section as it arrives.
- **A DTO, not the entity**, so internal fields (`anilistId`, `syncedAt`) never leave the backend. A test asserts they are absent from the JSON.
- **No pagination** in V1 (at most about 240 KB of JSON per section, an estimate). `join fetch` on a collection would force in-memory paging, so adding pagination later means changing the query approach.

**Built.** Verified by tests and by `curl` against real data: 217 airing, 436 finished and 163 upcoming shows when last checked.

---

## 6. How a show moves between feed sections

The database rows change over time as the sync overwrites `status` with what AniList currently says. This shows which section a show is in, and where the design leaks.

```mermaid
stateDiagram-v2
    [*] --> Upcoming: stored as NOT_YET_RELEASED with a start date in the next 3 months
    Upcoming --> Airing: a later sync sees RELEASING
    Airing --> Finished: a later sync sees FINISHED with end_date in 2026 or later
    Airing --> StaleAiring: AniList puts the show on hiatus or cancels it
    Upcoming --> Hidden: the start date passes but AniList still says NOT_YET_RELEASED
    StaleAiring: Still shown under Airing with an outdated status
    Hidden: Matches no section
    Finished --> [*]
    Hidden --> [*]
```

**What it shows.** A show is placed by its `status` (and dates), so it moves **only when a sync runs**, never when a visitor opens a page.
- **Upcoming:** `NOT_YET_RELEASED`, start date from today up to 3 months ahead, soonest first.
- **Airing:** `RELEASING`, newest premiere first (shows with no date last).
- **Finished:** `FINISHED` with `end_date` on or after 2026-01-01, most recently ended first.

**Where it leaks (both are known limits, not built fixes).**
- AniList's `RELEASING` filter stops returning a show that goes on hiatus or is cancelled, so its stored row never updates and it stays under **Airing**. V1 accepts this. V2's hiatus and cancellation emails will need a way to re-check shows we already have.
- A show stuck as `NOT_YET_RELEASED` whose start date is in the past matches no query, so it disappears from every section.

`HIATUS` and `CANCELLED` are allowed in the schema but nothing in V1 fetches or shows them.

---

## 7. Data model

```mermaid
erDiagram
    ANIME ||--o{ ANIME_GENRE : "has"
    GENRE ||--o{ ANIME_GENRE : "tagged on"
    ANIME ||--o{ AIRING_EPISODE : "airs as"

    ANIME {
        bigint id PK "identity, our own key"
        integer anilist_id UK "AniList's own id"
        text title_romaji "NOT NULL"
        text title_english "NULL means no English title"
        text cover_image_url
        text format "TV, TV_SHORT, MOVIE, SPECIAL, OVA, ONA, MUSIC"
        text status "RELEASING, FINISHED, NOT_YET_RELEASED, HIATUS, CANCELLED"
        text season "WINTER, SPRING, SUMMER, FALL"
        smallint season_year
        smallint episodes "NULL means total not announced"
        date start_date "rounded to the 1st"
        text start_precision "DAY, MONTH or YEAR"
        date end_date "NULL while still airing"
        text end_precision "DAY, MONTH or YEAR"
        smallint average_score "NULL means unrated, shown as NEW"
        timestamptz synced_at "NOT NULL"
        text description "plain text synopsis, HTML stripped by the sync (V2 migration)"
        text banner_image_url "wide hero image (V2 migration)"
        smallint duration "minutes per episode (V2 migration)"
        text studio "main animation studio (V2 migration)"
        integer popularity "AniList tracking count, drives trending (V2 migration)"
    }
    GENRE {
        bigint id PK
        text name UK
    }
    ANIME_GENRE {
        bigint anime_id PK, FK "ON DELETE CASCADE"
        bigint genre_id PK, FK "delete refused while linked"
    }
    AIRING_EPISODE {
        bigint id PK
        bigint anime_id FK "ON DELETE CASCADE"
        smallint episode "UNIQUE together with anime_id"
        timestamptz airing_at "UTC"
    }
```

**What it shows.** The four V1 tables, all **built** (`V1__create_v1_schema.sql`, applied by Flyway). `ANIME_GENRE` is the join table that makes the many-to-many between shows and genres: one row per link.

**Why it is shaped this way.**
- **Own `id`, separate `anilist_id`**, so the database is not tied to AniList's numbering.
- **Partial dates** are a `date` plus a precision, because AniList often knows only a month or a year. The display stays honest ("April 2027", not "April 1"). A `CHECK` makes the date and its precision both present or both missing.
- **`NULL` means unknown**, never a made-up value: no score shows a NEW badge, no episode total shows "?".
- **`ON DELETE CASCADE`** from `anime`, because genre links and episodes mean nothing without their show. A genre still linked to a show cannot be deleted.
- **The database is the last line of defense.** Types and `CHECK` rules apply to every write, so a score of 140 or a status typo can never be stored whatever code writes it.
- **Indexes** match the feed: `(status, start_date DESC)` and `(status, end_date DESC)` for the sections, `airing_at` for V2's "what aired since the last check", and `anime_genre(genre_id)` for lookups by genre. Postgres does not index foreign keys on its own.
- **Flyway owns the schema** and Hibernate only validates it (`ddl-auto=validate`). A migration is never edited after it has run. Changes go in a new `V2__` file.

**Planned, not designed yet:** V2 tables for users, follows and sent notifications. The idea on record is a sent-notifications table with a unique (user, anime, episode) constraint so an email is never sent twice. The names and columns are not decided, so they are not drawn.

---

## 8. Who reads and writes what

| Data | Written by | Read by | Notes |
|---|---|---|---|
| `anime`, `genre`, `anime_genre` | `AnimePageSaver`, called only by the sync job | `FeedService` through `AnimeRepository` | No API endpoint writes anything. |
| `airing_episode` | `AiringEpisodePageSaver`, called only by the sync job | `FeedService` (highest aired episode). V2 notifications (planned) | |
| Schema (tables, indexes) | Flyway, at app startup | Hibernate checks it with `validate` | `flyway_schema_history` records what ran. |
| AniList data | AniList (external) | `AniListClient` over HTTPS | Read-only for us. No AniList account or key is used. |
| Database credentials | You, in the root `.env` (gitignored) | Docker Compose and Spring | Never committed. No `.env.example` by decision. |
| Feed JSON | `FeedController` | Anyone who can reach the server | See access below. |

**Access today (built):**
- The API has **only `GET` routes** (the three feed lists and the browse API from section 11), no write endpoint, and **no authentication**. There is no Spring Security in the project. That is fine for public, read-only news data in V1. V2's sign-in will need it.
- The app uses **one database user** for migrations and for queries. There is no separate read-only role.
- It is **not deployed**. In development, Postgres is published on the laptop's port 5432.
- There is **no CORS configuration, on purpose**. The decision (2026-12-14) is that the browser only ever talks to one origin: in development the Vite dev server proxies `/api` to the backend, and in production the CDN routes `/api/*` to the backend and everything else to the static site. Same origin means no CORS rules to get wrong. The frontend that uses this is planned, so the proxy is not built yet.

---

## 9. When things fail

| What fails | What happens | Where it is handled |
|---|---|---|
| AniList is slow, drops the connection or answers 502/503/504 | Retried up to 3 attempts in total, waiting 5 s then 10 s, then `AniListException`. | `AniListClient` |
| AniList rate limit (429) | Waits the `Retry-After` seconds (default 60 s, capped at 120 s), up to 3 attempts. | `AniListClient` |
| AniList answers a bad query or other error (400, 500, broken JSON) | Fails right away with AniList's own message. Retrying would not change the result. | `AniListClient` |
| The show download fails | Logged. Episode sync is skipped this run. The feed keeps serving the last saved data. Next run is in 3 hours. | `SyncJob` |
| One show is unusable (no title, unknown format, score out of range) | Logged and skipped. The rest of the page is saved. | `AnimeMapper`, `AnimePageSaver` |
| A database error while saving a page | That page of 50 is rolled back, counted in `failedPages`, and the next page continues. The next run saves it again. | `AnimeSyncService`, `EpisodeSyncService` |
| One 30-day episode window fails to download | Logged, counted in `failedWindows`, skipped. The other windows still run. | `EpisodeSyncService` |
| The sync runs again over the same data | Safe. Saves are upserts, and `UNIQUE (anilist_id)` and `UNIQUE (anime_id, episode)` stop duplicates. | `AnimePageSaver`, schema |
| A sync takes very long | The next run waits for it to finish, so runs never overlap. | `@Scheduled(fixedDelay)` |
| AniList is down while visitors browse | No effect. The feed reads only our database. | Architecture |
| Postgres is down during a request | HTTP 503 with a small problem JSON ("temporarily unavailable"), `Cache-Control: no-store`, the real cause in the log. Checked by stopping the real container: 503, then 200 again once it was back. | `ApiExceptionHandler` |
| A caller sends a bad parameter (size 500, unknown scope, a backwards date range, text where a number goes) | HTTP 400 with a problem JSON saying what is wrong. Never reaches the database. | `BrowseQuery`, `BrowseService`, `ApiExceptionHandler` |
| A caller asks for an anime id that doesn't exist | HTTP 404 with a problem JSON. | `ApiExceptionHandler` |
| A bug throws something unexpected | HTTP 500 with a generic message. The stack trace goes to the log, never to the caller. | `ApiExceptionHandler` |
| Tests | The sync is switched off, so tests never call AniList or write to the real database. | `src/test/resources/config/application.properties` |

---

## 10. Known gaps

Things that are true today and would surprise a reader of the diagrams. Each is recorded in [`../LOG.md`](../LOG.md) under "Decisions & Open Questions" or is a finding from checking the code.

- `YEAR_START` is hard-coded to 2026-01-01, so in 2027 "Finished this year" keeps growing instead of resetting.
- Shows that go on hiatus or are cancelled, and shows stuck as "not yet released" past their start date, are handled as described in section 6.
- `synced_at` is set on every row on every sync, so every row counts as changed and gets an `UPDATE`.
- Nothing stores whether the last sync worked. `/api/meta` exposes the newest `synced_at`, which shows how fresh the data is, but a failed run leaves no record except the log.
- The episode sync downloads the schedule of every anime on AniList and keeps only ours. It is the slowest part. Asking AniList only for our shows (`mediaId_in`) is the noted option if it becomes a problem.
- Many shows have no English title, so the React card must fall back to the romaji title.

---

## 11. One browse request (built)

```mermaid
flowchart TB
    REQ["GET /api/anime/browse?q=&scope=&genre=&sort=&page=&size="] --> BQ{"BrowseQuery checks<br/>page >= 0, size 1..100,<br/>q at most 100 chars, letter A-Z or #"}
    BQ -->|"invalid"| E400["HTTP 400 problem JSON<br/>(never cached)"]
    BQ -->|"valid"| GN{"genre given?"}
    GN -->|"unknown genre"| EMPTY["empty page, HTTP 200"]
    GN -->|"known or none"| SPEC["AnimeSpecs builds one query from the parts<br/>scope + title search + genre + format + letter + sort<br/>all values are bound parameters"]
    SPEC --> Q1["1. count of matching shows"]
    SPEC --> Q2["2. the requested page of shows"]
    Q2 --> Q3["3. their genres, one query for the whole page"]
    Q2 --> Q4["4. their latest aired episode, one grouped query"]
    Q1 --> OUT["PageResponse: items, page, size, totalItems, totalPages<br/>Cache-Control: public, max-age=60"]
    Q3 --> OUT
    Q4 --> OUT
    DBX[("Postgres unreachable")] -.->|"any query fails"| E503["HTTP 503 problem JSON<br/>no internals, no-store"]
```

**What it shows.** Every browse, search, A-Z and "top" list on the site is this one flow. The filters are optional parts of a single query, and the page always costs four statements, however big the page is (`BrowseQueryCountTest` guards that number).

**Why it is shaped this way.** Genres are loaded in a separate query because joining a collection inside a paged query would make Hibernate page in memory. Validation sits in front, so a request for 10,000 rows or a 5,000-character search never reaches the database. Responses may be cached for a minute by a CDN, because the data changes only every 3 hours. Errors are never cached.

**The other new endpoints** follow the same pattern: `/api/anime/{id}` (detail, genres and episode timeline, 404 for an unknown id), `/api/anime/trending` (hero slides), `/api/anime/random` (never cached), `/api/episodes/latest` and `/api/schedule?from&to` (episodes joined to their show in one query, range capped at 8 days), `/api/genres`, and `/api/meta` (when the data was last synced and how many shows we hold).

---

## 12. How a screen gets its data (built: the plumbing; planned: the pages)

```mermaid
sequenceDiagram
    participant C as React component
    participant Q as React Query cache
    participant A as apiGet (api/client.ts)
    participant P as Same-origin /api<br/>(Vite proxy in dev, CDN later)
    participant B as Spring Boot API

    C->>Q: useQuery(key, fetcher)
    alt fresh data already cached (under 60 s old)
        Q-->>C: cached data, no request
    else
        Q->>A: fetcher(signal)
        A->>P: GET /api/... (10 s timeout)
        P->>B: forward
        alt 200 and valid JSON
            B-->>A: JSON
            A-->>Q: typed data
            Q-->>C: data
        else 4xx (bad request, not found)
            B-->>A: problem JSON
            A-->>Q: ApiError(http) with the server's message, not retried
            Q-->>C: error state
        else network down, timeout or 5xx
            A-->>Q: ApiError(network, timeout or http 5xx)
            Q->>A: retry, at most 2 more times
            Q-->>C: error state with a Try again button
        end
    end
    Note over C,Q: leaving the screen aborts the request through the signal
```

**What it shows.** A component never calls `fetch`. It asks React Query for data under a key. React Query serves fresh cached data or calls `apiGet`, the single place that talks HTTP.

**Why it is shaped this way.** One client means one set of rules for timeouts, error messages and what is worth retrying: network trouble, timeouts and 5xx are retried twice because they can clear up by themselves (a database restart gives a 503 and then recovers), while a 4xx is never retried because asking again gets the same answer. Every failure becomes an `ApiError` the screen can show, and the screen always offers a way to try again. The browser talks to one origin only, so there is no CORS to configure.

**Built vs planned.** The client, the query setup and the retry rule are built and tested, and every page uses them (sections 13 and 14).

---

## 13. What the home page asks for, and what one failure does (built)

```mermaid
flowchart LR
    subgraph home["Home page: seven independent blocks"]
        H["Hero carousel"]
        L["Latest episodes"]
        A["Airing now"]
        F["Finished this year"]
        U["Upcoming"]
        T["Top anime tabs"]
        Q["Quick filter genres"]
    end
    H -->|"GET /api/anime/trending?limit=6"| API(["Backend API"])
    L -->|"GET /api/episodes/latest?limit=10"| API
    A -->|"GET /api/anime/browse?scope=AIRING&sort=NEWEST&size=10"| API
    F -->|"GET /api/anime/browse?scope=FINISHED&sort=RECENTLY_ENDED&size=10"| API
    U -->|"GET /api/anime/browse?scope=UPCOMING&sort=SOONEST&size=10"| API
    T -->|"GET /api/anime/browse?scope=AIRING, FINISHED or ALL&sort=SCORE&size=10"| API
    Q -->|"GET /api/genres"| API
    BM[("Bookmarks<br/>browser localStorage")] -.-> A
    BM -.-> L
```

**What it shows.** Seven blocks, seven independent requests. None waits for another, and each has its own loading skeleton, error message with a Try again button, and empty message. The bookmark star on every card reads and writes the visitor's own browser storage, never the server.

**Why it is shaped this way.** One endpoint per block means one failing request (for example a 503 while the database restarts) breaks one block and leaves the rest of the page usable. The three groups follow the V1 order and use the sort the V1 spec asks for: newest premiere first, most recently ended first, soonest premiere first. Bookmarks stay in the browser because V1 has no accounts; the cost is that they don't follow the visitor to another device.

**Browser caching.** The API marks reads as cacheable for 60 seconds, so reloading the page within a minute reuses the browser's copy. This is intended: the data only changes every 3 hours.

---

## 14. Browse, detail, schedule and bookmarks (built)

```mermaid
sequenceDiagram
    actor V as Visitor
    participant B as Browser (React)
    participant LS as localStorage
    participant API as Backend API
    participant DB as PostgreSQL

    Note over V,DB: Browse: the address bar is the state
    V->>B: opens /browse?scope=AIRING&genre=Comedy&page=2
    B->>B: read and validate the address (unknown values become defaults)
    B->>API: GET /api/anime/browse?scope=AIRING&genre=Comedy&sort=NEWEST&page=1&size=24
    API->>DB: 4 queries (count, page of ids, genres, max aired episode)
    DB-->>API: rows
    API-->>B: 200 page of cards (Cache-Control 60 s)
    V->>B: changes a filter
    B->>B: write the new address (page back to 1)

    Note over V,DB: Bookmarks: ids in the browser, cards from the server
    V->>B: opens /bookmarks
    B->>LS: read saved ids
    B->>API: GET /api/anime/by-ids?ids=36,251 (50 per request)
    API->>DB: findAllById + genres + max aired episode
    API-->>B: cards in the saved order (unknown ids skipped)
    B->>B: ids with no card are offered for removal

    Note over V,DB: Schedule: one week, in the visitor's time zone
    V->>B: opens /schedule
    B->>B: this week = local Monday 00:00 to next Monday 00:00, as UTC instants
    B->>API: GET /api/schedule?from=...&to=...
    API-->>B: episodes in [from, to)
    B->>B: group by LOCAL calendar day
```

**What it shows.** Three flows. In each, the browser decides *what to ask for* and the server only answers; the server never learns who the visitor is.

**Why it is shaped this way.** Browse keeps its whole state in the address, so there is no hidden state to lose on refresh and every result is linkable. Bookmarks are ids in `localStorage`; the extra endpoint turns them into cards in one request (more than 50 are split into several). The schedule sends UTC instants computed from the visitor's local week, and the server never needs to know their time zone. The detail page (`GET /api/anime/{id}`) is one request; an address that cannot be an id (`/anime/abc`) never reaches the server, and a 404 is shown as "not found" rather than a retry button, since retrying cannot help.

**Failure behavior.** Every page shows its own error with a Try again button. Bookmarks are never deleted because a request failed. Only an id the server answered for as unknown is offered for removal, and only when the visitor presses the button.

---

## 15. Alternative production layout: Docker on one server (built and tested locally; kept for later)

```mermaid
flowchart LR
    V(["Visitor's browser"]) -->|"HTTP 80 / HTTPS 443<br/>the only published ports"| W
    subgraph server["One server (alternative for later: AWS Lightsail, Docker)"]
        W["web: Caddy<br/>static React build<br/>built"]
        BE["backend: Spring Boot<br/>non-root, health-checked<br/>built"]
        PG[("postgres 18<br/>Docker volume<br/>built")]
        W -->|"/api/* (private network)"| BE
        BE -->|"JDBC (private network)"| PG
    end
    BE -->|"sync every 3 h (HTTPS)"| AL(["AniList GraphQL API"])
    CI["GitHub Actions CI<br/>built, not yet run"] -.->|"tests + image builds on every PR"| server
```

**What it shows.** The browser only ever talks to Caddy. Caddy serves the static files itself and forwards anything under `/api/` to the backend, so there is one origin and no CORS. The backend and the database have no published ports, so they cannot be reached from the internet at all. Only the backend talks to AniList.

**Proven locally (2026-12-14), by building the real images and running the stack:** the app shell and deep links such as `/anime/36` load; `/assets/*` is cached for a year and `index.html` is never cached; `/api/meta` returns real JSON through Caddy and the sync filled an empty database with 877 shows by itself; an unknown API path answers 404 and a bad id 400; the backend runs as a non-root user; only the web container publishes ports.

**Failure behavior, tested.** With the backend stopped, `/api/*` answers 502 while the app shell still loads (the page shows "The service is temporarily unavailable" with Try again); after the backend started again the API answered within about 6 seconds and the data was still there. Docker restarts crashed containers (`restart: unless-stopped`).

**Not yet true (planned):** a running public server, a domain with HTTPS (Caddy does this automatically once `SITE_ADDRESS` is a real domain), backups, and the CI workflow's first run on GitHub.

---

## 16. Production layout on Render (chosen; blueprint written, not deployed yet)

```mermaid
flowchart LR
    V(["Visitor's browser"]) -->|"HTTPS"| S
    subgraph render["Render (one account)"]
        S["animeverse<br/>Static Site: React build<br/>planned"]
        A["animeverse-api<br/>Web Service: Spring Boot (Docker)<br/>built, tested locally"]
        D[("animeverse-db<br/>Render PostgreSQL<br/>planned")]
        S -->|"rewrite /api/*"| A
        A -->|"private network<br/>DB_HOST, DB_PORT"| D
    end
    A -->|"sync every 3 h"| AL(["AniList GraphQL API"])
    GH["GitHub main branch"] -.->|"auto deploy on every commit"| render
```

**What it shows.** The same shape as section 15 (one address for the browser, the backend and database private) but with Render's managed pieces instead of containers on one server: a static site for the React build, a Docker web service for the backend, and a managed PostgreSQL. Render forwards `/api/*` from the static site to the backend, so the browser still talks to one address and there is no CORS. Merging to `main` redeploys both services.

**Proven locally (2026-12-14):** the backend image was run the way Render will run it (`PORT=10000`, database host and port from environment variables, `ANIMEVERSE_SYNC_ENABLED=true`) with a **hard 512 MB memory limit** against an empty Postgres. It started in about 3 seconds and listened on the assigned port, the show sync saved 877 shows, and the episode sync stored 5,784 episodes. Peak memory was **386 MiB** of 512 MiB, with no out-of-memory kill and no restarts. That is why the blueprint uses the smallest paid plan (`starter`); the margin is about 25%, so a bigger plan is the fix if Render ever reports memory pressure.

**Not proven (only Render can run these):** the `render.yaml` file itself, Render's plan names, the static site's forwarding of `/api/*` to an external address, and the backend's connection to Render's database (an SSL setting might be needed). The backend's real address is only known after Render creates it, so one line in `render.yaml` may need correcting (see `deploy/RENDER.md`).

**Failure behavior.** The backend answers 503 when the database is unreachable and the pages show "temporarily unavailable" with Try again (tested in sections 11 and 14). If the API is restarting during a deploy, the static site still loads and each block shows the same message.
