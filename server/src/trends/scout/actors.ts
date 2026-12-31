import { env } from '../../config/env.js';
import { normalizeReels } from './normalizers/reels.js';
import { normalizeTrendingAudio } from './normalizers/trendingAudio.js';
import type { NormalizeResult, ScanContext, ScoutAudio, ScoutKind, ScoutReel } from './types.js';

/**
 * Registry of the Apify actors the scout uses. Actor IDs come from env so a broken actor can be swapped
 * without a deploy (a swapped actor may also need its normalizer's candidate fields extended).
 *
 * UNVERIFIED (phase S0): each `buildInput` is a guess at the actor's input schema. Check the "Input"
 * tab of each actor's Store page and adjust before enabling the scout. Never add an input that takes
 * Instagram logins, cookies or session IDs.
 */
export interface ActorSpec<T> {
  key: ScoutKind;
  actorId: () => string;
  buildInput: (ctx: ScanContext, maxItems: number) => Record<string, unknown>;
  normalize: (items: unknown[], ctx: ScanContext) => NormalizeResult<T>;
}

export const trendingAudioActor: ActorSpec<ScoutAudio> = {
  key: 'trending_audio',
  actorId: () => env.SCOUT_ACTOR_TRENDING_AUDIO,
  buildInput: (ctx, maxItems) => ({ country: ctx.country, maxItems, includeExampleReels: true }),
  normalize: normalizeTrendingAudio,
};

export const trendingReelsActor: ActorSpec<ScoutReel> = {
  key: 'trending_reels',
  actorId: () => env.SCOUT_ACTOR_TRENDING_REELS,
  buildInput: (ctx, maxItems) => ({ country: ctx.country, maxItems }),
  normalize: (items, ctx) => normalizeReels(items, 'trending', ctx),
};

export const reelsSearchActor: ActorSpec<ScoutReel> = {
  key: 'reels_search',
  actorId: () => env.SCOUT_ACTOR_REELS_SEARCH,
  buildInput: (ctx, maxItems) => ({ query: ctx.keyword, searchQueries: ctx.keyword ? [ctx.keyword] : [], maxItems }),
  normalize: (items, ctx) => normalizeReels(items, 'search', ctx),
};

export const ACTORS = {
  trending_audio: trendingAudioActor,
  trending_reels: trendingReelsActor,
  reels_search: reelsSearchActor,
} as const;
