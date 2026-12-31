-- Trend scout (admin-only): runs of third-party Apify actors and what they returned.
-- See docs/PLAN-apify-trend-scout.md. Nothing here is shown to end users directly.

-- One row per actor run, including runs skipped by the budget guard (cost_usd feeds the monthly budget)
CREATE TABLE scout_runs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind          text NOT NULL CHECK (kind IN ('trending_reels', 'trending_audio', 'reels_search')),
  actor_id      text NOT NULL,
  input         jsonb NOT NULL DEFAULT '{}',
  apify_run_id  text,
  status        text NOT NULL DEFAULT 'running'
                  CHECK (status IN ('running', 'succeeded', 'failed', 'skipped_budget')),
  items_total   integer NOT NULL DEFAULT 0,
  items_valid   integer NOT NULL DEFAULT 0,
  cost_usd      numeric(10, 4) NOT NULL DEFAULT 0,
  -- Upper bound reserved for a running run, so concurrent runs can't overshoot the monthly budget
  reserved_usd  numeric(10, 4) NOT NULL DEFAULT 0,
  started_at    timestamptz NOT NULL DEFAULT now(),
  finished_at   timestamptz,
  error         text
);
CREATE INDEX scout_runs_started_idx ON scout_runs(started_at DESC);

-- Viral / trending Reels (filled from phase S2; created now so the schema lands in one migration)
CREATE TABLE scout_reels (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shortcode         text NOT NULL UNIQUE,
  permalink         text NOT NULL,
  caption           text,
  hashtags          text[] NOT NULL DEFAULT '{}',
  creator_username  text,
  creator_followers integer,
  plays             bigint,
  likes             bigint,
  comments          bigint,
  duration_sec      double precision,
  posted_at         timestamptz,
  audio_id          text,
  audio_title       text,
  audio_artist      text,
  audio_trending    boolean,
  source            text NOT NULL CHECK (source IN ('trending', 'search', 'audio_example')),
  country           text,
  keyword           text,
  viral_ratio       double precision,
  velocity          double precision,
  status            text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'converted', 'ignored')),
  trend_id          uuid REFERENCES trends(id) ON DELETE SET NULL,
  first_seen_at     timestamptz NOT NULL DEFAULT now(),
  last_seen_at      timestamptz NOT NULL DEFAULT now(),
  last_run_id       uuid REFERENCES scout_runs(id) ON DELETE SET NULL
);
CREATE INDEX scout_reels_queue_idx ON scout_reels(status, viral_ratio DESC);
CREATE INDEX scout_reels_last_seen_idx ON scout_reels(last_seen_at);

-- One row per sound per country per run; growth = change in reel_count between the last two snapshots
CREATE TABLE scout_audio_snapshots (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  audio_id            text NOT NULL,
  title               text NOT NULL,
  artist              text,
  country             text NOT NULL,
  reel_count          bigint,
  trending_flag       boolean,
  example_shortcodes  text[] NOT NULL DEFAULT '{}',
  run_id              uuid NOT NULL REFERENCES scout_runs(id) ON DELETE CASCADE,
  observed_at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_id, audio_id, country)
);
CREATE INDEX scout_audio_history_idx ON scout_audio_snapshots(audio_id, country, observed_at DESC);
CREATE INDEX scout_audio_observed_idx ON scout_audio_snapshots(observed_at);
