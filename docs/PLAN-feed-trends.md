# Plan: Trends from your own feed

_Status: proposal · 2026-12-15_

## 1. Goal

Part-time creators don't have time to study their feed. TripTale should tell them **what is working right now in the content they actually consume**, then turn it into ready-to-make ideas built from their own photos and videos: clips, POV, hooks, captions, hashtags.

The "media → ideas" half already exists (Phases 1–3: analysis, trend requirements, recipe compiler). This plan adds the missing input: a **per-user trend signal grounded in the user's own feed**.

## 2. Constraints (why the design looks like this)

| Fact | Consequence |
|---|---|
| Instagram has no API for a user's home feed, Reels tab or Explore. Basic Display API was shut down Dec 2024. | We can't "read the feed". We reconstruct it from data the user owns and gives us. |
| Logging in as the user / scraping breaks Instagram's terms and gets accounts banned. | Never. Same rule as today ("TripTale never scrapes"). |
| "Download your information" (Accounts Center) gives the user a ZIP/JSON of their activity: videos watched, posts viewed, likes, saves, inferred topics, … | This is our primary feed signal. **File names and schemas must be verified on a real export** (Phase F0); Meta changes them. |
| Business Discovery API returns public metrics of Business/Creator accounts by username (already used by the admin radar). | Lets us measure what's *outperforming* among the creators a user watches. Personal accounts are invisible to it. |
| Business Discovery and hashtag search need Meta **app review / advanced access** for users without a role on the app, and are rate-limited per token. | Creator scans must be shared across users (one cache) and budgeted. Until approved, feature works for app testers only. |
| The export contains DMs and other sensitive data. | Parse the ZIP **in the browser**; upload only allowlisted, normalized fields. |

## 3. How it works (end to end)

```
User's Instagram export (ZIP)
   │  parsed in browser, allowlisted files only
   ▼
feed_signals  (watched / viewed / liked / saved → author username, time, link)
   │  aggregate
   ▼
interest profile  (top creators with weights, topics, formats)
   │  creators → shared radar cache
   ▼
radar scan (Business Discovery, shared across users, budgeted)
   │  findOutliers(): posts ≥ 3× the creator's own median
   ▼
feed trends  (per user: Gemini clusters outlier posts into formats + footage requirements)
   │
   ▼
existing pipeline: requirements check against the trip → strategist → recipe compiler
   │
   ▼
"From your feed" ideas + weekly digest
```

## 4. Phases

### F0. Verification spike (1–2 days, no product code)

- Request a real Instagram export (JSON format) from 2–3 accounts. Document which files exist, their schemas, how far back they go, and whether they include author usernames and post URLs. Write fixtures (anonymized) to `server/tests/fixtures/ig-export/`.
- Confirm Business Discovery limits for our token and what `view_count` returns for Reels in the current Graph version.
- Confirm what the Instagram Messaging API webhook delivers when a user shares a Reel by DM (needed only for F4).
- **Exit:** a short note in this doc listing the files we'll read. If the export lacks author usernames for watched videos, F1 falls back to likes/saves (which do carry them) and we re-scope.

### F1. Feed import

**Client**
- New page **Your feed** (sidebar): instructions with screenshots for requesting the export, a drop zone for the ZIP.
- Parse with a ZIP library in the browser (e.g. `fflate`), read only allowlisted paths, normalize to `{ kind, authorUsername, url, occurredAt }`, upload in batches. Show "What we read / what we ignore" before uploading.

**Server**
- Migration `005_feed_signals.sql`:
  - `feed_imports (id, user_id, source 'ig_export', file_summary jsonb, signal_count, range_start, range_end, created_at)`
  - `feed_signals (id, user_id, import_id, kind 'watched'|'viewed'|'liked'|'saved'|'shared', author_username, url, occurred_at)` unique on `(user_id, kind, url, occurred_at)` so re-imports are idempotent
  - `feed_topics (user_id, topic, source)` from Instagram's inferred topics, if present
- `server/src/feed/` module: `exportSchema.ts` (Zod for the normalized payload), `feedService.ts` (ingest, aggregate), `interestProfile.ts` (pure function: creator weights with recency decay; saved > shared > liked > watched > viewed).
- Routes `POST /api/feed/imports`, `GET /api/feed/profile`, `DELETE /api/feed` (wipes all feed data). Account deletion cascades.
- **Done when:** a user imports an export and sees their top creators and topics; re-importing doesn't duplicate; deleting removes everything.

