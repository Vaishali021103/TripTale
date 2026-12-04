-- Phase 2: admin-curated trend library with footage requirements, and the creator radar

ALTER TABLE users ADD COLUMN role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'));

ALTER TABLE trends
  ADD COLUMN status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('suggested', 'draft', 'active', 'archived')),
  -- What footage a trip needs for this format (see src/trends/requirements.ts)
  ADD COLUMN requirements jsonb NOT NULL DEFAULT '{}',
  -- { kind: 'trending_sound' | 'vibe', title, artist, igAudioId, url, note }
  ADD COLUMN audio jsonb,
  ADD COLUMN example_urls text[] NOT NULL DEFAULT '{}',
  ADD COLUMN pacing text,
  ADD COLUMN text_pattern text,
  -- Verified trends stop being offered after this date unless re-verified
  ADD COLUMN expires_at timestamptz,
  ADD COLUMN created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN review_note text;

-- Trends users added themselves become suggestions for an admin to review (admin-curated library)
UPDATE trends SET status = 'suggested' WHERE source_provider = 'user_verified';

CREATE INDEX trends_status_idx ON trends(status, kind);

-- Creators the admin watches through the Instagram Business Discovery API
CREATE TABLE radar_creators (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username         text NOT NULL UNIQUE,
  niche            text NOT NULL DEFAULT 'travel',
  active           boolean NOT NULL DEFAULT true,
  followers_count  integer,
  media_count      integer,
  baseline_metric  text,                    -- 'views' | 'likes': what the median is computed on
  baseline_median  double precision,
  last_checked_at  timestamptz,
  last_error       text,
  added_by         uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE radar_posts (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id         uuid NOT NULL REFERENCES radar_creators(id) ON DELETE CASCADE,
  ig_media_id        text NOT NULL UNIQUE,
  permalink          text,
  caption            text,
  media_product_type text,
  media_type         text,
  posted_at          timestamptz,
  like_count         integer,
  comments_count     integer,
  view_count         integer,
  outlier_ratio      double precision,      -- metric / creator's median
  is_outlier         boolean NOT NULL DEFAULT false,
  status             text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'converted', 'ignored')),
  trend_id           uuid REFERENCES trends(id) ON DELETE SET NULL,
  first_seen_at      timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX radar_posts_queue_idx ON radar_posts(is_outlier, status, outlier_ratio DESC);
