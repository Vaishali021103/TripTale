-- Phase 3: Instagram recipes (compiled, validated plans for each idea)

ALTER TABLE content_ideas
  -- kind, target/total duration, audio, hook variants, alt caption, hashtag tiers, loop, compiler notes
  ADD COLUMN recipe jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN warnings text[] NOT NULL DEFAULT '{}';

ALTER TABLE idea_clips
  ADD COLUMN duration_sec double precision,
  ADD COLUMN on_screen_text text,
  ADD COLUMN text_position text,        -- top | center | bottom
  ADD COLUMN transition text,
  ADD COLUMN sticker jsonb,             -- Stories: { type, prompt, options }
  ADD COLUMN crop jsonb,                -- { target: '9x16'|'4x5', score, safe, center, axis }
  ADD COLUMN warning text;
