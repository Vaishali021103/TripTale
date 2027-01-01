import { Crop, Instagram, Repeat, Type, Zap } from 'lucide-react';
import type { MediaAnalysis } from '../lib/types';
import { Pill } from './ui';

const FORMAT_LABELS: Record<string, string> = {
  reel_hook: 'Reel opener',
  reel_broll: 'Reel b-roll',
  reel_payoff: 'Reel payoff',
  pov_shot: 'POV shot',
  story_frame: 'Story',
  carousel_cover: 'Carousel cover',
  carousel_slide: 'Carousel slide',
  grid_post: 'Grid post',
};

export const formatLabel = (f: string) => FORMAT_LABELS[f] ?? f.replace(/_/g, ' ');

export function hookLabel(score: number): { text: string; tone: 'green' | 'amber' | 'stone' } {
  if (score >= 80) return { text: 'Scroll-stopper', tone: 'green' };
  if (score >= 60) return { text: 'Good hook', tone: 'amber' };
  return { text: 'Weak hook', tone: 'stone' };
}

/** Scores can be null or missing (older analyses); only real numbers are shown. */
const validScore = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Math.round(Number(v)) : null);

export function HookBadge({ score: raw }: { score: number | null | undefined }) {
  const score = validScore(raw);
  if (score === null) return null;
  const { text, tone } = hookLabel(score);
  return (
    <Pill tone={tone} title="How likely this moment stops someone scrolling in the first second (0-100)">
      <Zap className="h-3 w-3" /> {text} · {score}
    </Pill>
  );
}

/** Whether the main subject survives an Instagram crop. Computed from the subject's position, not guessed. */
export function CropBadge({ target, score: raw }: { target: '9:16' | '4:5'; score: number | null | undefined }) {
  const score = validScore(raw);
  if (score === null) return null;
  const where = target === '9:16' ? 'Reels & Stories' : 'carousels';
  if (score >= 90)
    return (
      <Pill tone="green" title={`The main subject stays in frame when cropped to ${target} for ${where}`}>
        <Crop className="h-3 w-3" /> {target} safe
      </Pill>
    );
  if (score >= 70)
    return (
      <Pill tone="amber" title={`A ${target} crop keeps ${score}% of the subject — usable but tight`}>
        <Crop className="h-3 w-3" /> {target} tight
      </Pill>
    );
  return (
    <Pill tone="red" title={`A ${target} crop for ${where} would cut ${100 - score}% of the main subject`}>
      <Crop className="h-3 w-3" /> {target} cuts {100 - score}%
    </Pill>
  );
}

export function EnergyBadge({ energy, loopable }: { energy: string | null; loopable?: boolean | null }) {
  return (
    <>
      {energy && (
        <span className="text-xs text-muted" title="Measured motion in this clip">
          · {energy} motion
        </span>
      )}
      {loopable && (
        <Pill tone="lavender" title="This clip can loop seamlessly">
          <Repeat className="h-3 w-3" /> loops
        </Pill>
      )}
    </>
  );
}

/** "How this shot works on Instagram" panel for the media detail view. */
export function InstagramPanel({ a }: { a: MediaAnalysis }) {
  if (a.hookStrength === null && !a.formatFit?.length) {
    return (
      <p className="rounded-xl border border-dashed border-line-strong p-3 text-xs text-muted">
        Instagram signals aren’t available for this item yet. It was analyzed before they existed. Use “Resume / retry” on the trip to update it.
      </p>
    );
  }
  return (
    <div className="rounded-xl border border-line bg-surface p-3.5 text-sm">
      <div className="flex items-center gap-1.5 font-medium">
        <Instagram className="h-4 w-4 text-lavender-600" /> On Instagram
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <HookBadge score={a.hookStrength} />
        <CropBadge target="9:16" score={a.crop9x16} />
        <CropBadge target="4:5" score={a.crop4x5} />
        {a.emotion && a.emotion !== 'neutral' && <Pill>feels: {a.emotion}</Pill>}
      </div>
      {a.formatFit?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {a.formatFit.map((f) => (
            <Pill key={f} tone="lavender">
              {formatLabel(f)}
            </Pill>
          ))}
        </div>
      )}
      {a.textSpace && a.textSpace !== 'none' && (
        <p className="mt-2 flex items-center gap-1 text-xs text-muted">
          <Type className="h-3.5 w-3.5" /> Room for on-screen text at the {a.textSpace}
        </p>
      )}
    </div>
  );
}