### F2. Per-user creator radar

- Turn `radar_creators` into a **shared cache** used by everyone: add `source 'admin'|'feed'`, `priority`, `next_scan_at`. Admin-curated creators stay as they are.
- New `user_creator_interest (user_id, creator_id, weight, source, updated_at)` linking users to the creators they consume.
- Scheduler (existing `radar-scan` job): scan creators ordered by summed user weight and staleness, within a per-day call budget (`RADAR_DAILY_CALL_BUDGET`). Personal/unavailable accounts are marked `unavailable` and skipped for 30 days.
- Reuse `findOutliers()` unchanged.
- **Done when:** after an import, the user's top creators get scanned within a day and their outlier posts appear on **Your feed → Working now**, with the creator, the ratio ("4.2× their usual views") and a link to the post.

### F3. Feed trends → ideas

- Gemini pass over a user's recent outlier posts (caption, type, timing, hashtags, creator niche) → cluster into **formats** with hook pattern, structure, pacing, text pattern and **footage requirements** (same `TrendRequirementsSchema` as admin trends). Zod-validated; mock provider for tests.
- Store as `trends` rows with `user_id = <user>`, new kind `feed` (migration widens the CHECK), `evidence` = the outlier posts, `expires_at` = 14 days. Never labelled "verified"; label in UI: **"From your feed"**.
- `trendsForTrip()` includes the user's active feed trends alongside global ones; strategist scoring gives a modest boost to feed trends (explainable line in the score breakdown).
- Audio: only marked "trending" if a verified trend supplies it (existing rule).
- **Done when:** running the strategist on a trip produces ideas tagged "From your feed", each with recipe, clips from the user's media, and the evidence behind the trend.

### F4. Share-to-TripTale (optional, after app review)

- Instagram Messaging webhook on a TripTale business account. User links their Instagram once by DMing a one-time code shown in the app.
- Each Reel they share to the bot becomes a `feed_signals` row with kind `shared` (highest weight) and, if the author is a Business/Creator account, queues a priority radar scan.
- Gives a **live** signal between exports.

### F5. Weekly digest

- "This week in your feed": top 3–5 feed trends and the best matching idea from their latest trip. In-app first; email later.
- Nudge to re-import the export monthly (the data goes stale).

## 5. Out of scope (for now)

- Scraping, browser extensions that read the feed, session-cookie tools.
- Screen-recording analysis of the feed (possible later; clunky UX, lower precision).
- Downloading other creators' videos for analysis. We use metadata and captions only.
- TikTok/YouTube. Good follow-ups: TikTok Creative Center trends, YouTube Data API most-popular, as a separate `TrendProvider`.

## 6. Testing

- Unit: export normalizer against F0 fixtures (incl. missing/renamed files), interest-profile weighting and decay, scan prioritization and budget, feed-trend Zod schema.
- Integration: import → profile → (mocked Business Discovery) scan → feed trend → strategist idea tagged "From your feed". Delete-feed and delete-account cascades.
- Privacy test: uploading a payload with non-allowlisted fields is rejected.

## 7. Risks

| Risk | Mitigation |
|---|---|
| Export format changes or lacks usernames | F0 fixtures; tolerant parser that reports unknown files; fall back to likes/saves |
| App review not granted for Business Discovery | Works for testers meanwhile; feed import + topics still give an interest profile, matched against admin trends and evergreen formats |
| Rate limits with many users | Shared creator cache, prioritized scans, daily budget |
| Most watched accounts are personal (invisible to the API) | Show coverage ("we could measure 34 of your 60 creators"); weight remaining signals |
| Export is stale after a few weeks | Freshness labels, monthly re-import nudge, F4 for live signal |

## 8. Open questions

1. Is the target niche still travel only, or any niche the user consumes? (Affects the format clustering prompt and evergreen set.)
2. Should feed trends from many users be pooled anonymously into the global library (e.g. "rising among travel creators"), or stay strictly private?
3. Is F4 (DM bot) worth a second Meta review, or do we wait for F1–F3 usage first?
