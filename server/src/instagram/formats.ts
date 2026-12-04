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

export const TRANSITIONS = ['cut', 'beat_cut', 'match_cut', 'whip', 'fade', 'none'] as const;
export type Transition = (typeof TRANSITIONS)[number];

/** Story stickers TripTale suggests (all are standard Instagram Story stickers). */
export const STICKERS = ['poll', 'question', 'quiz', 'slider', 'countdown', 'location', 'music', 'link'] as const;
export type StickerType = (typeof STICKERS)[number];

/** Defaults when a trend or the model gives no target length. */
export const DEFAULT_REEL_SEC = { min: 7, max: 30 };
export const STORY_FRAME_DEFAULT_SEC = 7;

/**
 * Crop math overrides the model's format guesses: a shot whose subject a 9:16 crop would cut is not a Reel or
 * Story shot, and one a 4:5 crop would cut is not a carousel/grid shot. Unknown crop scores keep the guess.
 */
export function reconcileFormatFit(fits: string[], crop9x16: number | null, crop4x5: number | null, min = 70): string[] {
  const vertical = new Set(['reel_hook', 'reel_broll', 'reel_payoff', 'pov_shot', 'story_frame']);
  const feed = new Set(['carousel_cover', 'carousel_slide', 'grid_post']);
  return fits.filter((f) => !((vertical.has(f) && crop9x16 !== null && crop9x16 < min) || (feed.has(f) && crop4x5 !== null && crop4x5 < min)));
}
