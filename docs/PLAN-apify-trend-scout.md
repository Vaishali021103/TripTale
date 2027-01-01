# Plan: Trend scout with Apify actors (admin-only)

_Status: proposal · 2026-12-31 · related: [PLAN-feed-trends.md](PLAN-feed-trends.md), [research report](../reports/Trending%20Reel%20idea%20sources.md)_

## 1. Goal and boundaries

Give the TripTale admin a weekly, low-cost feed of **what is going viral on Instagram right now**: trending Reels by country, rising audio, and the most-viewed Reels for travel keywords. The admin turns the best of it into trends in the existing library.

Rules this design keeps:

| Rule | How |
|---|---|
| End users never see scraped data directly | Scout results only become **draft** trends; an admin reviews, writes up and publishes them. Users see the published trend, its format and requirements, not the raw scraped rows. |
| TripTale itself doesn't scrape | We call third-party Apify actors that run logged-out. We never pass Instagram logins or cookies, and never pick actors that need them. |
| Off by default | `SCOUT_ENABLED=false`. Nothing runs without a token, an explicit flag, and a budget. |
| Hard cost cap | Per-run `maxTotalChargeUsd` plus a monthly budget enforced by TripTale. |
| Minimal data | Store metrics, permalinks, captions, hashtags and audio. No video downloads, no follower lists, no data about non-creators. Raw rows expire after 60 days. |
| Separate from Meta credentials | Different env vars and module; the scout never touches the Graph API token, so a problem with one doesn't affect the other. |

**Known risk (accepted by the product owner, not by this code):** these actors scrape Instagram, which is against Instagram's terms. *Meta v. Bright Data* (2024) favoured logged-out scraping, but it's a single district-court ruling. Keep the feature admin-only, easy to switch off, and documented in the README.

## 2. Which actors

Shortlist from the research. Prices are from search results (Dec 2026) and must be checked on each actor's Store page.

| Need | First choice | Backup | Price (approx.) |
|---|---|---|---|
| Trending Reels by country | `instagram-data-api/instagram-trending-reels-scraper` | `agentx/instagram-trending-scraper` (35 locales; "country" is language only) | $1.30–$2.93 / 1,000 Reels |
| Trending audio by country | `seemuapps/instagram-trending-reels-audio` (Reel counts, growth, trending flag, example Reels) | `automation-lab/instagram-trending-reels-audio`, `s_actors/instagram-trending-audio` | $1.60–$5 / 1,000 sounds |
| Viral Reels for a keyword (e.g. "bali travel") | `memo23/instagram-reels-search-scraper` | `data-slayer/instagram-search-reels` | check Store |

Before wiring an actor, the admin checks on the Store page: rating, runs and users in the last 30 days, last build date, open issues, and that it needs **no login or cookies**. Actor IDs live in env vars so a broken actor can be swapped without a deploy.

Expected cost at the default settings (3 countries, 6 keywords, weekly): about 300 Reels + 150 sounds + 300 search results a week ≈ **$2–4 a month**.

