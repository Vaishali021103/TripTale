import type { IdeaFormat, ScoreBreakdown } from '../types/domain.js';
import type { Freshness } from '../trends/trendService.js';
import type { GroundedClip } from './grounding.js';

/**
 * Explainable content-opportunity score (0-100). It ranks ideas by how well the user's actual footage
 * supports them. It is NOT a prediction of views, reach or virality.
 */
export const SCORE_WEIGHTS = {
  footageQuality: 0.25,
  conceptRelevance: 0.15,
  storytelling: 0.15,
  visualVariety: 0.1,
  trendRelevance: 0.1,
  uniqueness: 0.1,
  clipAvailability: 0.15,
} as const;

const IDEAL_CLIPS: Record<IdeaFormat, number> = { reel: 4, carousel: 5, post: 1, story: 3, series: 3 };

export interface ScoreInput {
  format: IdeaFormat;
  clips: GroundedClip[];
  modelConceptRelevance: number;
  modelStorytelling: number;
  trendKind: 'verified' | 'evergreen' | 'ai_concept';
  trendFreshness: Freshness | null;
  /** 0-100: how completely the trip's footage covers the trend's requirements (null = no requirements) */
  trendCoverage?: number | null;
  /** Clip sets of the other ideas in the same run */
  otherClipSets: Array<Set<string>>;
}

const clamp = (n: number) => Math.round(Math.max(0, Math.min(100, n)));

export function clipKey(c: Pick<GroundedClip, 'mediaId' | 'segmentId'>) {
  return c.segmentId ?? c.mediaId;
}

export function scoreIdea(input: ScoreInput): { score: number; breakdown: ScoreBreakdown } {
  const { clips } = input;
  const explanation: string[] = [];

  const footageQuality = clamp(clips.reduce((a, c) => a + c.entry.quality, 0) / Math.max(1, clips.length));
  explanation.push(
    footageQuality >= 75
      ? `Strong footage: the selected clips average ${footageQuality}/100 for visual quality.`
      : footageQuality >= 55
        ? `Decent footage quality (${footageQuality}/100 on average).`
        : `The available footage is weaker for this idea (${footageQuality}/100 on average).`
  );

  const conceptRelevance = clamp(input.modelConceptRelevance);
  const storytelling = clamp(input.modelStorytelling);
  explanation.push(`AI judged concept fit at ${conceptRelevance}/100 and storytelling at ${storytelling}/100.`);

  const distinctMedia = new Set(clips.map((c) => c.mediaId)).size;
  const distinctCategories = new Set(clips.map((c) => c.entry.category)).size;
  const visualVariety =
    clips.length <= 1
      ? 50
      : clamp((distinctMedia / clips.length) * 60 + (Math.min(distinctCategories, 3) / 3) * 40);
  if (clips.length > 1) {
    explanation.push(
      `${distinctMedia} different source file${distinctMedia === 1 ? '' : 's'} across ${distinctCategories} scene type${distinctCategories === 1 ? '' : 's'}.`
    );
  }

  const trendBase =
    input.trendKind === 'verified'
      ? input.trendFreshness === 'fresh'
        ? 90
        : 70
      : input.trendKind === 'evergreen'
        ? 60
        : 45;
  const coverage = input.trendCoverage ?? null;
  const trendRelevance = coverage === null || input.trendKind === 'ai_concept' ? trendBase : clamp(trendBase * (0.6 + 0.4 * (coverage / 100)));
  if (coverage !== null && coverage < 100 && input.trendKind !== 'ai_concept') {
    explanation.push(`Your footage covers ${coverage}% of what this format needs.`);
  }
  explanation.push(
    input.trendKind === 'verified'
      ? `Matches a verified trend (${input.trendFreshness ?? 'unknown'} data).`
      : input.trendKind === 'evergreen'
        ? 'Built on a proven evergreen format (not a current trend measurement).'
        : 'Original concept: not tied to a trend.'
  );

  const mine = new Set(clips.map(clipKey));
  const maxOverlap = input.otherClipSets.reduce((max, other) => {
    const inter = [...mine].filter((k) => other.has(k)).length;
    const union = new Set([...mine, ...other]).size || 1;
    return Math.max(max, inter / union);
  }, 0);
  const uniqueness = clamp(100 - maxOverlap * 100);
  if (maxOverlap > 0.4) explanation.push('Shares many clips with another idea, so it is less unique.');

  const ideal = IDEAL_CLIPS[input.format];
  const clipAvailability = clamp(Math.min(1, clips.length / ideal) * 100);
  if (clips.length < ideal) {
    explanation.push(`Only ${clips.length} suitable clip${clips.length === 1 ? '' : 's'} found; a ${input.format} works best with ${ideal}+.`);
  }

  const breakdown: ScoreBreakdown = {
    footageQuality,
    conceptRelevance,
    storytelling,
    visualVariety,
    trendRelevance,
    uniqueness,
    clipAvailability,
    explanation,
  };
  const score = clamp(
    Object.entries(SCORE_WEIGHTS).reduce((sum, [k, w]) => sum + (breakdown[k as keyof typeof SCORE_WEIGHTS] as number) * w, 0)
  );
  return { score, breakdown };
}
