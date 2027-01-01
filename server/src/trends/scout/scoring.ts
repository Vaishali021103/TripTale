/** Pure scoring and budget functions for the trend scout (unit-tested, no I/O). */

export interface AudioGrowth {
  /** Change in Reel count since the previous snapshot; null with no history or missing counts. */
  growth: number | null;
  /** Growth as a percentage of the previous count; null when the previous count is 0 or unknown. */
  growthPct: number | null;
  isNew: boolean;
}

export function audioGrowth(latest: number | null, previous: number | null | undefined): AudioGrowth {
  if (previous === undefined) return { growth: null, growthPct: null, isNew: true };
  if (latest === null || previous === null) return { growth: null, growthPct: null, isNew: false };
  const growth = latest - previous;
  return { growth, growthPct: previous > 0 ? Math.round((growth / previous) * 1000) / 10 : null, isNew: false };
}

export interface RankableAudio {
  growth: number | null;
  growthPct: number | null;
  trendingFlag: boolean | null;
  reelCount: number | null;
}

/**
 * Rising-audio order: sounds with measured growth first (by absolute growth, then %), then sounds with
 * no history ranked by Instagram's trending flag, then by Reel count.
 */
export function compareRisingAudio(a: RankableAudio, b: RankableAudio): number {
  const hasA = a.growth !== null;
  const hasB = b.growth !== null;
  if (hasA !== hasB) return hasA ? -1 : 1;
  if (hasA && hasB && a.growth !== b.growth) return b.growth! - a.growth!;
  if (hasA && hasB && (a.growthPct ?? -Infinity) !== (b.growthPct ?? -Infinity)) return (b.growthPct ?? -Infinity) - (a.growthPct ?? -Infinity);
  const flag = (x: RankableAudio) => (x.trendingFlag ? 1 : 0);
  if (flag(a) !== flag(b)) return flag(b) - flag(a);
  return (b.reelCount ?? -1) - (a.reelCount ?? -1);
}

export interface BudgetDecision {
  allowed: boolean;
  spentUsd: number;
  remainingUsd: number;
  reason?: string;
}

/**
 * A run may start only if its worst-case cost (the per-run cap passed to Apify as maxTotalChargeUsd)
 * still fits in this month's budget, counting money already spent and reserved by running runs.
 */
export function budgetDecision(committedUsd: number, maxRunUsd: number, monthlyBudgetUsd: number): BudgetDecision {
  const spentUsd = round4(committedUsd);
  const remainingUsd = round4(Math.max(0, monthlyBudgetUsd - committedUsd));
  if (committedUsd + maxRunUsd > monthlyBudgetUsd + 1e-9) {
    return {
      allowed: false,
      spentUsd,
      remainingUsd,
      reason: `Monthly scout budget: $${spentUsd.toFixed(2)} of $${monthlyBudgetUsd.toFixed(2)} used; a run can cost up to $${maxRunUsd.toFixed(2)}.`,
    };
  }
  return { allowed: true, spentUsd, remainingUsd };
}

export function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

export interface ReelMetrics {
  plays: number | null;
  likes: number | null;
  creatorFollowers: number | null;
  postedAt: string | null;
}

/**
 * Viral ratio = plays ÷ creator followers (likes ÷ followers when plays are missing).
 * Null without a follower count, or with 0 followers.
 */
export function viralRatio(r: ReelMetrics): number | null {
  const metric = r.plays ?? r.likes;
  if (metric === null || !r.creatorFollowers) return null;
  return Math.round((metric / r.creatorFollowers) * 100) / 100;
}

/** Plays (or likes) per hour since posting; the first hour counts as a full hour. */
export function velocity(r: ReelMetrics, now = Date.now()): number | null {
  const metric = r.plays ?? r.likes;
  if (metric === null || !r.postedAt) return null;
  const posted = Date.parse(r.postedAt);
  if (Number.isNaN(posted) || posted > now + 3_600_000) return null;
  const hours = Math.max(1, (now - posted) / 3_600_000);
  return Math.round((metric / hours) * 100) / 100;
}

