import { CircleCheck, Clapperboard, Sparkles, TrendingUp, type LucideIcon } from 'lucide-react';
import { range } from '../lib/format';
import type { ContentIdea } from '../lib/types';
import { cn } from './ui';

/**
 * The opportunity score ranks ideas against each other inside one trip. A bare 0–100 number reads as a
 * prediction (views, virality), so cards show a band plus factual reasons; the number lives only in the
 * idea's score breakdown, labelled as relative.
 */
export type ScoreBandKey = 'strong' | 'good' | 'try';

export const SCORE_BANDS: Record<ScoreBandKey, { label: string; className: string; dot: string; hint: string }> = {
  strong: {
    label: 'Strong',
    className: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
    dot: 'bg-emerald-600',
    hint: 'Your footage covers this idea well.',
  },
  good: {
    label: 'Good',
    className: 'bg-lavender-50 text-lavender-800 ring-lavender-200',
    dot: 'bg-lavender-600',
    hint: 'Solid footage, with a gap or two.',
  },
  try: {
    label: 'Worth a try',
    className: 'bg-stone-100 text-stone-700 ring-stone-200',
    dot: 'bg-stone-500',
    hint: 'Possible, but the footage is thinner.',
  },
};

export function scoreBand(score: number): ScoreBandKey {
  if (!Number.isFinite(score)) return 'try';
  if (score >= 75) return 'strong';
  if (score >= 55) return 'good';
  return 'try';
}

export function ScoreBand({ score, className }: { score: number; className?: string }) {
  const band = SCORE_BANDS[scoreBand(score)];
  return (
    <span
      className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ring-inset', band.className, className)}
      title={`${band.hint} Ranked against the other ideas for this trip, not a prediction of views.`}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', band.dot)} aria-hidden />
      {band.label}
      <span className="sr-only"> match. {band.hint}</span>
    </span>
  );
}

export interface ScoreReason {
  key: string;
  label: string;
  icon: LucideIcon;
}

/** Two or three short, checkable reasons drawn from the idea's own clips and breakdown. */
export function scoreReasons(idea: ContentIdea, max = 3): ScoreReason[] {
  const out: ScoreReason[] = [];
  const b = idea.scoreBreakdown ?? ({} as ContentIdea['scoreBreakdown']);
  const opener = idea.clips[0];
  if (opener && opener.startSec !== null && opener.endSec !== null && (b.footageQuality ?? 0) >= 60) {
    out.push({ key: 'opener', label: `Opens on ${range(opener.startSec, opener.endSec)}`, icon: Clapperboard });
  }
  if ((b.footageQuality ?? 0) >= 75) out.push({ key: 'footage', label: 'Sharp, well-lit footage', icon: CircleCheck });
  if (idea.trendKind === 'verified' && (b.trendRelevance ?? 0) >= 60) out.push({ key: 'trend', label: 'Fits a verified trend', icon: TrendingUp });
  if ((b.visualVariety ?? 0) >= 70) out.push({ key: 'variety', label: 'Varied shots', icon: Sparkles });
  if ((b.clipAvailability ?? 0) >= 75 && idea.clips.length > 1) {
    out.push({ key: 'clips', label: `All ${idea.clips.length} clips found`, icon: CircleCheck });
  }
  if ((b.uniqueness ?? 0) >= 75) out.push({ key: 'unique', label: 'Unlike your other ideas', icon: Sparkles });
  if (!out.length && idea.clips.length) {
    out.push({ key: 'count', label: `${idea.clips.length} clip${idea.clips.length === 1 ? '' : 's'} from your trip`, icon: Clapperboard });
  }
  return out.slice(0, max);
}

export function ScoreReasons({ idea, max = 2, className }: { idea: ContentIdea; max?: number; className?: string }) {
  const reasons = scoreReasons(idea, max);
  if (!reasons.length) return null;
  return (
    <ul className={cn('flex flex-wrap gap-1.5', className)} aria-label="Why this idea">
      {reasons.map((r) => (
        <li key={r.key} className="inline-flex items-center gap-1 rounded-md bg-sunken px-1.5 py-0.5 text-[11.5px] font-medium text-muted">
          <r.icon className="h-3 w-3 shrink-0" aria-hidden />
          {r.label}
        </li>
      ))}
    </ul>
  );
}
