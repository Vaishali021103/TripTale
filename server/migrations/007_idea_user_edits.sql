-- UI P0: record which creative fields the user wrote themselves, and let users trim a clip
-- while keeping the AI's pick so it can be restored.

ALTER TABLE content_ideas
  -- 'hook' | 'caption' | 'pov' values currently holding the user's own text (not AI output)
  ADD COLUMN edited_fields text[] NOT NULL DEFAULT '{}';

ALTER TABLE idea_clips
  -- the AI's original range and on-screen time; NULL while the clip is untouched
  ADD COLUMN ai_start_sec double precision,
  ADD COLUMN ai_end_sec double precision,
  ADD COLUMN ai_duration_sec double precision;