/** Each velocity relative to the median velocity of the same run, so old Reels don't outrank fresh ones by sheer totals. */
export function relativeVelocities(velocities: Array<number | null>): Array<number | null> {
  const known = velocities.filter((v): v is number => v !== null).sort((a, b) => a - b);
  if (!known.length) return velocities.map(() => null);
  const mid = Math.floor(known.length / 2);
  const median = known.length % 2 ? known[mid] : (known[mid - 1] + known[mid]) / 2;
  return velocities.map((v) => (v === null || median <= 0 ? null : Math.round((v / median) * 100) / 100));
}

const TRAVEL_TAGS = new Set([
  'travel', 'travelgram', 'traveltok', 'travelreels', 'travelling', 'traveling', 'traveller', 'traveler', 'wanderlust',
  'instatravel', 'travelphotography', 'travelblogger', 'travelvlog', 'traveltips', 'travelguide', 'solotravel',
  'backpacking', 'roadtrip', 'vanlife', 'hiddengems', 'bucketlist', 'explore', 'exploremore', 'adventure',
  'vacation', 'holiday', 'beachlife', 'islandlife', 'hiking', 'mountains', 'citybreak', 'weekendgetaway', 'digitalnomad',
]);
const TRAVEL_WORDS = /\b(travel(l?ing)?|trip|itinerary|hidden gems?|road ?trip|backpack(ing)?|vacation|holiday|getaway|things to do in|places to visit|bucket ?list|flight|hostel|resort)\b/i;

/** Cheap travel check before AI tagging (S3): keyword-search results are travel by construction. */
export function isTravel(r: { hashtags: string[]; caption: string | null; context: { source: string; keyword?: string } }): boolean {
  if (r.context.source === 'search') return true;
  if (r.hashtags.some((t) => TRAVEL_TAGS.has(t.toLowerCase()))) return true;
  return Boolean(r.caption && TRAVEL_WORDS.test(r.caption));
}

export type ActorHealthState = 'ok' | 'degraded' | 'failing' | 'unknown';

export interface HealthRun {
  status: 'running' | 'succeeded' | 'failed' | 'skipped_budget';
  itemsTotal: number;
  itemsValid: number;
  error: string | null;
}

export interface ActorHealth {
  state: ActorHealthState;
  /** Usable share of items over the recent successful runs; null without data. */
  validRate: number | null;
  message: string | null;
}

/** Below this usable-item share an actor is probably broken (its output format changed). */
export const MIN_VALID_RATE = 0.5;

/**
 * Health of one actor from its most recent runs (newest first, skipped and running runs ignored).
 * failing: the last two runs both failed. degraded: under half the items of the last three successful
 * runs were usable, or the last two successful runs returned nothing.
 */
export function actorHealth(recent: HealthRun[]): ActorHealth {
  const done = recent.filter((r) => r.status === 'succeeded' || r.status === 'failed');
  if (!done.length) return { state: 'unknown', validRate: null, message: null };
  const ok = done.filter((r) => r.status === 'succeeded').slice(0, 3);
  const total = ok.reduce((n, r) => n + r.itemsTotal, 0);
  const valid = ok.reduce((n, r) => n + r.itemsValid, 0);
  const validRate = total > 0 ? Math.round((valid / total) * 100) / 100 : null;

  if (done.length >= 2 && done[0].status === 'failed' && done[1].status === 'failed') {
    const err = (done[0].error ?? 'unknown error').trim().replace(/[.!?]?$/, '.');
    return { state: 'failing', validRate, message: `The last two runs failed: ${err}` };
  }
  if (validRate !== null && validRate < MIN_VALID_RATE) {
    return {
      state: 'degraded',
      validRate,
      message: `Only ${Math.round(validRate * 100)}% of recent items were usable. The actor's output format has probably changed: update the normalizer or swap the actor.`,
    };
  }
  if (ok.length >= 2 && ok[0].itemsTotal === 0 && ok[1].itemsTotal === 0) {
    return { state: 'degraded', validRate, message: 'The last two runs returned no items. Check the actor’s input on its Store page.' };
  }
  return { state: 'ok', validRate, message: null };
}
