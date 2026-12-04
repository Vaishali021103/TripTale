/**
 * Instagram format facts used across TripTale. Verified in Phase 0 (Dec 2026) from third-party
 * references; re-check before launch because Instagram changes these often.
 */
export const INSTAGRAM = {
  /** Hashtags allowed per post/Reel since Dec 2025 (previously 30). */
  maxHashtags: 5,
  maxCaptionChars: 2200,
  maxCarouselItems: 20,
  storyFrameMaxSec: 60,
  /** Reels may be longer, but only those under 3 minutes are recommended to non-followers. */
  reelRecommendMaxSec: 180,
  aspect: {
    reel: 9 / 16,
    story: 9 / 16,
    carousel: 4 / 5,
    square: 1,
  },
} as const;

export type CropTarget = '9x16' | '4x5';

export const CROP_ASPECT: Record<CropTarget, number> = { '9x16': 9 / 16, '4x5': 4 / 5 };

/** Formats a shot can serve; the AI picks from these, the recipe engine (Phase 3) consumes them. */
export const FORMAT_FITS = [
  'reel_hook',
  'reel_broll',
  'reel_payoff',
  'pov_shot',
  'story_frame',
  'carousel_cover',
  'carousel_slide',
  'grid_post',
] as const;
export type FormatFit = (typeof FORMAT_FITS)[number];

export const EMOTIONS = ['joy', 'awe', 'calm', 'funny', 'romantic', 'adventure', 'nostalgic', 'neutral'] as const;
export const TEXT_SPACES = ['top', 'bottom', 'left', 'right', 'none'] as const;
