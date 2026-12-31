import { z } from 'zod';
import { CountrySchema } from './normalizers/common.js';

/** One shape for every actor's output (see docs/PLAN-apify-trend-scout.md §3). */

export const ScoutAudioSchema = z.object({
  audioId: z.string().min(1).max(200),
  title: z.string().min(1).max(300),
  artist: z.string().max(300).nullable(),
  country: CountrySchema,
  reelCount: z.number().int().nonnegative().nullable(),
  trendingFlag: z.boolean().nullable(),
  exampleShortcodes: z.array(z.string()).max(20),
});
export type ScoutAudio = z.infer<typeof ScoutAudioSchema>;

export const ScoutReelSchema = z.object({
  shortcode: z.string().min(5).max(64),
  permalink: z.string().url(),
  caption: z.string().nullable(),
  hashtags: z.array(z.string()),
  creatorUsername: z.string().nullable(),
  creatorFollowers: z.number().int().nonnegative().nullable(),
  plays: z.number().int().nonnegative().nullable(),
  likes: z.number().int().nonnegative().nullable(),
  comments: z.number().int().nonnegative().nullable(),
  durationSec: z.number().nonnegative().nullable(),
  postedAt: z.string().nullable(),
  audio: z
    .object({
      id: z.string().nullable(),
      title: z.string().nullable(),
      artist: z.string().nullable(),
      isOriginal: z.boolean().nullable(),
      trendingFlag: z.boolean().nullable(),
    })
    .nullable(),
  context: z.object({
    source: z.enum(['trending', 'search', 'audio_example']),
    country: z.string().optional(),
    keyword: z.string().optional(),
  }),
});
export type ScoutReel = z.infer<typeof ScoutReelSchema>;

export type ScoutKind = 'trending_reels' | 'trending_audio' | 'reels_search';

/** What a scan was asked for; normalizers use it to fill gaps (e.g. the country of a run). */
export interface ScanContext {
  country?: string;
  keyword?: string;
}

export interface NormalizeResult<T> {
  valid: T[];
  invalid: number;
}