**Monid** routes to the same Apify actors behind one wallet. Use Apify directly (one hop fewer, Apify's own run logs and cost caps). The `ScoutBackend` interface below lets Monid be added later if wanted.

## 3. Architecture

```
maintenance queue (weekly "scout-scan", or admin "Run now")
   │  budget check
   ▼
ApifyClient ──► POST /v2/acts/{actor}/runs  (input + maxTotalChargeUsd)
   │            poll run status → GET /v2/datasets/{id}/items
   ▼
per-actor normalizer (Zod, tolerant)  ──►  ScoutReel / ScoutAudio
   ▼
scout_reels, scout_audio_snapshots  (upsert, dedupe by shortcode / audio id)
   ▼
scoring: viral ratio, velocity, audio growth
   ▼
clusterer (Gemini; mock in tests) ──► draft trends (source_provider = 'apify_scout', evidence = rows)
   ▼
Trend admin ▸ Scout tab: candidates, rising audio, drafts → review → publish (existing flow)
```

### New module `server/src/trends/scout/`

| File | Responsibility |
|---|---|
| `apifyClient.ts` | Start run, poll, fetch dataset items, abort on timeout. Token from `APIFY_TOKEN`, never logged. Retries with backoff on 429/5xx. |
| `actors.ts` | Registry: `{ key: 'trending_reels' | 'trending_audio' | 'reels_search', actorId (env), buildInput(params), normalize(item) }`. |
| `normalizers/*.ts` | One per actor. Zod `safeParse` per item; bad items are counted and skipped, never fail the run. Map each actor's field names (`plays`/`videoPlayCount`/`view_count`, `musicInfo`/`audio`) onto one shape. |
| `scoutService.ts` | `runScan(kind, params)`, budget guard, persistence, scoring, calls the clusterer. |
| `scoring.ts` | Pure functions (unit-tested). |
| `clusterer.ts` | Groups top Reels per country/keyword into formats with hook pattern, structure, pacing, text pattern and `TrendRequirements`. Reuses the AI provider + Zod schemas. |
| `ScoutBackend.ts` | Interface so Apify can be swapped for Monid or a licensed provider. |

### Normalized shapes

```ts
interface ScoutReel {
  shortcode: string;            // unique key
  permalink: string;
  caption: string | null;
  hashtags: string[];
  creatorUsername: string | null;
  creatorFollowers: number | null;
  plays: number | null;
  likes: number | null;
  comments: number | null;
  durationSec: number | null;
  postedAt: string | null;
  audio: { id: string | null; title: string | null; artist: string | null; isOriginal: boolean | null; trendingFlag: boolean | null } | null;
  context: { source: 'trending' | 'search' | 'audio_example'; country?: string; keyword?: string };
}

interface ScoutAudio {
  audioId: string;
  title: string;
  artist: string | null;
  country: string;
  reelCount: number | null;
  trendingFlag: boolean | null;
  exampleShortcodes: string[];
}
```

### Migration `005_trend_scout.sql`

- `scout_runs (id, kind, actor_id, input jsonb, apify_run_id, status 'running'|'succeeded'|'failed'|'skipped_budget', items_total, items_valid, cost_usd, started_at, finished_at, error)`
- `scout_reels (id, shortcode UNIQUE, permalink, caption, hashtags text[], creator_username, creator_followers, plays, likes, comments, duration_sec, posted_at, audio_id, audio_title, audio_artist, audio_trending, source, country, keyword, viral_ratio, velocity, first_seen_at, last_seen_at, last_run_id)`
- `scout_audio_snapshots (id, audio_id, title, artist, country, reel_count, trending_flag, run_id, observed_at)` with index `(audio_id, country, observed_at DESC)`; growth = change in `reel_count` between the last two snapshots.
- `scout_reels.trend_id` and a `status 'new'|'reviewed'|'converted'|'ignored'` column, mirroring `radar_posts`.
- `trends.source_provider` already free text; use `'apify_scout'`.

### Scoring

- **Viral ratio** = plays ÷ creator followers. Flag at ≥ 5× (`SCOUT_VIRAL_RATIO`). Falls back to likes when plays are missing.
- **Velocity** = plays ÷ hours since posting, compared within the same run, so a 2-day-old Reel isn't beaten by a 2-month-old one.
- **Rising audio** = reel-count growth since the last snapshot (absolute and %), plus Instagram's trending flag when the actor gives it. New sounds with no history are ranked by the trending flag only.
- **Travel relevance** = keyword source, hashtags matching the destination list, or Gemini tagging the caption as travel. Trending-by-country Reels that aren't travel are kept for audio but not clustered into travel formats.

### Clustering into draft trends

Once per scan, the top N flagged travel Reels (default 40) per country/keyword go to the AI with their captions, hashtags, duration, audio and metrics. It returns up to 6 formats: title, description, hook examples (paraphrased, not copied), structure, pacing, text pattern, `TrendRequirements`, the shortcodes that support it, and a confidence. Output is Zod-validated; formats with fewer than 3 supporting Reels are dropped. Each becomes a `trends` row with `status = 'draft'`, `kind = 'verified'` only after an admin publishes it (existing verify flow sets `last_verified_at` and `expires_at`). Rising audio is attached as `audio: { kind: 'trending_sound', ... }` on the draft so the existing "trending only when verified" rule still holds.

## 4. Configuration

```
SCOUT_ENABLED=false
APIFY_TOKEN=
SCOUT_ACTOR_TRENDING_REELS=instagram-data-api/instagram-trending-reels-scraper
SCOUT_ACTOR_TRENDING_AUDIO=seemuapps/instagram-trending-reels-audio
SCOUT_ACTOR_REELS_SEARCH=memo23/instagram-reels-search-scraper
SCOUT_COUNTRIES=US,GB,IN
SCOUT_KEYWORDS=travel reels,bali travel,europe travel,road trip,solo travel,hidden gems
SCOUT_MAX_ITEMS_PER_RUN=150
SCOUT_MAX_USD_PER_RUN=1
SCOUT_MONTHLY_BUDGET_USD=10
SCOUT_VIRAL_RATIO=5
SCOUT_RETENTION_DAYS=60
```

Added to `config/env.ts` (Zod), `.env.example`, and the startup hint ("Trend scout: off / missing APIFY_TOKEN / enabled").

## 5. Admin API and UI

Routes under the existing `requireAdmin` router:

- `GET /api/admin/scout` — status: enabled, budget used this month, last runs.
- `POST /api/admin/scout/run` `{ kind, countries?, keywords? }` — enqueue a scan (idempotent job id per kind and day).
- `GET /api/admin/scout/reels?status=new&country=&keyword=` and `GET /api/admin/scout/audio?country=`
- `PATCH /api/admin/scout/reels/:id` `{ status }`
- `POST /api/admin/scout/reels/:id/trend` — draft trend from one Reel (like the radar's "Create trend").

Client: a **Scout** tab in Trend admin with three panels: *Viral travel Reels* (thumbnail-free list: creator, plays, ratio, posted, audio, open on Instagram), *Rising audio* (title, artist, country, Reel count, growth), and *Suggested formats* (the AI drafts, linking to their evidence). A budget bar and "Run now" button sit at the top, with the warning text about where the data comes from.

## 6. Phases

| Phase | Scope | Done when |
|---|---|---|
| **S0** | Check the shortlisted actors on the Store; do one manual run of each from the Apify console; save 20 anonymized items per actor as fixtures in `server/tests/fixtures/scout/`. | Fixtures exist; final actor IDs chosen. |
| **S1** | `apifyClient`, actor registry, normalizers, migration, `scout_runs` + budget guard, trending-audio scan end to end, `GET /admin/scout/audio`. | A run stores rising audio for 3 countries and records its cost; a run past the budget is skipped and logged. |
| **S2** | Trending Reels + keyword search scans, `scout_reels`, scoring, weekly `scout-scan` scheduler, retention sweep. | Weekly job fills viral travel Reels with ratios; rows older than 60 days are deleted. |
| **S3** | Clusterer → draft trends, "draft from Reel" route, Scout tab UI. | Admin sees suggested formats with evidence and publishes one; it then appears for users and in strategist ideas. |
| **S4** | Hardening: actor swap via env, alert in admin when an actor's valid-item rate drops below 50% (likely broken), README section on data sources and risk. | Breaking one actor's schema in a test shows the warning and doesn't affect other scans. |

## 7. Tests

- Unit: each normalizer against its fixtures (including missing fields and renamed keys), scoring (ratio, velocity, audio growth), budget guard, clusterer schema with the mock AI provider.
- Integration: mocked Apify HTTP (start → poll → dataset) → rows → draft trend; budget exhaustion; actor returning garbage; admin routes require admin.
- No test ever calls the real Apify API.

## 8. Open questions

1. Which countries and keywords should the default scan cover? (India + US + UK assumed.)
2. Monthly budget ceiling: is $10 right?
3. Should draft formats be auto-published after N days if the admin doesn't act, or always wait for review? (Recommended: always wait.)
