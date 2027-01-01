# TripTale — your personal travel content strategist

> “I went through your trip. I found some amazing moments. Here is what I think you should post next, and here is exactly which footage you should use.”

TripTale imports a traveler's photos and videos (primarily via **Google Photos**), watches all of it with multimodal AI, finds the usable moments with **exact, validated timestamps**, matches the footage against **verified trends and proven formats**, and recommends Instagram Reels, carousels and series. Every recommended clip links to a real media item. TripTale does **not** edit, render or publish anything: the user stays the creator.

Architecture, the Phase 0 assessment and design decisions: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.

## What works

| Area | Details |
|---|---|
| Auth | Google sign-in (OAuth 2.0 + PKCE, incremental scopes), local dev login, hashed http-only sessions, CSRF header check, rate limits |
| Google Photos | Album-link validation and guidance, **Photos Picker API** session → poll → import (≤2,000 items/selection), baseUrl refresh, session cleanup, token refresh, re-auth handling, disconnect (revokes at Google) |
| Upload | Direct upload as a secondary provider (same pipeline) |
| Pipeline | BullMQ + Redis: ingest → process (download, sha256 dedupe, probe, thumbnail, 720p proxy, original discarded) → analyze → embed. Idempotent job IDs, retries with backoff, resume, per-trip progress, activity log |
| Photo AI | Structured, Zod-validated analysis: scene, category, location **with basis** (visible evidence vs. trip-context assumption), quality, opening-shot score, content potential, caption/POV ideas |
| Video AI | FFmpeg scene detection and motion curve → adaptive frame sampling → Gemini video understanding (low-res proxy, 1 fps, audio included) → segments **validated against the real duration** → transcript, ambient sound, music presence (never called "trending") |
| Search | Hybrid pgvector cosine + Postgres full text + quality, over photos **and individual video segments**; filters by trip, destination, type, category, quality, content potential, date |
| Strategist | Compact media catalog + trends → ideas → **grounding** (unknown refs dropped, timestamps clamped to real segments) → explainable opportunity score → strategist home (best opportunities, trending, hidden gems, next reels, series, content gaps, recent moments) |
| Workspace | Browse, filter and search ideas; clip-accurate preview player; open the original media; save, favorite, plan, complete, dismiss; regenerate hook, caption or POV with version history |
| Trends | Evergreen dataset, user-verified trends (source link and verification date), Instagram Graph API hashtag provider (optional), freshness labels, explicit "no live data" messaging |
| Data controls | Delete trip, delete media, delete account (revokes Google, removes all stored previews); AI usage tracking and daily token budget |

## Instagram shot intelligence (Phase 1)

Every photo, video, and individual video moment is scored for Instagram:

| Signal | How it's produced |
|---|---|
| **Hook strength** (0-100) | Gemini, with a strict rubric: 85+ only for genuinely scroll-stopping shots |
| **9:16 / 4:5 crop safety** | Gemini reports where the main subject is; the crop is then **computed exactly** for Reels/Stories (9:16) and carousels (4:5) |
| **Energy** (static / gentle / dynamic) | **Measured** with FFmpeg frame differences, not guessed |
| **Loopable, text space, emotion, format fit** | Gemini (never identifies people) |
| **Trip timeline** (days → stops) | Grouped deterministically from capture times |

These feed the strategist (strong openers, vertical-safe clips for Reels/Stories, max 5 hashtags) and the Media Library filters (**Strong hooks**, **9:16-safe**). Bump `ANALYSIS_VERSION` to re-analyze existing media.

## Trend library and creator radar (Phase 2)

The trend library is **admin-curated** (admins are listed in `ADMIN_EMAILS`; open **Trend admin** in the sidebar).

