-- Phase 1: Instagram shot intelligence + Google Photos preview retention

ALTER TABLE media_analyses
  ADD COLUMN hook_strength smallint,
  ADD COLUMN crop_9x16 smallint,          -- 0-100: share of the main subject kept by the best 9:16 crop
  ADD COLUMN crop_4x5 smallint,           -- same for 4:5 (carousel / feed)
  ADD COLUMN text_space text,
  ADD COLUMN emotion text,
  ADD COLUMN format_fit text[] NOT NULL DEFAULT '{}',
  ADD COLUMN subject_box jsonb;

ALTER TABLE video_segments
  ADD COLUMN hook_strength smallint,
  ADD COLUMN crop_9x16 smallint,
  ADD COLUMN energy text,                 -- static | gentle | dynamic, measured locally by FFmpeg
  ADD COLUMN loopable boolean,
  ADD COLUMN subject_box jsonb;

-- Google Photos derivatives are deleted after PREVIEW_RETENTION_DAYS; analysis and IDs stay.
-- Retention counts from when previews were generated, so a re-picked item gets a fresh window.
ALTER TABLE media_items
  ADD COLUMN previews_expired_at timestamptz,
  ADD COLUMN previews_created_at timestamptz;
UPDATE media_items SET previews_created_at = updated_at WHERE preview_key IS NOT NULL OR thumbnail_key IS NOT NULL;

CREATE INDEX media_analyses_hook_idx ON media_analyses(trip_id, hook_strength DESC);
CREATE INDEX media_items_retention_idx ON media_items(provider, previews_created_at) WHERE thumbnail_key IS NOT NULL OR preview_key IS NOT NULL;
