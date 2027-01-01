# Trend scout fixtures: SYNTHETIC, NOT REAL ACTOR OUTPUT

Every `synthetic-*.json` file here was **written by hand** to exercise the normalizers. None of it came
from a real Apify run. Field names are guesses at what the shortlisted actors return. Sound IDs,
shortcodes and usernames are made up.

Phase S0 in `docs/PLAN-apify-trend-scout.md` replaces these files:

1. Do one manual run of each chosen actor from the Apify console (logged-out actors only).
2. Save about 20 items per actor as `<actor-key>.json` (for example `trending-audio.json`), with
   usernames and captions anonymized.
3. Point the normalizer tests (`tests/unit/scout.test.ts`) at the real files and fix any normalizer
   whose candidate field list misses the real names.
4. Delete the synthetic files once real fixtures cover the same cases.

| File | Imitates | Notes |
|---|---|---|
| `synthetic-trending-audio-flat.json` | camelCase, flat items | 2 invalid items (no ID, no title) and 1 duplicate |
| `synthetic-trending-audio-nested.json` | snake_case, sound nested under `music`, counts as "12.3K" strings, example Reels as URLs | country taken from the item |
| `synthetic-reels.json` | Reel items in two naming styles | 1 invalid item (no shortcode) |
