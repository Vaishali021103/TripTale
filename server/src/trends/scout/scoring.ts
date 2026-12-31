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