- **Formats carry footage requirements**, e.g. "Reel · 3-5 clips · needs reveal, walking×2 · 9:16-safe". Every trip is checked against them, so the strategist only gets formats the real footage can make, along with what's missing and the best candidate clips. Users see this on the Trends page under **Check against my trip**.
- **35 seeded evergreen formats** (22 Reels, 6 carousels, 4 Stories, 2 single posts, 1 series), labeled as proven formats and never as "trending". Admins can edit or archive them; re-seeding never overwrites edits.
- **Verified trends** (with sources, example Reels and optional trending audio) go live when published and **expire** after `TREND_VERIFIED_DAYS` unless re-verified.
- **User suggestions**: users can send a Reel they spotted; it lands in the admin's review queue, not the live library.
- **Creator radar**: admins add travel creators. A daily scan (or **Scan now**) uses the Instagram **Business Discovery API** to fetch their recent posts and flags **outliers**: posts at `RADAR_OUTLIER_RATIO`× (default 3×) the creator's own median views (likes if views aren't returned). One click turns an outlier into a draft trend that carries the evidence. Needs `INSTAGRAM_GRAPH_ACCESS_TOKEN` + `INSTAGRAM_BUSINESS_ACCOUNT_ID`. In Meta app **development mode** this works for people with a role on the app, such as the admin. There is no API for Instagram/Edits templates, and TripTale never scrapes.
- **Trend scout** (optional, **off by default**, admin-only; in progress, see `docs/PLAN-apify-trend-scout.md`): calls third-party **Apify** actors that collect public Instagram data logged-out. That collection is against Instagram's terms, so the scout only runs with `SCOUT_ENABLED=true` and an `APIFY_TOKEN`. Each run is capped at `SCOUT_MAX_USD_PER_RUN`, and a run that could take the month's spend past `SCOUT_MONTHLY_BUDGET_USD` is skipped and logged. TripTale never sends Instagram logins or cookies. A weekly job scans **trending audio** and **trending Reels** per country (`SCOUT_COUNTRIES`) and **Reels search** per keyword (`SCOUT_KEYWORDS`). For each sound it tracks the growth in Reel count between scans (`GET /api/admin/scout/audio`). Each Reel gets a viral ratio (plays ÷ creator followers, flagged at `SCOUT_VIRAL_RATIO`×), a velocity (plays per hour, compared with the rest of the same run) and a travel flag (`GET /api/admin/scout/reels`). After each weekly scan (or **Suggest formats now** on the **Scout** tab in Trend admin), the AI groups up to `SCOUT_CLUSTER_MAX_REELS` viral travel Reels into repeatable formats. Each format becomes a **draft** trend with requirements, paraphrased hooks and its supporting Reels. A format backed by fewer than 3 real Reels is dropped. Admins can also draft a trend from a single Reel. Drafts reach users only after an admin edits and verifies them, and their stored evidence holds only aggregates (no captions or usernames). Scouted Reels and audio snapshots are deleted after `SCOUT_RETENTION_DAYS`, even when the scout is switched off. The weekly scan runs Mondays 06:00 UTC.

## Trend scout: data sources and risk

The trend scout is **optional, admin-only and off by default**. Read this before you enable it.

**Where the data comes from.** TripTale doesn't scrape. It calls third-party actors on [Apify](https://apify.com) that collect *public* Instagram data while logged out. The actor IDs are set in env:

| Scan | Env var | Default actor |
|---|---|---|
| Trending audio by country | `SCOUT_ACTOR_TRENDING_AUDIO` | `seemuapps/instagram-trending-reels-audio` |
| Trending Reels by country | `SCOUT_ACTOR_TRENDING_REELS` | `instagram-data-api/instagram-trending-reels-scraper` |
| Reels search by keyword | `SCOUT_ACTOR_REELS_SEARCH` | `memo23/instagram-reels-search-scraper` |

Before enabling an actor, check its Store page: rating, runs and users in the last 30 days, last build date and open issues. Check also that it needs **no Instagram login, cookies or session**. TripTale refuses input overrides with login-, cookie- or token-like keys.

**The risk.** Collecting Instagram data this way is against Instagram's terms. *Meta v. Bright Data* (2024) went in favour of logged-out scraping, but that is a single district-court ruling. Enabling the scout is a product-owner decision. The code keeps the exposure small:

- **Admin-only.** Scouted Reels, sounds and run logs are visible only under Trend admin › Scout. Users see a trend only after an admin rewrites it and verifies it. A draft's stored evidence holds only aggregates (counts, median ratio, countries) and internal IDs. It never holds captions, usernames or follower counts.
- **Minimal data.** The scout stores metrics, permalinks, captions, hashtags and audio. It downloads no videos and keeps no follower lists. Scouted Reels and audio snapshots are deleted after `SCOUT_RETENTION_DAYS` (default 60), even after the scout is switched off. Run logs hold no scraped content and are kept for a year for budget accounting.
- **Hard cost caps.** Each Apify run is started with `maxTotalChargeUsd = SCOUT_MAX_USD_PER_RUN`. Before each run, TripTale checks this month's spend plus the cap of any run in progress, and skips the run if it could exceed `SCOUT_MONTHLY_BUDGET_USD`. A run that reports no cost is charged at its cap. The weekly scan runs Mondays 06:00 UTC, never at startup.
- **Separate from Meta credentials.** The scout uses its own module and env vars (`APIFY_TOKEN`) and never touches the Graph API token.
- **Easy to switch off.** `SCOUT_ENABLED=false` stops all scans and Apify calls at once. Collected data stays browsable until it expires.

