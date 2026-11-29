-- TripTale initial schema
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE,
  name          text NOT NULL DEFAULT '',
  avatar_url    text,
  google_sub    text UNIQUE,
  ai_budget_tokens_daily integer,           -- per-user override of AI_DAILY_TOKEN_BUDGET
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash    text PRIMARY KEY,           -- sha256 of the cookie token; raw token never stored
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at    timestamptz NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions(user_id);

-- OAuth state for the authorization-code flow (CSRF protection, short-lived)
CREATE TABLE oauth_states (
  state         text PRIMARY KEY,
  user_id       uuid REFERENCES users(id) ON DELETE CASCADE,
  purpose       text NOT NULL,              -- 'login' | 'photos'
  return_to     text,
  code_verifier text NOT NULL,              -- PKCE
  expires_at    timestamptz NOT NULL
);

CREATE TABLE oauth_connections (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider          text NOT NULL,          -- 'google'
  provider_account_email text,
  scopes            text[] NOT NULL DEFAULT '{}',
  access_token_enc  text,
  refresh_token_enc text,
  access_expires_at timestamptz,
  status            text NOT NULL DEFAULT 'active', -- active | needs_reauth | revoked
  last_error        text,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);

CREATE TABLE trips (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          text NOT NULL,
  destination   text NOT NULL DEFAULT '',
  description   text NOT NULL DEFAULT '',
  start_date    date,
  end_date      date,
  album_url     text,                       -- user-supplied reference; never fetched/scraped
  cover_media_id uuid,
  ai_summary    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX trips_user_idx ON trips(user_id, created_at DESC);

CREATE TABLE media_sources (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id             uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id             uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider            text NOT NULL,        -- 'google_photos' | 'upload'
  status              text NOT NULL,        -- awaiting_selection | importing | imported | expired | failed
  external_session_id text,
  picker_uri          text,
  picker_expires_at   timestamptz,
  poll_interval_ms    integer,
  items_discovered    integer NOT NULL DEFAULT 0,
  error               text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX media_sources_trip_idx ON media_sources(trip_id);

CREATE TABLE media_items (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id          uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_id        uuid REFERENCES media_sources(id) ON DELETE SET NULL,
  provider         text NOT NULL,
  source_media_id  text NOT NULL,
  filename         text NOT NULL,
  media_type       text NOT NULL CHECK (media_type IN ('photo','video')),
  mime_type        text NOT NULL,
  file_size        bigint,
  width            integer,
  height           integer,
  duration_sec     double precision,
  fps              double precision,
  has_audio        boolean,
  captured_at      timestamptz,
  content_hash     text,
  duplicate_of     uuid REFERENCES media_items(id) ON DELETE SET NULL,
  thumbnail_key    text,
  preview_key      text,
  staging_key      text,                    -- upload provider: original awaiting processing
  status           text NOT NULL DEFAULT 'pending',          -- pending | processing | ready | failed | duplicate
  analysis_status  text NOT NULL DEFAULT 'pending',          -- pending | queued | analyzing | analyzed | failed | skipped
  analysis_version integer,
  attempts         integer NOT NULL DEFAULT 0,
  error            text,
  source_metadata  jsonb NOT NULL DEFAULT '{}',
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  UNIQUE (trip_id, provider, source_media_id)
);
CREATE INDEX media_items_trip_idx ON media_items(trip_id, media_type);
CREATE INDEX media_items_status_idx ON media_items(trip_id, status, analysis_status);
CREATE INDEX media_items_hash_idx ON media_items(trip_id, content_hash);

CREATE TABLE media_analyses (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id            uuid NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
  trip_id             uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  analysis_version    integer NOT NULL,
  provider            text NOT NULL,
  model               text NOT NULL,
  is_mock             boolean NOT NULL DEFAULT false,
  description         text NOT NULL,
  category            text NOT NULL,
  tags                text[] NOT NULL DEFAULT '{}',
  location_name       text,
  location_confidence real,
  location_basis      text NOT NULL DEFAULT 'none',  -- visible_evidence | trip_context_assumption | none
  visual_quality      text NOT NULL,                 -- low | medium | high
  aesthetic_score     smallint NOT NULL,             -- 0-100
  opening_shot_score  smallint NOT NULL,             -- 0-100
  content_potential   text[] NOT NULL DEFAULT '{}',
  transcript          text,
  data                jsonb NOT NULL,                -- full validated model output
  search_document     text NOT NULL DEFAULT '',
  search_tsv          tsvector GENERATED ALWAYS AS (to_tsvector('english', search_document)) STORED,
  embedding           vector(768),
  created_at          timestamptz NOT NULL DEFAULT now(),
  UNIQUE (media_id, analysis_version)
);
CREATE INDEX media_analyses_trip_idx ON media_analyses(trip_id);
CREATE INDEX media_analyses_tsv_idx ON media_analyses USING gin(search_tsv);
CREATE INDEX media_analyses_embedding_idx ON media_analyses USING hnsw (embedding vector_cosine_ops);

CREATE TABLE video_segments (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id         uuid NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
  trip_id          uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  analysis_id      uuid NOT NULL REFERENCES media_analyses(id) ON DELETE CASCADE,
  start_sec        double precision NOT NULL CHECK (start_sec >= 0),
  end_sec          double precision NOT NULL,
  description      text NOT NULL,
  potential        text[] NOT NULL DEFAULT '{}',
  shot_type        text,
  camera_movement  text,
  quality_score    smallint NOT NULL,
  tags             text[] NOT NULL DEFAULT '{}',
  search_document  text NOT NULL DEFAULT '',
  search_tsv       tsvector GENERATED ALWAYS AS (to_tsvector('english', search_document)) STORED,
  embedding        vector(768),
  created_at       timestamptz NOT NULL DEFAULT now(),
  CHECK (end_sec > start_sec)
);
CREATE INDEX video_segments_media_idx ON video_segments(media_id, start_sec);
CREATE INDEX video_segments_trip_idx ON video_segments(trip_id);
CREATE INDEX video_segments_tsv_idx ON video_segments USING gin(search_tsv);
CREATE INDEX video_segments_embedding_idx ON video_segments USING hnsw (embedding vector_cosine_ops);

CREATE TABLE processing_events (
  id          bigserial PRIMARY KEY,
  trip_id     uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  media_id    uuid REFERENCES media_items(id) ON DELETE CASCADE,
  stage       text NOT NULL,       -- ingest | process | analyze | embed | strategist
  level       text NOT NULL DEFAULT 'info',
  message     text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX processing_events_trip_idx ON processing_events(trip_id, created_at DESC);

CREATE TABLE ai_usage (
  id             bigserial PRIMARY KEY,
  user_id        uuid REFERENCES users(id) ON DELETE CASCADE,
  trip_id        uuid REFERENCES trips(id) ON DELETE SET NULL,
  operation      text NOT NULL,
  provider       text NOT NULL,
  model          text NOT NULL,
  input_tokens   integer NOT NULL DEFAULT 0,
  output_tokens  integer NOT NULL DEFAULT 0,
  total_tokens   integer NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_usage_user_idx ON ai_usage(user_id, created_at DESC);

CREATE TABLE trends (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           uuid REFERENCES users(id) ON DELETE CASCADE,  -- NULL = shared/global
  kind              text NOT NULL CHECK (kind IN ('verified','evergreen','ai_concept')),
  slug              text,
  title             text NOT NULL,
  description       text NOT NULL,
  category          text NOT NULL,
  format            text NOT NULL DEFAULT 'reel',
  hook_examples     text[] NOT NULL DEFAULT '{}',
  structure         text,
  destinations      text[] NOT NULL DEFAULT '{}',
  tags              text[] NOT NULL DEFAULT '{}',
  source_provider   text NOT NULL,            -- evergreen_dataset | user_verified | instagram_graph | ...
  source_url        text,
  evidence          jsonb NOT NULL DEFAULT '{}',
  discovered_at     timestamptz NOT NULL DEFAULT now(),
  last_verified_at  timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX trends_slug_idx ON trends(source_provider, slug) WHERE slug IS NOT NULL;
CREATE INDEX trends_kind_idx ON trends(kind, last_verified_at DESC);

CREATE TABLE strategist_runs (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id               uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id               uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status                text NOT NULL DEFAULT 'queued',  -- queued | running | completed | failed
  provider              text,
  model                 text,
  is_mock               boolean NOT NULL DEFAULT false,
  summary               text,
  content_gaps          jsonb NOT NULL DEFAULT '[]',
  hidden_gems           jsonb NOT NULL DEFAULT '[]',
  live_trends_available boolean NOT NULL DEFAULT false,
  trend_ids             uuid[] NOT NULL DEFAULT '{}',
  dropped_references    integer NOT NULL DEFAULT 0,       -- ungrounded clips removed by validation
  error                 text,
  created_at            timestamptz NOT NULL DEFAULT now(),
  completed_at          timestamptz
);
CREATE INDEX strategist_runs_trip_idx ON strategist_runs(trip_id, created_at DESC);

CREATE TABLE content_ideas (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id          uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id          uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  run_id           uuid REFERENCES strategist_runs(id) ON DELETE SET NULL,
  title            text NOT NULL,
  category         text NOT NULL,
  format           text NOT NULL,             -- reel | carousel | post | story | series
  concept          text NOT NULL,
  hook             text NOT NULL,
  pov              text,
  caption          text NOT NULL,
  hashtags         text[] NOT NULL DEFAULT '{}',
  audio_suggestion text,
  trend_id         uuid REFERENCES trends(id) ON DELETE SET NULL,
  trend_kind       text NOT NULL DEFAULT 'ai_concept',  -- verified | evergreen | ai_concept
  reasoning        text NOT NULL,
  score            smallint NOT NULL,
  score_breakdown  jsonb NOT NULL,
  series_parts     jsonb,
  sections         text[] NOT NULL DEFAULT '{}',        -- e.g. hidden_gem
  status           text NOT NULL DEFAULT 'new',         -- new | saved | planned | completed | dismissed
  is_favorite      boolean NOT NULL DEFAULT false,
  is_mock          boolean NOT NULL DEFAULT false,
  history          jsonb NOT NULL DEFAULT '[]',         -- previous hooks/captions/POVs
  search_tsv       tsvector GENERATED ALWAYS AS (
                     to_tsvector('english', title || ' ' || concept || ' ' || hook || ' ' || caption)) STORED,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX content_ideas_trip_idx ON content_ideas(trip_id, score DESC);
CREATE INDEX content_ideas_user_idx ON content_ideas(user_id, status);
CREATE INDEX content_ideas_tsv_idx ON content_ideas USING gin(search_tsv);

CREATE TABLE idea_clips (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  idea_id     uuid NOT NULL REFERENCES content_ideas(id) ON DELETE CASCADE,
  media_id    uuid NOT NULL REFERENCES media_items(id) ON DELETE CASCADE,
  segment_id  uuid REFERENCES video_segments(id) ON DELETE SET NULL,
  position    smallint NOT NULL,
  start_sec   double precision,
  end_sec     double precision,
  role        text,
  note        text,
  CHECK (start_sec IS NULL OR end_sec > start_sec)
);
CREATE INDEX idea_clips_idea_idx ON idea_clips(idea_id, position);
