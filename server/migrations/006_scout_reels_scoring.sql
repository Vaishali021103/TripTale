-- Trend scout phase S2: travel relevance and in-run velocity ranking for scouted Reels

ALTER TABLE scout_reels
  -- keyword-search source, travel hashtags or travel words in the caption (Gemini tagging comes in S3)
  ADD COLUMN is_travel boolean NOT NULL DEFAULT false,
  -- velocity / median velocity of the run it was last seen in (1 = typical for that run)
  ADD COLUMN velocity_rel double precision;

CREATE INDEX scout_reels_travel_idx ON scout_reels(is_travel, status, viral_ratio DESC);
CREATE INDEX scout_runs_finished_idx ON scout_runs(finished_at);