**When an actor breaks.** Actors change their output without notice. Each scan type's **health** is computed from the current actor's recent runs. It is *degraded* when under 50% of items in the last three successful runs are usable, or when the last two runs returned nothing. It is *failing* when the last two runs failed. A degraded or failing actor shows a red alert on the Scout tab and in the admin overview. Other scans keep working. To fix it:

1. Swap the actor with `SCOUT_ACTOR_*`; health starts afresh for the new actor.
2. Or adjust its input without a deploy with `SCOUT_INPUT_TRENDING_AUDIO` / `SCOUT_INPUT_TRENDING_REELS` / `SCOUT_INPUT_REELS_SEARCH`. Each takes a JSON object merged over the built-in input: `"{country}"`, `"{keyword}"` and `"{maxItems}"` are filled per run, and `null` removes a key. Example: `{"countryCode":"{country}","country":null}`.
3. If the output field names changed, extend the candidate fields in `server/src/trends/scout/normalizers/`. Then save a few real items as fixtures in `server/tests/fixtures/scout/`.

The fixtures there are currently **synthetic**. Phase S0 of `docs/PLAN-apify-trend-scout.md` replaces them with real actor output.

## Instagram recipes (Phase 3)

Every idea is a ready-to-make **recipe**. The AI makes one creative call per run; a deterministic **recipe compiler** (`server/src/strategist/recipe.ts`) then enforces Instagram's rules:

| Format | What the recipe contains |
|---|---|
| **Reel** | Clip order with exact in/out points, per-clip durations fitted to the target length (from the trend, or 7-30s) without exceeding real segment lengths, on-screen text (kept out of the bottom UI zone), transitions, loop endings, the strongest hook moved to the opener when needed |
| **Carousel** | Slide order (cover first), slide text, 4:5 crop guidance, ≤ 20 slides |
| **Story** | Frames ≤ 60s, overlay text, interactive stickers (poll, question, quiz, slider, countdown, location, music) |
| **Post** | One image with 4:5 crop guidance |
| **All** | ≤ 5 hashtags (destination → niche → broad), up to 3 hook variants, an alternate-tone caption, a copyable **shot list** for Instagram Edits or CapCut |

- **Crop math overrides the AI.** Shots a 9:16 crop would cut lose their Reel/Story format tags; vertical recipes drop such clips (or keep them with advice such as "post it full-width over a blurred background").
- **Audio is "trending" only when a verified trend supplies it**; otherwise it's labeled a style suggestion.
- **Steadier scores.** Concept fit and storytelling are half AI judgment, half measured: how well the chosen clips meet the format's requirements, and the sequence structure (opener strength, ending, variety, length on target).

## Google Photos data retention

Thumbnails and low-res previews of Google Photos items are **deleted after 30 days** (`PREVIEW_RETENTION_DAYS`), by an hourly job. The AI analysis, moments and Google media IDs are kept, so ideas stay intact. Re-selecting the items in Google Photos regenerates previews without new AI cost. Direct uploads are not affected. Google's Photos API policy also rules out face clustering and using user media to train models; TripTale does neither.

## Quick start

Requirements: Node 20+ (tested on 24), Docker.

```bash
docker compose up -d          # Postgres 17 + pgvector (5433), Redis 7 (6380)
cp .env.example .env          # works as-is for local dev (mock AI, dev login, uploads)
npm install
npm run dev                   # API http://localhost:5000 (runs migrations + workers), UI http://localhost:5173
```

Open http://localhost:5173 → **Continue as local developer** → create a trip → upload some photos and videos → watch the progress → **Media Library** search → **Your Strategist → Find content ideas**.

### Troubleshooting

The first lines `npm run dev` prints show which `.env` file was loaded and what each integration is missing (values are never printed).

