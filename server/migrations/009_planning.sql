-- UI P2: calendar planning and honest dismissals
ALTER TABLE content_ideas
  -- the day the person plans to post it (calendar view); setting it moves the idea to Planned
  ADD COLUMN planned_for date,
  -- why it was dismissed: not_my_style | footage_weak | already_posted | not_now
  ADD COLUMN dismiss_reason text;

CREATE INDEX content_ideas_planned_idx ON content_ideas(user_id, planned_for) WHERE planned_for IS NOT NULL;
