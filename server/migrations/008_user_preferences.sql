-- UI P1: first-run answers that set visible defaults (where the user posts, how often)
ALTER TABLE users
  ADD COLUMN preferences jsonb NOT NULL DEFAULT '{}';