| Symptom | Cause / fix |
|---|---|
| `Cannot reach PostgreSQL (port 5433)` or Redis (`6380`); login page says "Can't reach the TripTale server" | Start **Docker Desktop**, run `docker compose up -d`, wait for `docker compose ps` to show postgres *healthy*, restart `npm run dev`. |
| "Google sign-in isn't configured" | `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` not loaded: the file must be exactly `.env` (not `.env.txt`) in the repo root; restart after editing. |
| Google: `redirect_uri_mismatch` | Add `http://localhost:5000/api/auth/google/callback` to the OAuth client's **Authorized redirect URIs**. |
| Google: "has not completed the verification process" | Add the Google account under **Audience → Test users**. |
| "Gemini is overloaded right now" | Temporary provider overload. TripTale already retried automatically; try again in a minute. |

### Turning on the real integrations

1. **Gemini**: set `GEMINI_API_KEY`. Analysis, embeddings and the strategist switch from the mock provider to Gemini. Bump `ANALYSIS_VERSION` to re-analyze media that was processed earlier with the mock.
2. **Google Photos**: create an OAuth Web client, enable the *Photos Picker API*, add the redirect URI `http://localhost:5000/api/auth/google/callback`, then set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`. While the consent screen is in *Testing*, add yourself as a test user.
3. **Live trends** (optional): set `INSTAGRAM_GRAPH_ACCESS_TOKEN` and `INSTAGRAM_BUSINESS_ACCOUNT_ID`.
4. **Production**: set `NODE_ENV=production`, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `DEV_AUTH=false`. Optionally use `STORAGE_DRIVER=s3` (R2/S3) and `WORKER_MODE=separate` with `npm run start:worker --workspace=server`.

All variables are documented in **[.env.example](.env.example)**.

## About Google Photos album links

Since **31 March 2025**, Google no longer lets third-party apps read shared albums or albums by link: the Library API sharing and read scopes were removed. TripTale therefore:

- accepts and validates the album link (`photos.app.goo.gl/…`, `photos.google.com/share/…`), stores it without its share key, and explains the situation in plain language;
- opens the official **Google Photos Picker**, where the user opens that album and selects its contents;
- requests only `photospicker.mediaitems.readonly` (plus basic profile), never asks for passwords, never scrapes pages or uses undocumented endpoints.

## Honesty guarantees

- **Mock AI is always labeled.** Without an API key, results carry a "Mock AI" badge and say that no vision model looked at the media.
- **Locations** distinguish *detected from visible evidence* from *assumed from your trip destination*.
- **Trends** are always one of: *verified* (source, discovered and verified dates, freshness), *evergreen format*, or *original concept*. With no live data, the UI and the model prompt both say so.
- **Scores** measure how well your footage supports an idea, broken down by factor. They are never presented as a prediction of views.
- **Grounding**: clips that don't map to real media or real timestamps are removed. The count is shown on the run.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | API (with inline workers) + Vite dev server |
| `npm run build` / `npm run typecheck` | Build / typecheck both workspaces |
| `npm test --workspace=server` | Unit + integration tests (needs the Docker Postgres; creates and uses `triptale_test`) |
| `npm run migrate --workspace=server` | Apply SQL migrations (also runs automatically on start) |
| `npm run dev:worker --workspace=server` | Standalone worker process (`WORKER_MODE=separate`) |

Before running tests for the first time, create the test database:

```bash
docker compose exec postgres psql -U triptale -c "CREATE DATABASE triptale_test"
```

## Project layout

```
server/
  migrations/            SQL migrations (pgvector, tsvector, FKs)
  src/
    ai/                  AIProvider interface, Gemini + Mock providers, Zod schemas, prompts, budget metering
    db/                  pg pool, migration runner, repositories
    http/                auth/session, routes (trips, media, search, strategist, ideas, trends, account)
    integrations/google/ OAuth + Photos Picker API client
    jobs/                BullMQ queues, workers, processors (ingest, process, analyze)
    media/               FFmpeg tooling (probe, scenes/motion, sampling, proxies), segment validation
    providers/media/     MediaProvider abstraction (Google Photos, upload; add Drive or Dropbox here)
    search/              hybrid semantic search
    storage/             ObjectStorage (local disk, S3/R2)
    strategist/          catalog, grounding, scoring, orchestration
    trends/              TrendProvider abstraction, evergreen dataset, Instagram Graph provider
  tests/                 vitest unit + integration tests
client/src/
  components/            app shell, auth, UI kit, media (thumb, clip player, detail), idea card
  pages/                 dashboard, trips, trip workspace, library, strategist, ideas, idea, trends, settings
  lib/                   typed API client, types, hooks, formatting
```
